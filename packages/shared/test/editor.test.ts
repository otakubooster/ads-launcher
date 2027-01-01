import { describe, expect, it } from "vitest";
import { duplicateAd, duplicateAdset, editorHasErrors, editorToPlan, newAd, newEditorDoc, validateEditor, type EditorDefaults } from "../src/editor";

const d: EditorDefaults = { brand: "Lumen", market: "US", date: "2026-11-01", pageId: "300", instagramUserId: null, pixelId: "500", event: "PURCHASE", link: "https://lumen.test", cta: "SHOP_NOW", urlTags: "utm_source=fb", features: {} };
const files = { f1: { ratio: "9:16", kind: "image" as const }, f2: { ratio: "4:5", kind: "image" as const } };

function ready() {
  const doc = newEditorDoc(d);
  doc.campaign.budget = 5000;
  const ad = doc.adsets[0]!.ads[0]!;
  ad.creativeIds = ["f1", "f2"];
  ad.primaryTexts = ["Glow by morning."];
  return doc;
}

describe("editor", () => {
  it("flags what Ads Manager would before publishing", () => {
    const doc = newEditorDoc(d);
    const issues = validateEditor(doc, files);
    expect(issues.map((i) => i.message)).toEqual(expect.arrayContaining(["Set the campaign budget.", "Add an image or video.", "Write the primary text."]));
    expect(editorHasErrors(validateEditor(ready(), files))).toBe(false);
  });

  it("needs a goal amount for cost cap and an end date for lifetime budgets", () => {
    const doc = ready();
    doc.campaign.bidStrategy = "COST_CAP";
    doc.campaign.budgetType = "lifetime";
    const messages = validateEditor(doc, files).map((i) => i.message);
    expect(messages).toContain("Set the cost per result goal.");
    expect(messages).toContain("A lifetime budget needs an end date.");
  });

  it("duplicates ad sets and ads with new keys and '- Copy' names", () => {
    const doc = ready();
    const set = duplicateAdset(doc.adsets[0]!);
    expect(set.key).not.toBe(doc.adsets[0]!.key);
    expect(set.name).toBe("Lumen US ad set 1 - Copy");
    expect(set.ads[0]!.key).not.toBe(doc.adsets[0]!.ads[0]!.key);
    expect(duplicateAd(doc.adsets[0]!.ads[0]!).name).toBe("Lumen US ad 1 - Copy");
  });

  it("turns into the runner's plan with every object's settings", () => {
    const doc = ready();
    doc.adsets[0]!.ads.push({ ...newAd(d, 2), creativeIds: ["f1"], primaryTexts: ["Two"] });
    const plan = editorToPlan(doc, files);
    expect(plan.totals).toEqual({ ads: 2, adsets: 1, dailyBudget: 5000 });
    expect(plan.campaign.settings?.campaignBudget).toBe(true);
    expect(plan.adsets[0]!.settings?.countries).toEqual(["US"]);
    expect(plan.adsets[0]!.ads[0]!.creative?.pageId).toBe("300");
    expect(plan.adsets[0]!.ads[0]!.placements.map((p) => p.placements)).toEqual(["Stories, Reels", "Feed"]);
  });
});

describe("ad sets into an existing campaign", () => {
  const files = { f1: { ratio: "4:5", kind: "image" as const } };
  const ready = (campaignBudget: boolean) => {
    const doc = newEditorDoc(d);
    doc.campaign = { ...doc.campaign, name: "", budget: 0, existing: { id: "c-uuid", metaId: "1202", name: "Scaling", campaignBudget, bidStrategy: "LOWEST_COST_WITHOUT_CAP" } };
    const s = doc.adsets[0]!;
    s.budget = 3000;
    s.ads[0] = { ...s.ads[0]!, creativeIds: ["f1"], primaryTexts: ["Hi"] };
    return doc;
  };
  it("uses the campaign on Meta: no new campaign, no campaign checks, its budget mode", () => {
    const cbo = ready(true);
    expect(editorHasErrors(validateEditor(cbo, files))).toBe(false);
    const plan = editorToPlan(cbo, files);
    expect(plan.campaign).toMatchObject({ source: "existing", metaId: "1202", name: "Scaling" });
    expect(plan.adsets[0]!.dailyBudget).toBeNull();
  });
  it("gives each ad set its own budget when the campaign has none", () => {
    const abo = ready(false);
    expect(editorToPlan(abo, files).adsets[0]!.dailyBudget).toBe(3000);
    abo.adsets[0]!.budget = 0;
    expect(validateEditor(abo, files).map((i) => i.message)).toContain("Set the ad set budget.");
  });
});

