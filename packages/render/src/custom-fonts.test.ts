import type { Project } from "@webfm/model";
import { describe, expect, it } from "vitest";
import { customFontFaceCss, customFontOptions } from "./fonts";

const project = {
  fonts: [
    {
      id: "font_1",
      name: "Acme-Bold.woff2",
      family: "Acme",
      assetId: "asset_font",
      weight: 700,
      style: "italic",
      format: "woff2",
    },
    {
      id: "font_2",
      name: "Acme-Regular.woff2",
      family: "Acme",
      assetId: "asset_font",
      weight: 400,
      style: "normal",
      format: "woff2",
    },
    {
      id: "font_3",
      name: "Missing.woff2",
      family: "Missing",
      assetId: "asset_missing",
      weight: 400,
      style: "normal",
      format: "woff2",
    },
  ],
} as unknown as Project;

describe("custom font faces", () => {
  it("emits one @font-face per resolvable font file", () => {
    const css = customFontFaceCss(project, (assetId) =>
      assetId === "asset_font" ? "/assets/acme.woff2" : null,
    );
    expect(css.match(/@font-face/g)).toHaveLength(2);
    expect(css).toContain('font-family: "Acme"');
    expect(css).toContain('src: url("/assets/acme.woff2") format("woff2")');
    expect(css).toContain("font-weight: 700");
    expect(css).toContain("font-style: italic");
    expect(css).not.toContain("Missing");
  });

  it("lists one picker option per family", () => {
    expect(customFontOptions(project)).toEqual([
      { family: "Acme", category: "custom", google: false },
      { family: "Missing", category: "custom", google: false },
    ]);
  });
});
