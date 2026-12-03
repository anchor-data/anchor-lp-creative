import "server-only";
import { ulid } from "ulid";
import { getRawClient } from "../db/client";
import { ApiError, conflict, forbidden, notFound } from "../http";
import type { CurrentUser } from "../auth";
import { can } from "@/lib/domain/permissions";
import { nextManualJudge, type CombinationEdit, type ManualJudgeState } from "@/lib/domain/combination-edit";
import { recomputeJudgments } from "./judging";
import { refreshSearchIndex } from "./embeddings";

// S-03 「編集」: product (name, category, details), article title / final LP URL, main copy, media, delivery
// period, 手入力の実績, target CPA and the judgment of one combination. The product is shared by every case of that product, so its name and
// category change for all of them (and their judgments are recomputed when the category moves).

const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

/** Metrics keyed by media upstream (Squad beyond rows, DPro ads) cannot move to another media. */
const MEDIA_LOCKED_SOURCES = new Set(["sb", "dpro"]);

export async function editCombination(user: CurrentUser, id: string, input: CombinationEdit): Promise<void> {
  const client = getRawClient();
  const row = (await client.execute({
    sql: `SELECT c.*, p.name pname, p.category_id pcat, a.title atitle, a.final_lp_url afinal, cr.main_copy cmain FROM combinations c
          JOIN products p ON p.id = c.product_id JOIN articles a ON a.id = c.article_id JOIN creatives cr ON cr.id = c.creative_id WHERE c.id = ?`,
    args: [id],
  })).rows[0];
  if (!row || row.deleted_at) throw notFound("組み合わせ");
  if (!(can(user.role, "edit_any") || (can(user.role, "edit_own") && String(row.created_by) === user.id))) throw forbidden();
  if (String(row.updated_at) !== input.updatedAt) throw conflict();
  if (MEDIA_LOCKED_SOURCES.has(String(row.metrics_source)) && input.media !== String(row.media)) {
    throw new ApiError("UNPROCESSABLE", "連携データから実績を取っている事例は媒体を変えられません", [{ field: "media", reason: "locked" }]);
  }
  const market = row.origin === "market";
  const manualRows = input.metrics
    ? (await client.execute({ sql: "SELECT id, period_end FROM manual_metrics WHERE combination_id = ?", args: [id] })).rows
    : [];
  if (input.metrics && (String(row.metrics_source) !== "manual" || manualRows.length !== 1)) {
    throw new ApiError("UNPROCESSABLE", "実績を直接変えられるのは、手入力で1期間だけ登録した事例です", [{ field: "metrics", reason: "locked" }]);
  }
  if (market && input.judge !== "auto") throw new ApiError("UNPROCESSABLE", "市場事例は当たり判定の対象外です", [{ field: "judge", reason: "market" }]);
  const category = (await client.execute({ sql: "SELECT id FROM categories WHERE id = ?", args: [input.categoryId] })).rows[0];
  if (!category) throw new ApiError("VALIDATION_ERROR", "業種カテゴリが見つかりません", [{ field: "categoryId", reason: "not_found" }]);

  const now = new Date().toISOString();
  const current: ManualJudgeState = { judge: (str(row.judge_manual) as ManualJudgeState["judge"]) ?? null, reason: str(row.judge_manual_reason), by: str(row.judge_manual_by), at: str(row.judge_manual_at) };
  const manual = market ? current : nextManualJudge(current, input.judge, input.judgeReason, user.id, now);
  const productId = String(row.product_id);
  const categoryChanged = String(row.pcat) !== input.categoryId;
  const before = {
    productName: str(row.pname), categoryId: str(row.pcat), articleTitle: str(row.atitle), media: str(row.media),
    startDate: str(row.start_date), endDate: str(row.end_date), targetCpa: row.target_cpa === null ? null : Number(row.target_cpa), judgeManual: current.judge,
    mainCopy: str(row.cmain), finalLpUrl: str(row.afinal),
  };
  const after = {
    productName: input.productName, categoryId: input.categoryId, articleTitle: input.articleTitle || null, media: input.media,
    startDate: input.startDate, endDate: input.endDate, targetCpa: input.targetCpa, judgeManual: manual.judge,
    mainCopy: input.mainCopy === undefined ? str(row.cmain) : input.mainCopy || null,
    finalLpUrl: input.finalLpUrl === undefined ? str(row.afinal) : input.finalLpUrl || null,
    ...(input.product ? { product: input.product } : {}),
    ...(input.metrics ? { metrics: input.metrics } : {}),
  };

  const tx = await client.transaction("write");
  try {
    const updated = await tx.execute({
      sql: `UPDATE combinations SET media = ?, start_date = ?, end_date = ?, target_cpa = ?,
              judge_manual = ?, judge_manual_reason = ?, judge_manual_by = ?, judge_manual_at = ?, updated_at = ?
            WHERE id = ? AND updated_at = ?`,
      args: [input.media, input.startDate, input.endDate, input.targetCpa, manual.judge, manual.reason, manual.by, manual.at, now, id, input.updatedAt],
    });
    // Someone saved in between: nothing else may change either.
    if (updated.rowsAffected === 0) throw conflict();
    await tx.execute({ sql: "UPDATE products SET name = ?, category_id = ?, updated_at = ? WHERE id = ?", args: [input.productName, input.categoryId, now, productId] });
    if (input.product) {
      const p = input.product;
      await tx.execute({
        sql: "UPDATE products SET client_name = ?, target_gender = ?, target_age = ?, target_pain = ?, price_range = ?, offer = ?, usp = ? WHERE id = ?",
        args: [p.clientName, p.targetGender || null, p.targetAge || null, p.targetPain || null, p.priceRange || null, p.offer || null, p.usp || null, productId],
      });
    }
    await tx.execute({
      sql: "UPDATE articles SET title = ?, final_lp_url = CASE WHEN ? THEN ? ELSE final_lp_url END, updated_at = ? WHERE id = ?",
      args: [after.articleTitle, input.finalLpUrl === undefined ? 0 : 1, input.finalLpUrl || null, now, String(row.article_id)],
    });
    if (input.mainCopy !== undefined) {
      await tx.execute({ sql: "UPDATE creatives SET main_copy = ?, updated_at = ? WHERE id = ?", args: [input.mainCopy || null, now, String(row.creative_id)] });
    }
    if (input.metrics) {
      const m = input.metrics;
      await tx.execute({
        sql: "UPDATE manual_metrics SET period_start = ?, period_end = ?, spend = ?, imp = ?, click = ?, pv = ?, cv = ?, mcv = ?, fsver = ?, oar = ? WHERE id = ?",
        args: [input.startDate, input.endDate ?? String(manualRows[0].period_end), m.spend, m.imp, m.click, m.pv, m.cv, m.mcv, m.fsver, m.oar, String(manualRows[0].id)],
      });
    }
    await tx.execute({
      sql: "INSERT INTO audit_logs (id, at, user_id, action, target_type, target_id, before_json, after_json) VALUES (?, ?, ?, 'update', 'combination', ?, ?, ?)",
      args: [ulid(), now, user.id, id, JSON.stringify(before), JSON.stringify(after)],
    });
    await tx.commit();
  } catch (err) {
    await tx.rollback().catch(() => undefined);
    throw err;
  } finally {
    tx.close();
  }

  const affected = categoryChanged
    ? (await client.execute({ sql: "SELECT id FROM combinations WHERE product_id = ? AND deleted_at IS NULL", args: [productId] })).rows.map((r) => String(r.id))
    : [id];
  if (!market) await recomputeJudgments({ ids: affected, userId: user.id });
  await refreshSearchIndex(affected).catch(() => undefined);
}
