import "server-only";
import type { InStatement } from "@libsql/client";
import { ulid } from "ulid";
import { getRawClient } from "../db/client";
import { ApiError, forbidden, notFound } from "../http";
import type { CurrentUser } from "../auth";
import { can } from "@/lib/domain/permissions";
import { MAX_EXTRA_VIDEOS, nextFreeRank, type ExtraVideoInput } from "@/lib/domain/combination-videos";
import type { ScriptScene } from "./combination-detail";
import { parseVideoAnalysis, type VideoAnalysis } from "@/lib/domain/video-analysis";
import { isAnalyzing } from "@/lib/domain/analysis-state";
import { refreshSearchIndex } from "./embeddings";

const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

export interface ExtraVideo {
  creativeId: string;
  rank: 2 | 3;
  r2Key: string | null;
  sourceUrl: string | null;
  thumbnailKey: string | null;
  durationSec: number | null;
  width: number | null;
  height: number | null;
  mainCopy: string | null;
  script: ScriptScene[];
  analysis: VideoAnalysis | null;
  analyzing: boolean;
  spend: number | null;
}

/** 2位・3位の動画（順位の順）。 */
export async function listExtraVideos(combinationId: string): Promise<ExtraVideo[]> {
  const res = await getRawClient().execute({
    sql: `SELECT cv.rank, cv.spend, cr.id, cr.r2_key, cr.source_url, cr.thumbnail_r2_key, cr.duration_sec, cr.width, cr.height, cr.main_copy, cr.script_json, cr.analysis_json, cr.analysis_status, cr.updated_at
          FROM combination_videos cv JOIN creatives cr ON cr.id = cv.creative_id
          WHERE cv.combination_id = ? AND cr.deleted_at IS NULL ORDER BY cv.rank`,
    args: [combinationId],
  });
  return res.rows.map((r) => ({
    creativeId: String(r.id), rank: Number(r.rank) === 3 ? 3 : 2, r2Key: str(r.r2_key), sourceUrl: str(r.source_url), thumbnailKey: str(r.thumbnail_r2_key),
    durationSec: num(r.duration_sec), width: num(r.width), height: num(r.height), mainCopy: str(r.main_copy),
    script: r.script_json ? (JSON.parse(String(r.script_json)) as ScriptScene[]) : [], analysis: parseVideoAnalysis(r.analysis_json),
    analyzing: isAnalyzing(r.analysis_status, r.updated_at),
    spend: num(r.spend),
  }));
}

export interface BuiltVideo {
  creativeId: string;
  /** 同じファイルが登録済みのとき、新しく作らず既存のクリエイティブを使う。 */
  reused: boolean;
  statements: InStatement[];
}