describe("ads into an existing ad set, from an existing post", () => {
  function inAdset() {
    const doc = ready();
    doc.campaign.existing = { id: "c-uuid", metaId: "120001", name: "Lumen_US_Prospecting", campaignBudget: true, bidStrategy: "LOWEST_COST_WITHOUT_CAP" };
    const s = doc.adsets[0]!;
    s.existing = { id: "s-uuid", metaId: "130001", name: "Lumen_US_glow_1" };
    s.countries = [];
    const ad = s.ads[0]!;
    ad.setup = "existing_post";
    ad.postId = "https://www.facebook.com/300/posts/987654321098765/";
    return doc;
  }

  it("skips the ad set's own checks and creates only the ads", () => {
    const doc = inAdset();
    expect(editorHasErrors(validateEditor(doc, files))).toBe(false);
    const plan = editorToPlan(doc, files);
    expect(plan.campaign.source).toBe("existing");
    expect(plan.adsets[0]).toMatchObject({ source: "existing", existingMetaId: "130001", name: "Lumen_US_glow_1", dailyBudget: null, settings: undefined });
    expect(plan.adsets[0]!.ads[0]!.group).toEqual({ key: doc.adsets[0]!.ads[0]!.key, creativeIds: [], postId: "300_987654321098765" });
    expect(plan.adsets[0]!.ads[0]!.placements).toEqual([]);
  });

  it("explains a post link that hides the ID, and an existing ad set without its campaign", () => {
    const doc = inAdset();
    doc.adsets[0]!.ads[0]!.postId = "https://www.facebook.com/share/p/1AbCdEf/";
    expect(validateEditor(doc, files).map((i) => i.message).join(" ")).toMatch(/doesn't show the post's ID/);
    doc.campaign.existing = null;
    expect(validateEditor(doc, files).map((i) => i.message)).toContain("This ad set belongs to an existing campaign. Choose that campaign, or remove the ad set.");
  });
});

describe("Flexible ads in the editor", () => {
  const many = { ...files, f3: { ratio: "1:1", kind: "image" as const }, f4: { ratio: "9:16", kind: "video" as const } };

  it("takes images and videos together as options, Meta picks", () => {
    const doc = ready();
    const ad = doc.adsets[0]!.ads[0]!;
    Object.assign(ad, { flexible: true, creativeIds: ["f1", "f2", "f3", "f4"] });
    expect(editorHasErrors(validateEditor(doc, many))).toBe(false);
    const planned = editorToPlan(doc, many).adsets[0]!.ads[0]!;
    expect(planned.group).toMatchObject({ creativeIds: ["f1", "f2", "f3", "f4"], flexible: true });
    expect(planned.placements.every((p) => p.placements === "Option (Meta picks)")).toBe(true);
  });

  it("needs 2 files, and a single ad says which ones it can't use", () => {
    const doc = ready();
    const ad = doc.adsets[0]!.ads[0]!;
    Object.assign(ad, { flexible: true, creativeIds: ["f1"] });
    expect(validateEditor(doc, many).map((i) => i.message)).toContain("A Flexible ad needs at least 2 images or videos.");
    Object.assign(ad, { flexible: false, creativeIds: ["f1", "f2", "f3"] });
    expect(validateEditor(doc, many).map((i) => i.message).join(" ")).toMatch(/1 file isn't used.*Turn on Flexible/);
    Object.assign(ad, { creativeIds: ["f1", "f4"] });
    expect(validateEditor(doc, many).map((i) => i.message)).toContain("Use either images or videos in one ad, not both. A Flexible ad can mix them.");
  });

  it("stops a primary text Meta won't take in a Flexible ad, and lets a single ad have it", () => {
    const doc = ready();
    const ad = doc.adsets[0]!.ads[0]!;
    Object.assign(ad, { flexible: true, creativeIds: ["f1", "f2", "f3"], primaryTexts: ["y".repeat(10_001)] });
    expect(validateEditor(doc, many).map((i) => i.message)).toContain(
      "The primary text has 10,001 characters; Meta takes at most 10,000 per text in a Flexible ad. Shorten it, or set Format to Single image or video, which takes the full text.",
    );
    Object.assign(ad, { flexible: false, creativeIds: ["f1", "f2"] });
    expect(editorHasErrors(validateEditor(doc, many))).toBe(false);
  });

  it("ignores Flexible on an existing post", () => {
    const doc = ready();
    Object.assign(doc.adsets[0]!.ads[0]!, { flexible: true, setup: "existing_post", postId: "300_987654321098765" });
    expect(editorToPlan(doc, many).adsets[0]!.ads[0]!.group.flexible).toBeUndefined();
  });
});
