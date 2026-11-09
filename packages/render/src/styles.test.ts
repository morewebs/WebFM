import type { BoxProps } from "@webfm/model";
import { defaultBoxProps } from "@webfm/model";
import { describe, expect, it } from "vitest";
import { styleToCss } from "./css";
import { clipPathFor, resolveBoxStyles } from "./styles";

describe("shape clip paths", () => {
  it("builds a regular polygon with a vertex at the top", () => {
    expect(clipPathFor({ type: "polygon", sides: 4 })).toBe(
      "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)",
    );
    expect(clipPathFor({ type: "polygon", sides: 3 })).toBe(
      "polygon(50% 0%, 93.3% 75%, 6.7% 75%)",
    );
  });

  it("builds a star alternating outer and inner radii", () => {
    expect(clipPathFor({ type: "star", points: 4, innerRadius: 0.5 })).toBe(
      "polygon(50% 0%, 67.68% 32.32%, 100% 50%, 67.68% 67.68%, 50% 100%, 32.32% 67.68%, 0% 50%, 32.32% 32.32%)",
    );
  });

  it("clamps degenerate shapes to a valid polygon", () => {
    expect(clipPathFor({ type: "polygon", sides: 1 })).toBe(
      "polygon(50% 0%, 93.3% 75%, 6.7% 75%)",
    );
    expect(clipPathFor({ type: "star", points: 2, innerRadius: 0 })).toContain(
      "polygon(",
    );
  });
});

function box(style: Partial<BoxProps["style"]>): BoxProps {
  const base = defaultBoxProps();
  return { ...base, style: { ...base.style, ...style } };
}

describe("visual style properties", () => {
  it("resolves blur, backdrop blur, cursor and user-select", () => {
    const resolved = resolveBoxStyles(
      box({ blur: 8, backdropBlur: 4, cursor: "pointer", userSelect: "none" }),
      { parentLayout: "root" },
    );
    expect(resolved.filter).toBe("blur(8px)");
    expect(resolved.backdropFilter).toBe("blur(4px)");
    expect(resolved.cursor).toBe("pointer");
    expect(resolved.userSelect).toBe("none");
  });

  it("publishes them through the shared CSS serializer", () => {
    const css = styleToCss(
      resolveBoxStyles(
        box({ blur: 8, backdropBlur: 6, cursor: "pointer", userSelect: "none" }),
        { parentLayout: "root" },
      ),
    );
    expect(css).toContain("filter: blur(8px);");
    expect(css).toContain("backdrop-filter: blur(6px);");
    expect(css).toContain("cursor: pointer;");
    expect(css).toContain("user-select: none;");
  });
});
