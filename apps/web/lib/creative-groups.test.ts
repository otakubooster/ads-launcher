import { describe, expect, it } from "vitest";
import { groupKey } from "@fahd/shared/creatives";
import { groupLibrary, ratioLabel } from "./creative-groups";

let n = 0;
const file = (fileName: string, ratio: string | null, brandId = "b1") => ({ id: `id${++n}`, brandId, fileName, ratio, groupKey: groupKey(fileName), createdAt: `2026-11-0${n}T00:00:00Z` });

describe("groupLibrary", () => {
  it("shows four uploads called 'image' as four creatives, and pairs sized names", () => {
    const groups = groupLibrary([file("image.png", "4:5"), file("image.png", "4:5"), file("image.jpg", "1:1"), file("image.jpg", "1:1"), file("hook3_9x16.mp4", "9:16"), file("hook3_4x5.mp4", "4:5")]);
    expect(groups.map((g) => [g.name, g.items.length])).toEqual([
      ["hook3", 2],
      ["image (4)", 1],
      ["image (3)", 1],
      ["image (2)", 1],
      ["image", 1],
    ]);
  });
  it("keeps brands apart and labels odd shapes 'Other'", () => {
    expect(groupLibrary([file("hero.png", "4:5", "b1"), file("hero.png", "4:5", "b2")]).map((g) => g.id)).toEqual(["b2:hero", "b1:hero"]);
    expect(ratioLabel(null)).toBe("Other");
  });
});
