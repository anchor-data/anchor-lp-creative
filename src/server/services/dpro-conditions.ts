import "server-only";
import type { InValue } from "@libsql/client";
import { ulid } from "ulid";
import { getRawClient } from "../db/client";
import { notFound } from "../http";
import type { CurrentUser } from "../auth";
import type { DproConditionInput } from "@/lib/domain/dpro-condition";

// A-04: the searches J-06 runs against 動画広告分析Pro. Rows are never deleted (dpro_candidates.condition_id
// points at them); turn one off with isActive instead.

export interface AdminDproCondition extends DproConditionInput {
  id: string;
  categoryLabel: string;
  candidateCount: number;
  updatedAt: string;
}

const now = (): string => new Date().toISOString();
const list = (json: unknown): string[] => (typeof json === "string" && json ? (JSON.parse(json) as string[]) : []);
const optNum = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

export async function listDproConditionsAdmin(): Promise<AdminDproCondition[]> {
  const res = await getRawClient().execute(`
    SELECT dc.*, c.name cname, p.name pname,
      (SELECT COUNT(*) FROM dpro_candidates d WHERE d.condition_id = dc.id) n
    FROM dpro_conditions dc
    JOIN categories c ON c.id = dc.category_id
    LEFT JOIN categories p ON p.id = c.parent_id
    ORDER BY dc.is_active DESC, dc.updated_at DESC`);
  return res.rows.map((r) => ({
    id: String(r.id),
    categoryId: String(r.category_id),
    categoryLabel: r.pname ? `${r.pname} ＞ ${r.cname}` : String(r.cname),
    dproGenre: r.dpro_genre ? String(r.dpro_genre) : null,
    keywords: list(r.keywords_json),
    media: list(r.media_json),
    minEstSpend: optNum(r.min_est_spend),
    minDays: optNum(r.min_days),
    topN: Number(r.top_n),
    isActive: Number(r.is_active) === 1,
    candidateCount: Number(r.n),
    updatedAt: String(r.updated_at),
  }));
}

function auditStmt(userId: string, targetId: string, before: unknown, after: unknown) {
  return {
    sql: "INSERT INTO audit_logs (id, at, user_id, action, target_type, target_id, before_json, after_json) VALUES (?, ?, ?, 'setting_change', 'dpro_condition', ?, ?, ?)",
    args: [ulid(), now(), userId, targetId, before === undefined ? null : JSON.stringify(before), JSON.stringify(after)] as InValue[],
  };
}

export async function createDproCondition(user: CurrentUser, input: DproConditionInput): Promise<string> {
  const id = ulid();
  await getRawClient().batch([
    {
      sql: `INSERT INTO dpro_conditions (id, category_id, dpro_genre, keywords_json, media_json, min_est_spend, min_days, top_n, lp_type, is_active, updated_by, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'any', ?, ?, ?)`,
      args: [id, input.categoryId, input.dproGenre, JSON.stringify(input.keywords), JSON.stringify(input.media), input.minEstSpend, input.minDays, input.topN, input.isActive ? 1 : 0, user.id, now()],
    },
    auditStmt(user.id, id, undefined, input),
  ], "write");
  return id;
}

export async function patchDproCondition(user: CurrentUser, id: string, patch: Partial<DproConditionInput>): Promise<void> {
  const client = getRawClient();
  const row = (await client.execute({ sql: "SELECT * FROM dpro_conditions WHERE id = ?", args: [id] })).rows[0];
  if (!row) throw notFound("取り込み条件");
  const sets: string[] = [];
  const args: InValue[] = [];
  const set = (col: string, value: InValue) => { sets.push(`${col} = ?`); args.push(value); };
  if (patch.categoryId !== undefined) set("category_id", patch.categoryId);
  if (patch.dproGenre !== undefined) set("dpro_genre", patch.dproGenre);
  if (patch.keywords !== undefined) set("keywords_json", JSON.stringify(patch.keywords));
  if (patch.media !== undefined) set("media_json", JSON.stringify(patch.media));
  if (patch.minEstSpend !== undefined) set("min_est_spend", patch.minEstSpend);
  if (patch.minDays !== undefined) set("min_days", patch.minDays);
  if (patch.topN !== undefined) set("top_n", patch.topN);
  if (patch.isActive !== undefined) set("is_active", patch.isActive ? 1 : 0);
  if (sets.length === 0) return;
  set("updated_by", user.id);
  set("updated_at", now());
  await client.batch([{ sql: `UPDATE dpro_conditions SET ${sets.join(", ")} WHERE id = ?`, args: [...args, id] }, auditStmt(user.id, id, row, patch)], "write");
}
