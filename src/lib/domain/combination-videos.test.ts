import { describe, expect, it } from "vitest";
import { extraVideoSchema, videoSpendSchema, extraVideosSchema, nextFreeRank } from "./combination-videos";

describe("extraVideoSchema", () => {
  it("accepts a URL", () => {
    expect(extraVideoSchema.safeParse({ sourceUrl: "https://example.com/v.mp4" }).success).toBe(true);
  });
  it("accepts an uploaded file", () => {
    expect(extraVideoSchema.safeParse({ r2Key: "video/abc" }).success).toBe(true);
  });
  it("requires a file or a URL", () => {
    expect(extraVideoSchema.safeParse({ mainCopy: "x" }).success).toBe(false);
  });
  it("rejects a non-http URL", () => {
    expect(extraVideoSchema.safeParse({ sourceUrl: "ftp://example.com/v" }).success).toBe(false);
  });
  it("treats an empty duration as missing", () => {
    const r = extraVideoSchema.parse({ r2Key: "k", durationSec: "" });
    expect(r.durationSec).toBeUndefined();
  });
});

describe("extraVideosSchema", () => {
  const v = { sourceUrl: "https://example.com/v.mp4" };
  it("defaults to none", () => {
    expect(extraVideosSchema.parse(undefined)).toEqual([]);
  });
  it("allows up to two extras (3 videos with the first)", () => {
    expect(extraVideosSchema.safeParse([v, v]).success).toBe(true);
  });
  it("rejects a third extra", () => {
    expect(extraVideosSchema.safeParse([v, v, v]).success).toBe(false);
  });
});

describe("nextFreeRank", () => {
  it("fills 2nd then 3rd", () => {
    expect(nextFreeRank([])).toBe(2);
    expect(nextFreeRank([2])).toBe(3);
    expect(nextFreeRank([3])).toBe(2);
  });
  it("returns null when full", () => {
    expect(nextFreeRank([2, 3])).toBeNull();
  });
});

describe("videoSpendSchema", () => {
  it("accepts a non-negative integer and treats blank as unset", () => {
    expect(videoSpendSchema.parse("500000")).toBe(500000);
    expect(videoSpendSchema.parse("")).toBeUndefined();
    expect(videoSpendSchema.parse(undefined)).toBeUndefined();
  });
  it("rejects negatives and decimals", () => {
    expect(videoSpendSchema.safeParse(-1).success).toBe(false);
    expect(videoSpendSchema.safeParse(1.5).success).toBe(false);
  });
});
