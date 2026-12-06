import { describe, expect, it } from "vitest";
import { canGroupUnder, isGroupedUnder, leaderOf, parsePlayerGroups } from "./ma-grouping";

const data = {
  result: [
    { player_id: "sala", display_name: "Sala", available: true, group_childs: ["cucina"], synced_to: null, can_group_with: ["cucina", "bagno"] },
    { player_id: "cucina", name: "Cucina", available: true, group_childs: [], synced_to: "sala", can_group_with: ["sala"] },
    { player_id: "bagno", name: "Bagno", available: false, group_childs: [], synced_to: null, can_group_with: [] },
  ],
};

describe("ma-grouping", () => {
  const groups = parsePlayerGroups(data);
  it("reads leaders and members", () => {
    expect(leaderOf("cucina", groups)).toBe("sala");
    expect(leaderOf("sala", groups)).toBe("sala");
    expect(isGroupedUnder("cucina", "sala", groups)).toBe(true);
    expect(isGroupedUnder("bagno", "sala", groups)).toBe(false);
  });
  it("does not offer unavailable players", () => {
    expect(canGroupUnder("bagno", "sala", groups)).toBe(false);
  });
  it("accepts a bare array and ignores errors", () => {
    expect(Object.keys(parsePlayerGroups(data.result))).toHaveLength(3);
    expect(parsePlayerGroups({ error: "x" })).toEqual({});
  });
});
