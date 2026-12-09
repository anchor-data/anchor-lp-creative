// 生成 (gen-v2): 勝ちパターン集を使わず、参照事例そのものから「型」を取り出して渡すための純粋関数.
import type { Plan } from "./plan";

export interface RefSummary {
  id: string;
  origin: "own" | "market";
  judge: string | null;
  media: string;
  tags: string;
  mainCopy: string;
  articleTitle: string;
  blocks: string;
  memos: string;
  cpa: number | null;
}

export type AxisKind = "inherit" | "contrast" | "new";

export interface AxisPlan {
  axis: string;
  kind: AxisKind;
  /** 由来となる参照事例のid (kind が "new" のときは空). */
  basedOn: string[];
}

const yen = (n: number): string => `¥${Math.round(n).toLocaleString("en-US")}`;

function line(label: string, value: string): string {
  return value ? `\n  ${label}: ${value}` : "";
}

/** 参照事例を、訴求(コピー)・構成・勝因メモが比べやすい形にそろえる. */
export function buildInsightTable(refs: readonly RefSummary[]): string {
  if (refs.length === 0) return "（なし）";
  return refs
    .map((r) => {
      const head = [`id=${r.id}`, r.origin === "own" ? "自社実績" : "市場事例・推定", `判定:${r.judge ?? "当たり推定"}`, r.media, r.cpa ? `CPA ${yen(r.cpa)}` : ""].filter(Boolean).join("｜");
      return `- ${head}${line("フック・メインコピー", r.mainCopy)}${line("タグ", r.tags)}${line("記事タイトル", r.articleTitle)}${line("記事の構成", r.blocks)}${line("勝因メモ", r.memos)}`;
    })
    .join("\n");
}

/** 外れ事例を「避ける例」として渡す. 該当なしなら空文字. */
export function buildAvoidList(refs: readonly RefSummary[]): string {
  if (refs.length === 0) return "";
  return refs
    .map((r) => {
      const head = [`id=${r.id}`, `判定:${r.judge ?? "miss"}`, r.media, r.cpa ? `CPA ${yen(r.cpa)}` : ""].filter(Boolean).join("｜");
      return `- ${head}${line("コピー", r.mainCopy)}${line("記事の構成", r.blocks)}${line("振り返りメモ", r.memos)}`;
    })
    .join("\n");
}

const KINDS: readonly AxisKind[] = ["inherit", "contrast", "new"];

/** 訴求軸の提案を検証する. 由来のidが参照事例に無ければ捨て、由来が無くなった軸は "new" に落とす. */
export function parseAxisPlans(raw: unknown, refIds: ReadonlySet<string>, count: number): AxisPlan[] {
  const axes = (raw as { axes?: unknown } | null)?.axes;
  if (!Array.isArray(axes)) return [];
  const seen = new Set<string>();
  const out: AxisPlan[] = [];
  for (const item of axes) {
    const obj = typeof item === "string" ? { axis: item } : (item as { axis?: unknown; kind?: unknown; basedOn?: unknown } | null);
    const axis = String(obj?.axis ?? "").trim();
    if (!axis || seen.has(axis)) continue;
    seen.add(axis);
    const basedOn = Array.isArray((obj as { basedOn?: unknown }).basedOn) ? ((obj as { basedOn: unknown[] }).basedOn).map(String).filter((id) => refIds.has(id)) : [];
    const declared = KINDS.find((k) => k === (obj as { kind?: unknown }).kind) ?? "new";
    const kind: AxisKind = declared !== "new" && basedOn.length === 0 ? "new" : declared;
    out.push({ axis, kind, basedOn: kind === "new" ? [] : basedOn });
    if (out.length >= count) break;
  }
  return out;
}

/** 表現NG・類似コピーがあれば、作り直しの指示文を返す. 問題なければ null. */
export function checkRetryFeedback(plan: Plan): string | null {
  const ng = plan.checks.expression.filter((h) => h.severity === "ng");
  const similar = plan.checks.similarity;
  if (ng.length === 0 && similar.length === 0) return null;
  const parts: string[] = [];
  if (ng.length > 0) {
    parts.push(
      "次の表現は使えません。意味を保ったまま言い換えてください:\n" +
        ng.map((h) => `- 「${h.text}」${h.law ? `（${h.law}）` : ""}${h.alternative ? ` → 例: ${h.alternative}` : ""}`).join("\n"),
    );
  }
  if (similar.length > 0) {
    parts.push("次のコピーは参照事例と似すぎています。型だけ引き継ぎ、言葉は書き直してください:\n" + similar.map((s) => `- 「${s.text}」（参照事例 ${s.combinationId} と酷似）`).join("\n"));
  }
  return `前回の案に問題がありました。\n${parts.join("\n")}\nそれ以外の部分は活かして、同じJSONの形で出力し直してください。`;
}

/** 事例の勝因を、この商材に置き換えた1件分のメモ. */
export interface Translation {
  fromId: string;
  /** その事例がなぜ当たったか. */
  why: string;
  /** この商材ではどう使うか. */
  apply: string;
}

const TRANSLATION_MAX_ITEMS = 3;
const TRANSLATION_MAX_CHARS = 200;

/** 勝因の翻訳を検証する. 参照事例に無いid・片方が空の項目は捨て、長さと件数を抑える. */
export function parseTranslations(raw: unknown, refIds: ReadonlySet<string>): Translation[] {
  const items = (raw as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  const out: Translation[] = [];
  for (const item of items) {
    const o = item as { fromId?: unknown; why?: unknown; apply?: unknown } | null;
    if (typeof o !== "object" || o === null) continue;
    const fromId = String(o.fromId ?? "");
    const why = String(o.why ?? "").trim().slice(0, TRANSLATION_MAX_CHARS);
    const apply = String(o.apply ?? "").trim().slice(0, TRANSLATION_MAX_CHARS);
    if (!refIds.has(fromId) || !why || !apply) continue;
    out.push({ fromId, why, apply });
    if (out.length >= TRANSLATION_MAX_ITEMS) break;
  }
  return out;
}

/** 本生成の指示に添える形にする. なければ空文字. */
export function formatTranslations(items: readonly Translation[]): string {
  if (items.length === 0) return "";
  return items.map((t) => `- 事例${t.fromId}：なぜ当たったか＝${t.why}／この商材での使い方＝${t.apply}`).join("\n");
}
