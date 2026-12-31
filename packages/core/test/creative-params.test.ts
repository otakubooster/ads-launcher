import { ALL_CREATIVE_FEATURE_KEYS } from "@fahd/shared/meta-options";
import { describe, expect, it } from "vitest";
import { acceptedFeatureKeys, buildCreativeParams, creativeFeatureSpec, flexibleAssetGroups, type CreativeFile } from "../src";

const image = (ratio: string, hash: string): CreativeFile => ({ ratio, kind: "image", imageHash: hash, videoId: null, thumbnailUrl: null });
const video = (ratio: string, id: string): CreativeFile => ({ ratio, kind: "video", imageHash: null, videoId: id, thumbnailUrl: "https://t/x.jpg" });
const copy = { primaryTexts: ["One", "Two"], headlines: ["Head"], descriptions: ["Desc"], cta: "SHOP_NOW", link: "https://lumen.example/us" };
const spec = (p: Record<string, unknown>) => (p.degrees_of_freedom_spec as { creative_features_spec: Record<string, { enroll_status: string }> }).creative_features_spec;

describe("Advantage+ creative enhancements", () => {
  it("sends every enhancement as off, unless one of the app's toggles is on", () => {
    const p = buildCreativeParams({ name: "a", pageId: "300", instagramUserId: null, files: [image("4:5", "h1")], copy, urlTags: null, features: { image_touchups: "OPT_IN", site_extensions: "OPT_IN" } });
    const s = spec(p);
    expect(s.image_touchups).toEqual({ enroll_status: "OPT_IN" });
    // Not a toggle in the app: never turned on, whatever the stored choices say.
    expect(s.site_extensions).toEqual({ enroll_status: "OPT_OUT" });
    for (const k of ["add_text_overlay", "creative_stickers", "description_automation", "enhance_cta", "image_animation", "image_templates", "product_extensions", "reveal_details_over_time", "text_optimizations"]) expect(s[k]).toEqual({ enroll_status: "OPT_OUT" });
    expect(Object.keys(s).some((k) => k.startsWith("video_"))).toBe(false);
    expect(p.contextual_multi_ads).toEqual({ enroll_status: "OPT_OUT" });
  });

  it("keeps image-only keys off videos, sends all of them for posts, and skips refused keys", () => {
    const v = creativeFeatureSpec({}, { isVideo: true, isPost: false });
    expect(Object.keys(v).some((k) => k.startsWith("image_"))).toBe(false);
    expect(v.video_auto_crop).toEqual({ enroll_status: "OPT_OUT" });
    expect(Object.keys(creativeFeatureSpec({}, { isVideo: false, isPost: true }))).toEqual([...ALL_CREATIVE_FEATURE_KEYS]);
    expect(creativeFeatureSpec({}, { isVideo: false, isPost: false, rejected: new Set(["site_extensions"]) }).site_extensions).toBeUndefined();
    const post = buildCreativeParams({ name: "p", pageId: "300", instagramUserId: null, files: [], copy, urlTags: "utm_source=fb", features: {}, postId: "300_1" });
    expect(post.contextual_multi_ads).toEqual({ enroll_status: "OPT_OUT" });
    expect(Object.values(spec(post)).every((x) => x.enroll_status === "OPT_OUT")).toBe(true);
  });

  it("trusts Meta's list of accepted keys only when it's the whole list", () => {
    const long = new Error("(#100) Param key 'pac_relaxation' in degrees_of_freedom_spec[creative_features_spec] must be one of {IMAGE_TOUCHUPS, IMAGE_TEMPLATES, TEXT_OPTIMIZATIONS, ENHANCE_CTA, INLINE_COMMENT, VIDEO_AUTO_CROP} - got \"pac_relaxation\".");
    expect(acceptedFeatureKeys(long)).toEqual(new Set(["image_touchups", "image_templates", "text_optimizations", "enhance_cta", "inline_comment", "video_auto_crop"]));
    expect(acceptedFeatureKeys(new Error("(#100) Param key 'music' in degrees_of_freedom_spec[creative_features_spec] must be one of {IG_VIDEO_NATIVE_SUBTITLE, IMAGE_ANIMATION} - got \"music\"."))).toBeNull();
    expect(acceptedFeatureKeys(new Error("Something else"))).toBeNull();
  });
});

describe("Flexible format", () => {
  it("puts every image and video, up to 5 texts per type and the button in one asset group", () => {
    const g = flexibleAssetGroups([image("1:1", "h1"), image("9:16", "h2"), video("4:5", "v1")], { ...copy, primaryTexts: ["1", "2", "3", "4", "5", "6"] });
    expect(g).toEqual({
      groups: [
        {
          images: [{ hash: "h1" }, { hash: "h2" }],
          videos: [{ video_id: "v1" }],
          texts: [
            ...["1", "2", "3", "4", "5"].map((text) => ({ text, text_type: "primary_text" })),
            { text: "Head", text_type: "headline" },
            { text: "Desc", text_type: "description" },
          ],
          call_to_action: { type: "SHOP_NOW", value: { link: "https://lumen.example/us" } },
        },
      ],
    });
    expect(flexibleAssetGroups([image("1:1", "h1")], copy).groups).toEqual([expect.not.objectContaining({ videos: expect.anything() })]);
  });
});
