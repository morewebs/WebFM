import { createProject } from "@webfm/model";
import { describe, expect, it } from "vitest";
import { pageTransitionCss } from "./transitions";

describe("page transitions", () => {
  it("emits a fade enter animation", () => {
    const page = createProject().pages[0]!;
    page.transition = {
      effect: "fade",
      direction: "down",
      duration: 450,
      easing: "ease-out",
    };

    const css = pageTransitionCss(page);
    expect(css).toContain("@keyframes wfm-page-enter");
    expect(css).toContain("from { opacity: 0; }");
    expect(css).toContain("to { opacity: 1; }");
    expect(css).toContain(".wfm-page { animation: wfm-page-enter 450ms ease-out 0ms both; }");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("slides in from the chosen direction", () => {
    const page = createProject().pages[0]!;
    page.transition = {
      effect: "slide",
      direction: "left",
      duration: 300,
      easing: "linear",
    };

    const css = pageTransitionCss(page);
    expect(css).toContain(
      "from { opacity: 0; transform: translate3d(24px, 0, 0); }",
    );
    expect(css).toContain("to { opacity: 1; transform: none; }");
  });

  it("emits nothing without a transition", () => {
    expect(pageTransitionCss(createProject().pages[0]!)).toBe("");
  });
});
