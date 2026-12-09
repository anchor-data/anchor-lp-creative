import "server-only";
import { getRawClient } from "./db/client";
import { connectDproMcp, type DproMcpClient } from "./integrations/dpro-mcp";
import { ingestDproCandidates } from "./services/candidates";
import { buildSearchArgs, dproItemSchema, dproSearchResultSchema, selectCandidates, toIngestItem, type DproCondition, type DproIngestItem } from "@/lib/domain/dpro-items";

// J-06: pull 取り込み候補 from 動画広告分析Pro through its MCP, one search per active dpro_conditions row.
// LP text is deliberately not fetched here; it is only needed once a candidate is approved.

const SEARCH_TOOL = "get_items_by_rds_api_v1_items_get";
const INGEST_CHUNK = 200;

export async function loadActiveConditions(): Promise<DproCondition[]> {
  const res = await getRawClient().execute("SELECT * FROM dpro_conditions WHERE is_active = 1");
  const list = (json: unknown): string[] => (typeof json === "string" && json ? (JSON.parse(json) as string[]) : []);
  return res.rows.map((r) => ({
    id: String(r.id),
    categoryId: String(r.category_id),
    dproGenre: r.dpro_genre ? String(r.dpro_genre) : null,
    keywords: list(r.keywords_json),
    media: list(r.media_json),
    minEstSpend: r.min_est_spend === null ? null : Number(r.min_est_spend),
    minDays: r.min_days === null ? null : Number(r.min_days),
    topN: Number(r.top_n),
  }));
}

async function searchCondition(client: DproMcpClient, cond: DproCondition): Promise<DproIngestItem[]> {
  const parsed = dproSearchResultSchema.parse(await client.callTool(SEARCH_TOOL, buildSearchArgs(cond)));
  // One bad row must not sink the whole search: skip rows that do not parse.
  const rows = parsed.items.flatMap((raw) => {
    const r = dproItemSchema.safeParse(raw);
    return r.success ? [r.data] : [];
  });
  return selectCandidates(rows, cond).map((row) => toIngestItem(row, cond));
}

export interface DproSyncResult {
  items: number;
  partialFailures: string[];
}

export async function syncDproCandidates(): Promise<DproSyncResult> {
  const conditions = await loadActiveConditions();
  if (conditions.length === 0) throw new Error("有効な取り込み条件がありません（dpro_conditions）");
  const client = await connectDproMcp();

  // The first condition that matches an ad wins, so an ad is never written twice in one batch.
  const byAdId = new Map<string, DproIngestItem>();
  const partialFailures: string[] = [];
  for (const cond of conditions) {
    try {
      for (const item of await searchCondition(client, cond)) if (!byAdId.has(item.dproAdId)) byAdId.set(item.dproAdId, item);
    } catch (err) {
      partialFailures.push(`${cond.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (partialFailures.length === conditions.length) throw new Error(`すべての条件で取得に失敗しました。${partialFailures[0]}`);

  const items = [...byAdId.values()];
  for (let i = 0; i < items.length; i += INGEST_CHUNK) await ingestDproCandidates({ items: items.slice(i, i + INGEST_CHUNK) });
  return { items: items.length, partialFailures };
}
