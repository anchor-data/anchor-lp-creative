import { describe, expect, it } from "vitest";
import { groupByVersion } from "./sb-candidate-group";

describe("groupByVersion", () => {
  it("groups media of one Version together, keeping first-seen order", () => {
    const rows = [
      { versionId: "v1", media: "a" },
      { versionId: "v2", media: "a" },
      { versionId: "v1", media: "b" },
    ];
    expect(groupByVersion(rows)).toEqual([
      { versionId: "v1", items: [rows[0], rows[2]] },
      { versionId: "v2", items: [rows[1]] },
    ]);
  });
  it("returns nothing for an empty list", () => {
    expect(groupByVersion([])).toEqual([]);
  });
});
