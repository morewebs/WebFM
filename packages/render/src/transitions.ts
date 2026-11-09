import type { Page, PageTransition } from "@webfm/model";

const ENTER_ANIMATION = "wfm-page-enter";

function easingCss(transition: PageTransition): string {
  if (transition.easing !== "cubic-bezier") return transition.easing;
  const [x1, y1, x2, y2] = transition.customEasing ?? [0.4, 0, 0.2, 1];
  return `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`;
}

function slideOffset(direction: PageTransition["direction"]): string {
  switch (direction) {
    case "up":
      return "translate3d(0, 24px, 0)";
    case "down":
      return "translate3d(0, -24px, 0)";
    case "left":
      return "translate3d(24px, 0, 0)";
    case "right":
      return "translate3d(-24px, 0, 0)";
  }
}

/**
 * Page-level enter animation for Preview and published pages. The editor
 * canvas never applies it.
 */
export function pageTransitionCss(page: Page): string {
  const transition = page.transition;
  if (!transition) return "";

  const from =
    transition.effect === "fade"
      ? "opacity: 0;"
      : `opacity: 0; transform: ${slideOffset(transition.direction)};`;
  const to =
    transition.effect === "fade" ? "opacity: 1;" : "opacity: 1; transform: none;";

  return [
    `@keyframes ${ENTER_ANIMATION} {`,
    `  from { ${from} }`,
    `  to { ${to} }`,
    "}",
    `.wfm-page { animation: ${ENTER_ANIMATION} ${transition.duration}ms ${easingCss(transition)} 0ms both; }`,
    "@media (prefers-reduced-motion: reduce) { .wfm-page { animation: none; } }",
  ].join("\n");
}
