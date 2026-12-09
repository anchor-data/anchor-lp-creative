import { describe, expect, it } from "vitest";
import { dproConditionSchema, parseKeywords } from "./dpro-condition";

const valid = { categoryId: "c1", dproGenre: "28", keywords: ["洗顔"], media: ["meta"], minEstSpend: 100000, minDays: 7, topN: 20, isActive: true };

describe("parseKeywords", () => {
  it("splits on commas and line breaks, keeps inner spaces, removes duplicates", () => {
    expect(parseKeywords("洗顔, 泡 洗顔料、美容液\n洗顔")).toEqual(["洗顔", "泡 洗顔料", "美容液"]);
    expect(parseKeywords("  ")).toEqual([]);
  });
});

describe("dproConditionSchema", () => {
  it("accepts a full condition", () => {
    expect(dproConditionSchema.safeParse(valid).success).toBe(true);
  });
  it("accepts a condition with no filters except the category", () => {
    expect(dproConditionSchema.safeParse({ ...valid, dproGenre: null, keywords: [], media: [], minEstSpend: null, minDays: null }).success).toBe(true);
  });
  it("rejects bad values", () => {
    expect(dproConditionSchema.safeParse({ ...valid, dproGenre: "abc" }).success).toBe(false);
    expect(dproConditionSchema.safeParse({ ...valid, topN: 0 }).success).toBe(false);
    expect(dproConditionSchema.safeParse({ ...valid, topN: 101 }).success).toBe(false);
    expect(dproConditionSchema.safeParse({ ...valid, media: ["myspace"] }).success).toBe(false);
    expect(dproConditionSchema.safeParse({ ...valid, minEstSpend: -1 }).success).toBe(false);
    expect(dproConditionSchema.safeParse({ ...valid, keywords: Array(11).fill("a") }).success).toBe(false);
  });
});
