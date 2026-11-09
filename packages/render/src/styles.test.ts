import { describe, expect, it } from "vitest";
import { clipPathFor } from "./styles";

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
