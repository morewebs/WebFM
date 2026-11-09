import { describe, expect, it } from "vitest";
import {
  addFontAsset,
  createProject,
  fontFamilyFromFilename,
  fontFormatFromFilename,
  normalizeProject,
  removeFontAsset,
  updateFontAsset,
} from "./index";

function project() {
  const p = createProject({ name: "Fonts", now: "2026-01-01T00:00:00.000Z" });
  p.assets.push({
    id: "asset_font",
    name: "Acme-Sans-Bold.woff2",
    mimeType: "font/woff2",
    size: 128,
    url: "/api/projects/p/assets/asset_font",
    createdAt: "2026-01-01T00:00:00.000Z",
  });
  return p;
}

describe("custom fonts", () => {
  it("normalizes legacy documents and derives family and format", () => {
    const created = project();
    expect(created.fonts).toEqual([]);
    const legacy = { ...created } as Record<string, unknown>;
    delete legacy.fonts;
    expect(normalizeProject(legacy as never).fonts).toEqual([]);
    expect(fontFamilyFromFilename("Acme-Sans_Bold.woff2")).toBe("Acme Sans Bold");
    expect(fontFormatFromFilename("Acme.ttf")).toBe("truetype");
    expect(fontFormatFromFilename("Acme.otf")).toBe("opentype");
    expect(fontFormatFromFilename("Acme.png")).toBeNull();
  });

  it("registers, updates and removes a font", () => {
    const draft = project();
    const id = addFontAsset(draft, {
      name: "Acme-Sans-Bold.woff2",
      assetId: "asset_font",
    });
    expect(draft.fonts[0]).toMatchObject({
      id,
      family: "Acme Sans Bold",
      weight: 400,
      style: "normal",
      format: "woff2",
    });
    updateFontAsset(draft, id, { family: "Acme Display", weight: 700, style: "italic" });
    expect(draft.fonts[0]).toMatchObject({
      family: "Acme Display",
      weight: 700,
      style: "italic",
    });
    removeFontAsset(draft, id);
    expect(draft.fonts).toEqual([]);
    expect(() =>
      addFontAsset(draft, { name: "Missing.woff2", assetId: "asset_missing" }),
    ).toThrow(/was not found/);
  });
});
