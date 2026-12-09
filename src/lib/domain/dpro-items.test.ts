import { describe, expect, it } from "vitest";
import { buildSearchArgs, cleanText, mediaFromApp, parseCount, selectCandidates, toIngestItem, youtubeIdFromThumbnail, youtubeIdFromUrl, type DproCondition, type DproItem } from "./dpro-items";

const cond: DproCondition = { id: "c1", categoryId: "cat1", dproGenre: "28", keywords: ["洗顔", "泡"], media: ["meta"], minEstSpend: 100000, minDays: 7, topN: 2 };
const item = (over: Partial<DproItem> = {}): DproItem => ({ id: 1, app_name: "Instagram", cost: "73049942", play_count: "36,525", streaming_period: "29日", ...over });

describe("parsing", () => {
  it("parses display numbers", () => {
    expect(parseCount("36,525")).toBe(36525);
    expect(parseCount("29日")).toBe(29);
    expect(parseCount("-")).toBeUndefined();
    expect(parseCount(null)).toBeUndefined();
  });
  it("treats placeholders as empty and strips the BOM", () => {
    expect(cleanText("-")).toBeUndefined();
    expect(cleanText("更新中")).toBeUndefined();
    expect(cleanText("﻿ hello ")).toBe("hello");
  });
  it("maps DPro apps to media codes", () => {
    expect(mediaFromApp("Instagram")).toBe("meta");
    expect(mediaFromApp("SmartNews")).toBe("smartnews");
    expect(mediaFromApp("X")).toBe("x");
    expect(mediaFromApp("Twitter")).toBe("x");
    expect(mediaFromApp("Pinterest")).toBe("other");
  });
});

describe("toIngestItem", () => {
  it("converts strings to numbers and drops placeholders", () => {
    const r = toIngestItem(item({ advertiser_name: "更新中", account_name: "Busan", ad_sentence: "-", ad_all_sentence: "本文", duration: "0秒", transition_url: "https://example.com/lp", thumbnail_url: "not-a-url" }), cond);
    expect(r).toMatchObject({ dproAdId: "1", categoryId: "cat1", conditionId: "c1", advertiser: "Busan", adText: "本文", media: "meta", estSpend: 73049942, deliveryDays: 29, views: 36525, lpUrl: "https://example.com/lp" });
    expect(r.durationSec).toBeUndefined();
    expect(r.thumbnailUrl).toBeUndefined();
  });
});

describe("buildSearchArgs", () => {
  it("builds filters from the condition", () => {
    expect(buildSearchArgs(cond)).toEqual({ limit: 100, interval: 7, sort: "cost_difference-desc", cost: "gte:100000", streaming_period: "gte:7", genre_id: "28", keyword: "in:洗顔,泡", keyword_logic: "or" });
  });
  it("omits unset filters", () => {
    expect(buildSearchArgs({ ...cond, dproGenre: null, keywords: [], minEstSpend: null, minDays: null })).toEqual({ limit: 100, interval: 7, sort: "cost_difference-desc" });
  });
});

describe("selectCandidates", () => {
  it("filters by media then takes the top N", () => {
    const rows = [item({ id: 1 }), item({ id: 2, app_name: "TikTok" }), item({ id: 3 }), item({ id: 4 })];
    expect(selectCandidates(rows, cond).map((r) => r.id)).toEqual([1, 3]);
  });
  it("keeps every medium when the condition names none", () => {
    expect(selectCandidates([item({ id: 1 }), item({ id: 2, app_name: "TikTok" })], { ...cond, media: [], topN: 5 })).toHaveLength(2);
  });
});

describe("youtube ids", () => {
  it("reads the id from DPro thumbnail paths", () => {
    expect(youtubeIdFromThumbnail("https://assets.douga-pro.com/youtube/dC7FF-0HkWI/thumbnail.webp")).toBe("dC7FF-0HkWI");
    expect(youtubeIdFromThumbnail("https://assets.douga-pro.com/shorts/kC7bmu9_PUM/thumbnail.webp")).toBe("kC7bmu9_PUM");
    expect(youtubeIdFromThumbnail("https://assets.douga-pro.com/facebook/123456/thumbnail.webp")).toBeNull();
    expect(youtubeIdFromThumbnail(null)).toBeNull();
  });
  it("reads the id from creative source URLs", () => {
    expect(youtubeIdFromUrl("https://www.youtube.com/watch?v=dC7FF-0HkWI")).toBe("dC7FF-0HkWI");
    expect(youtubeIdFromUrl("https://www.youtube.com/shorts/kC7bmu9_PUM")).toBe("kC7bmu9_PUM");
    expect(youtubeIdFromUrl("https://youtu.be/dC7FF-0HkWI")).toBe("dC7FF-0HkWI");
    expect(youtubeIdFromUrl("https://example.com/watch?v=dC7FF-0HkWI")).toBeNull();
    expect(youtubeIdFromUrl("https://drive.google.com/file/d/abc/view")).toBeNull();
  });
});
