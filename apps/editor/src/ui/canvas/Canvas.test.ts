import { describe, expect, it } from "vitest";
import {
  centeredStageOffset,
  clampZoom,
  coerceCmsTextValue,
  fitZoom,
  constrainDelta,
  isDrawTool,
  keepAspectOnResize,
  nudgeDelta,
  GROUP_RESIZE_HANDLES,
  constrainChildRect,
  groupResizeValues,
  hasWheelScrollRoom,
  resizeRect,
  resizeSizePatch,
  STAGE_TOP,
  viewportPointToPage,
  wordRangeAt,
  zoomPanAtPointer,
} from "./Canvas";

describe("canvas geometry", () => {
  it("clamps zoom to the editor range", () => {
    expect(clampZoom(0.01)).toBe(0.1);
    expect(clampZoom(10)).toBe(4);
    expect(clampZoom(1.5)).toBe(1.5);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it("centers the page at the breakpoint width at 100% zoom", () => {
    const offset = centeredStageOffset(1400, 1200, 1, { x: 0, y: 0 });
    expect(offset).toEqual({ x: 100, y: STAGE_TOP });
    // The page spans exactly the breakpoint width.
    expect(offset.x + 1200).toBe(1300);
    expect(1400 - (offset.x + 1200)).toBe(100);
  });

  it("applies pan on top of the centered position", () => {
    expect(centeredStageOffset(1400, 1200, 1, { x: 40, y: -25 })).toEqual({
      x: 140,
      y: STAGE_TOP - 25,
    });
  });

  it("keeps the page point under the pointer when zooming", () => {
    const pointer = { x: 200, y: 300 };
    const before = centeredStageOffset(1400, 1200, 1, { x: 0, y: 0 });
    const pageBefore = viewportPointToPage(pointer, before, 1);
    const pan = zoomPanAtPointer(pointer, 1400, 1200, 1, 2, { x: 0, y: 0 });
    const after = centeredStageOffset(1400, 1200, 2, pan);
    const pageAfter = viewportPointToPage(pointer, after, 2);
    expect(pageAfter.x).toBeCloseTo(pageBefore.x);
    expect(pageAfter.y).toBeCloseTo(pageBefore.y);
  });

  it("constrains shift movement to the dominant axis", () => {
    expect(constrainDelta(30, 4, false)).toEqual({ x: 30, y: 4 });
    expect(constrainDelta(30, 4, true)).toEqual({ x: 30, y: 0 });
    expect(constrainDelta(4, -30, true)).toEqual({ x: 0, y: -30 });
  });

  it("resizes from every edge without changing the anchored side", () => {
    const start = { left: 100, top: 100, width: 200, height: 100 };
    expect(resizeRect(start, "se", 50, 50, false)).toEqual({
      left: 100,
      top: 100,
      width: 250,
      height: 150,
    });
    expect(resizeRect(start, "nw", -50, -50, false)).toEqual({
      left: 50,
      top: 50,
      width: 250,
      height: 150,
    });
    expect(resizeRect(start, "n", 0, 25, false)).toEqual({
      left: 100,
      top: 125,
      width: 200,
      height: 75,
    });
  });

  it("never goes below one pixel", () => {
    const start = { left: 100, top: 100, width: 200, height: 100 };
    const rect = resizeRect(start, "e", -500, 0, false);
    expect(rect.width).toBe(1);
    expect(rect.left).toBe(100);
  });

  it("honors a stored aspect ratio over the start rect", () => {
    const start = { left: 100, top: 100, width: 200, height: 50 };
    const rect = resizeRect(start, "se", 100, 0, true, 2);
    expect(rect.width).toBe(300);
    expect(rect.height).toBe(150);
    expect(rect.width / rect.height).toBeCloseTo(2);
  });

  it("preserves the aspect ratio with shift", () => {
    const start = { left: 100, top: 100, width: 200, height: 100 };
    const rect = resizeRect(start, "se", 100, 0, true);
    expect(rect.width).toBe(300);
    expect(rect.height).toBe(150);
    expect(rect.width / rect.height).toBeCloseTo(2);
  });

  it("keeps the aspect with Shift or a stored ratio lock", () => {
    expect(keepAspectOnResize(true, null)).toBe(true);
    expect(keepAspectOnResize(false, 1.5)).toBe(true);
    expect(keepAspectOnResize(false, null)).toBe(false);
    expect(keepAspectOnResize(false, undefined)).toBe(false);
    expect(keepAspectOnResize(false, 0)).toBe(false);
    expect(keepAspectOnResize(false, Number.NaN)).toBe(false);
  });

  it("maps arrow keys to pixel deltas", () => {
    expect(nudgeDelta("ArrowLeft", 1)).toEqual({ x: -1, y: 0 });
    expect(nudgeDelta("ArrowDown", 10)).toEqual({ x: 0, y: 10 });
    expect(nudgeDelta("Enter", 1)).toBeNull();
  });
});

describe("resize sizing modes", () => {
  it("fixes only the axes an edge handle moves", () => {
    expect(resizeSizePatch("e", 100.4, 20.6)).toEqual({
      width: { mode: "fixed", value: 100 },
    });
    expect(resizeSizePatch("w", 100.4, 20.6)).toEqual({
      width: { mode: "fixed", value: 100 },
    });
    expect(resizeSizePatch("n", 100.4, 20.6)).toEqual({
      height: { mode: "fixed", value: 21 },
    });
    expect(resizeSizePatch("s", 100.4, 20.6)).toEqual({
      height: { mode: "fixed", value: 21 },
    });
  });

  it("fixes both axes for a corner handle", () => {
    expect(resizeSizePatch("se", 100.4, 20.6)).toEqual({
      width: { mode: "fixed", value: 100 },
      height: { mode: "fixed", value: 21 },
    });
  });
});

describe("constraints", () => {
  const start = { width: 100, height: 100 };
  const next = { width: 150, height: 120 };
  const rect = { x: 10, y: 20, width: 30, height: 40 };

  it("leaves left and top children alone", () => {
    expect(
      constrainChildRect(rect, start, next, { horizontal: "left", vertical: "top" }),
    ).toEqual(rect);
  });

  it("pins children to the right and bottom", () => {
    expect(
      constrainChildRect(rect, start, next, { horizontal: "right", vertical: "bottom" }),
    ).toEqual({ x: 60, y: 40, width: 30, height: 40 });
  });

  it("stretches children pinned on both sides", () => {
    expect(
      constrainChildRect(rect, start, next, {
        horizontal: "left-right",
        vertical: "top-bottom",
      }),
    ).toEqual({ x: 10, y: 20, width: 80, height: 60 });
  });

  it("centres children", () => {
    expect(
      constrainChildRect(rect, start, next, { horizontal: "center", vertical: "center" }),
    ).toEqual({ x: 35, y: 30, width: 30, height: 40 });
  });

  it("scales position and size", () => {
    expect(
      constrainChildRect(rect, start, next, { horizontal: "scale", vertical: "scale" }),
    ).toEqual({ x: 15, y: 24, width: 45, height: 48 });
  });
});

describe("group resize", () => {
  it("offers four corner handles for a multi-selection", () => {
    expect(GROUP_RESIZE_HANDLES.map((entry) => entry.handle)).toEqual([
      "nw",
      "ne",
      "se",
      "sw",
    ]);
  });


  it("scales every selected rect from the group origin", () => {
    const start = { left: 100, top: 100, width: 200, height: 100 };
    const next = resizeRect(start, "se", 100, 50, false);
    const values = groupResizeValues(
      start,
      next,
      [
        {
          nodeId: "a",
          rect: { left: 120, top: 120, width: 40, height: 20 },
          parentLeft: 100,
          parentTop: 100,
        },
      ],
      1,
    );

    expect(values).toEqual([{ nodeId: "a", x: 30, y: 30, width: 60, height: 30 }]);
  });

  it("keeps child positions relative to their parent origin", () => {
    const start = { left: 100, top: 100, width: 200, height: 100 };
    const next = resizeRect(start, "se", 100, 50, false);
    const values = groupResizeValues(
      start,
      next,
      [
        {
          nodeId: "child",
          rect: { left: 120, top: 120, width: 40, height: 20 },
          parentLeft: 110,
          parentTop: 90,
        },
      ],
      1,
    );

    expect(values).toEqual([{ nodeId: "child", x: 20, y: 40, width: 60, height: 30 }]);
  });
});

describe("wheel scrolling", () => {
  const base = {
    scrollLeft: 0,
    scrollTop: 0,
    clientWidth: 100,
    clientHeight: 100,
    scrollWidth: 100,
    scrollHeight: 300,
  };

  it("lets a vertical scroll container consume wheel deltas with room", () => {
    expect(hasWheelScrollRoom("visible", "scroll", 0, 10, base)).toBe(true);
    expect(hasWheelScrollRoom("visible", "scroll", 0, -10, base)).toBe(false);
    expect(hasWheelScrollRoom("visible", "scroll", 0, -10, { ...base, scrollTop: 40 })).toBe(
      true,
    );
  });

  it("stops at the container edge", () => {
    expect(hasWheelScrollRoom("visible", "auto", 0, 10, { ...base, scrollTop: 200 })).toBe(
      false,
    );
  });

  it("uses per-axis overflow and horizontal deltas", () => {
    expect(hasWheelScrollRoom("scroll", "visible", 10, 0, { ...base, scrollWidth: 300 })).toBe(
      true,
    );
    expect(
      hasWheelScrollRoom("hidden", "visible", 10, 0, { ...base, scrollWidth: 300 }),
    ).toBe(false);
  });
});

describe("double-click word selection", () => {
  it("selects the word around the caret", () => {
    expect(wordRangeAt("Hello World", 8)).toEqual({ start: 6, end: 11 });
    expect(wordRangeAt("Hello World", 0)).toEqual({ start: 0, end: 5 });
    expect(wordRangeAt("Hello World", 11)).toEqual({ start: 6, end: 11 });
  });

  it("falls back to the word before whitespace", () => {
    expect(wordRangeAt("Hello World", 5)).toEqual({ start: 0, end: 5 });
    expect(wordRangeAt("", 0)).toEqual({ start: 0, end: 0 });
  });
});

describe("zoom to fit", () => {
  it("fits the limiting axis with a margin", () => {
    // 1400x900 viewport, 1200x1000 page: height is limiting.
    expect(fitZoom(1400, 900, 1200, 1000)).toBeCloseTo(772 / 1000);
    // With a short page the width is limiting.
    expect(fitZoom(1400, 900, 1200, 400)).toBeCloseTo(1272 / 1200);
  });

  it("clamps to the editor zoom range", () => {
    expect(fitZoom(2000, 1200, 100, 100)).toBe(4);
  });
});

describe("shape tools", () => {
  it("treats polygon and star as draw tools", () => {
    expect(isDrawTool("polygon")).toBe(true);
    expect(isDrawTool("star")).toBe(true);
    expect(isDrawTool("select")).toBe(false);
  });
});

describe("cms text editing values", () => {
  it("coerces bound text to the field type", () => {
    expect(coerceCmsTextValue("text", " Hello ")).toBe(" Hello ");
    expect(coerceCmsTextValue("number", "42")).toBe(42);
    expect(coerceCmsTextValue("number", "not a number")).toBeNull();
    expect(coerceCmsTextValue("boolean", "true")).toBe(true);
    expect(coerceCmsTextValue("boolean", "false")).toBe(false);
    expect(coerceCmsTextValue("boolean", "yes")).toBeNull();
  });
});
