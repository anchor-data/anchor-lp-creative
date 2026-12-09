import { describe, expect, it } from "vitest";
import { buildInsightTable, buildAvoidList, parseAxisPlans, checkRetryFeedback, parseTranslations, formatTranslations, type RefSummary } from "./gen-context";
import type { Plan } from "./plan";

const ref = (over: Partial<RefSummary> = {}): RefSummary => ({
  id: "c1",
  origin: "own",
  judge: "hit",
  media: "Meta",
  tags: "悩み共感・体験談",
  mainCopy: "朝のすっきりを毎日に",
  articleTitle: "40代の腸活",
  blocks: "pain:悩み → proof:体験談 → offer:特典",
  memos: "冒頭の共感が効いた",
  cpa: 3200,
  ...over,
});

describe("buildInsightTable", () => {
  it("lists id, judge, CPA, hook, structure and win memo per case", () => {
    const text = buildInsightTable([ref()]);
    expect(text).toContain("id=c1");
    expect(text).toContain("自社実績");
    expect(text).toContain("CPA ¥3,200");
    expect(text).toContain("朝のすっきりを毎日に");
    expect(text).toContain("pain:悩み → proof:体験談 → offer:特典");
    expect(text).toContain("冒頭の共感が効いた");
  });

  it("marks market cases as estimates and omits missing fields", () => {
    const text = buildInsightTable([ref({ origin: "market", judge: null, cpa: null, memos: "" })]);
    expect(text).toContain("市場事例・推定");
    expect(text).not.toContain("CPA");
    expect(text).not.toContain("勝因");
  });

  it("returns a placeholder for no cases", () => {
    expect(buildInsightTable([])).toBe("（なし）");
  });
});

describe("buildAvoidList", () => {
  it("renders miss cases as things to avoid, with the loss memo", () => {
    const text = buildAvoidList([ref({ id: "m1", judge: "miss", memos: "訴求が弱かった", mainCopy: "とにかく安い" })]);
    expect(text).toContain("id=m1");
    expect(text).toContain("とにかく安い");
    expect(text).toContain("訴求が弱かった");
  });

  it("returns an empty string when there are none", () => {
    expect(buildAvoidList([])).toBe("");
  });
});

describe("parseAxisPlans", () => {
  const ids = new Set(["c1", "c2"]);

  it("keeps axes with valid source ids and kinds", () => {
    const plans = parseAxisPlans({ axes: [{ axis: "共感", kind: "inherit", basedOn: ["c1"] }, { axis: "新説", kind: "new", basedOn: [] }] }, ids, 3);
    expect(plans).toEqual([
      { axis: "共感", kind: "inherit", basedOn: ["c1"] },
      { axis: "新説", kind: "new", basedOn: [] },
    ]);
  });

  it("drops unknown source ids and falls back to kind 'new' when nothing valid remains for inherit/contrast", () => {
    const plans = parseAxisPlans({ axes: [{ axis: "共感", kind: "inherit", basedOn: ["zzz"] }] }, ids, 3);
    expect(plans).toEqual([{ axis: "共感", kind: "new", basedOn: [] }]);
  });

  it("accepts plain string axes (older shape) and caps at count", () => {
    const plans = parseAxisPlans({ axes: ["a", "b", "c", "d"] }, ids, 3);
    expect(plans.map((p) => p.axis)).toEqual(["a", "b", "c"]);
    expect(plans[0].kind).toBe("new");
  });

  it("returns [] for malformed input and removes duplicates", () => {
    expect(parseAxisPlans({}, ids, 3)).toEqual([]);
    expect(parseAxisPlans({ axes: ["a", "a"] }, ids, 3).map((p) => p.axis)).toEqual(["a"]);
  });
});

describe("checkRetryFeedback", () => {
  const plan = (checks: Plan["checks"]): Plan =>
    ({ axis: "x", article: { title: "t", firstView: "", blocks: [{ type: "pain", heading: "h", body: "" }], cta: "" }, rationale: { aim: "", hypothesis: "", inherited: [], playbookItemsUsed: [] }, checks }) as Plan;

  it("is null when there are no ng hits or similar copy", () => {
    expect(checkRetryFeedback(plan({ expression: [{ text: "x", law: null, alternative: null, severity: "warn" }], similarity: [] }))).toBeNull();
  });

  it("asks to fix ng expressions with alternatives", () => {
    const fb = checkRetryFeedback(plan({ expression: [{ text: "必ず痩せる", law: "薬機法", alternative: "サポートします", severity: "ng" }], similarity: [] }));
    expect(fb).toContain("必ず痩せる");
    expect(fb).toContain("薬機法");
    expect(fb).toContain("サポートします");
  });

  it("asks to rewrite copy too similar to a market case", () => {
    const fb = checkRetryFeedback(plan({ expression: [], similarity: [{ text: "朝のすっきり", combinationId: "c2", score: 0.95 }] }));
    expect(fb).toContain("朝のすっきり");
    expect(fb).toContain("c2");
  });
});

describe("parseTranslations", () => {
  const ids = new Set(["c1", "c2"]);

  it("keeps entries for known cases with both why and apply", () => {
    const items = parseTranslations({ items: [{ fromId: "c1", why: "冒頭の共感", apply: "朝の不調から入る" }] }, ids);
    expect(items).toEqual([{ fromId: "c1", why: "冒頭の共感", apply: "朝の不調から入る" }]);
  });

  it("drops unknown ids and entries missing why or apply", () => {
    const items = parseTranslations({ items: [{ fromId: "zzz", why: "a", apply: "b" }, { fromId: "c2", why: "", apply: "b" }, { fromId: "c2", why: "a" }, "x"] }, ids);
    expect(items).toEqual([]);
  });

  it("returns [] for malformed input and caps long text and item count", () => {
    expect(parseTranslations(null, ids)).toEqual([]);
    expect(parseTranslations({ items: "x" }, ids)).toEqual([]);
    const long = "あ".repeat(500);
    const many = Array.from({ length: 6 }, () => ({ fromId: "c1", why: long, apply: long }));
    const items = parseTranslations({ items: many }, ids);
    expect(items).toHaveLength(3);
    expect(items[0].why.length).toBeLessThanOrEqual(200);
    expect(items[0].apply.length).toBeLessThanOrEqual(200);
  });
});

describe("formatTranslations", () => {
  it("renders why and apply per case, empty string for none", () => {
    expect(formatTranslations([])).toBe("");
    const text = formatTranslations([{ fromId: "c1", why: "冒頭の共感", apply: "朝の不調から入る" }]);
    expect(text).toContain("c1");
    expect(text).toContain("冒頭の共感");
    expect(text).toContain("朝の不調から入る");
  });
});