/** Creative rows for one added video (F-12: the same file hash reuses the existing creative). */
export async function buildExtraVideo(user: CurrentUser, productId: string, v: ExtraVideoInput, now: string, analyze = false): Promise<BuiltVideo> {
  const client = getRawClient();
  if (v.fileSha256) {
    const dup = (await client.execute({ sql: "SELECT id FROM creatives WHERE file_sha256 = ? AND deleted_at IS NULL", args: [v.fileSha256] })).rows[0];
    if (dup) return { creativeId: String(dup.id), reused: true, statements: [] };
  }
  const creativeId = ulid();
  return {
    creativeId,
    reused: false,
    statements: [
      {
        sql: `INSERT INTO creatives (id, product_id, kind, r2_key, source_url, file_sha256, thumbnail_r2_key, duration_sec, width, height, main_copy, analysis_status, created_by, created_at, updated_at)
              VALUES (?, ?, 'video', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [creativeId, productId, v.r2Key ?? null, v.sourceUrl || null, v.fileSha256 ?? null, v.thumbnailKey ?? null, v.durationSec ?? null, v.width ?? null, v.height ?? null, v.mainCopy ?? null, analyze ? "analyzing" : null, user.id, now, now],
      },
      {
        sql: "INSERT INTO audit_logs (id, at, user_id, action, target_type, target_id, after_json) VALUES (?, ?, ?, 'create', 'creative', ?, ?)",
        args: [ulid(), now, user.id, creativeId, JSON.stringify({ kind: "video", r2Key: v.r2Key, sourceUrl: v.sourceUrl })],
      },
    ],
  };
}

export function linkStatement(combinationId: string, creativeId: string, rank: 2 | 3, userId: string, now: string, spend: number | null = null): InStatement {
  return {
    sql: "INSERT INTO combination_videos (combination_id, creative_id, rank, created_by, created_at, spend) VALUES (?, ?, ?, ?, ?, ?)",
    args: [combinationId, creativeId, rank, userId, now, spend],
  };
}

interface OwnedCombination {
  productId: string;
  creativeId: string;
  taken: number[];
}

async function loadEditable(user: CurrentUser, combinationId: string): Promise<OwnedCombination> {
  const client = getRawClient();
  const row = (await client.execute({ sql: "SELECT product_id, creative_id, created_by, deleted_at FROM combinations WHERE id = ?", args: [combinationId] })).rows[0];
  if (!row || row.deleted_at) throw notFound("組み合わせ");
  if (!(can(user.role, "edit_any") || (can(user.role, "edit_own") && String(row.created_by) === user.id))) throw forbidden();
  const taken = (await client.execute({ sql: "SELECT rank FROM combination_videos WHERE combination_id = ?", args: [combinationId] })).rows.map((r) => Number(r.rank));
  return { productId: String(row.product_id), creativeId: String(row.creative_id), taken };
}

/** 詳細画面から2位・3位の動画を追加する。 */
export async function addExtraVideo(user: CurrentUser, combinationId: string, input: ExtraVideoInput): Promise<{ creativeId: string; rank: 2 | 3; reused: boolean }> {
  const own = await loadEditable(user, combinationId);
  const rank = nextFreeRank(own.taken);
  if (!rank) throw new ApiError("UNPROCESSABLE", `動画は1位を含めて${MAX_EXTRA_VIDEOS + 1}本までです`);
  const now = new Date().toISOString();
  const built = await buildExtraVideo(user, own.productId, input, now);
  if (built.creativeId === own.creativeId) throw new ApiError("DUPLICATE", "1位と同じ動画です");
  const already = (await getRawClient().execute({ sql: "SELECT 1 FROM combination_videos WHERE combination_id = ? AND creative_id = ?", args: [combinationId, built.creativeId] })).rows[0];
  if (already) throw new ApiError("DUPLICATE", "この動画はすでに紐付いています");
  await getRawClient().batch(
    [
      ...built.statements,
      linkStatement(combinationId, built.creativeId, rank, user.id, now, input.spend ?? null),
      { sql: "UPDATE combinations SET updated_at = ? WHERE id = ?", args: [now, combinationId] },
      { sql: "INSERT INTO audit_logs (id, at, user_id, action, target_type, target_id, after_json) VALUES (?, ?, ?, 'update', 'combination', ?, ?)", args: [ulid(), now, user.id, combinationId, JSON.stringify({ addedVideo: built.creativeId, rank })] },
    ],
    "write",
  );
  await refreshSearchIndex([combinationId]).catch(() => undefined);
  return { creativeId: built.creativeId, rank, reused: built.reused };
}

/** 2位・3位の動画を外す（クリエイティブ自体は残す）。 */
export async function removeExtraVideo(user: CurrentUser, combinationId: string, creativeId: string): Promise<void> {
  await loadEditable(user, combinationId);
  const now = new Date().toISOString();
  const res = await getRawClient().batch(
    [
      { sql: "DELETE FROM combination_videos WHERE combination_id = ? AND creative_id = ?", args: [combinationId, creativeId] },
      { sql: "UPDATE combinations SET updated_at = ? WHERE id = ?", args: [now, combinationId] },
      { sql: "INSERT INTO audit_logs (id, at, user_id, action, target_type, target_id, after_json) VALUES (?, ?, ?, 'update', 'combination', ?, ?)", args: [ulid(), now, user.id, combinationId, JSON.stringify({ removedVideo: creativeId })] },
    ],
    "write",
  );
  if (res[0].rowsAffected === 0) throw notFound("動画");
}

/** 動画1本の配信金額を手入力で更新する（1位は combinations、2位・3位は combination_videos）。null で未入力に戻す。 */
export async function setVideoSpend(user: CurrentUser, combinationId: string, creativeId: string, spend: number | null): Promise<void> {
  const own = await loadEditable(user, combinationId);
  const now = new Date().toISOString();
  const client = getRawClient();
  const isFirst = own.creativeId === creativeId;
  const res = await client.execute(
    isFirst
      ? { sql: "UPDATE combinations SET video_spend = ?, updated_at = ? WHERE id = ?", args: [spend, now, combinationId] }
      : { sql: "UPDATE combination_videos SET spend = ? WHERE combination_id = ? AND creative_id = ?", args: [spend, combinationId, creativeId] },
  );
  if (res.rowsAffected === 0) throw notFound("動画");
  if (!isFirst) await client.execute({ sql: "UPDATE combinations SET updated_at = ? WHERE id = ?", args: [now, combinationId] });
}
