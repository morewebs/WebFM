import type { Interaction, Page, Project, SceneNode } from "@webfm/model";
import { createFrame, createProject } from "@webfm/model";
import { describe, expect, it } from "vitest";
import {
  evaluateInteractionConditions,
  normalizeConditionPath,
  type InteractionConditionContext,
} from "./conditions";
import { renderPageToHtml } from "./html";
import { buildPageCss, nodeClassName } from "./index";
import type { RenderOptions } from "./types";

const PUBLISH: RenderOptions = { breakpointId: "bp_desktop", mode: "publish" };

function projectWith(children: SceneNode[] = []): { project: Project; page: Page } {
  const project = createProject({ name: "Conditions test", now: "2026-01-01T00:00:00.000Z" });
  const page = project.pages[0]!;
  page.root = createFrame({
    id: "node_root",
    name: "Desktop",
    props: {
      size: { width: { mode: "fill" }, height: { mode: "hug" } },
      style: { fill: null },
    },
    children,
  });
  return { project, page };
}

function effect(overrides: Partial<Interaction> = {}): Interaction {
  return {
    id: "i_effect",
    trigger: "hover",
    effect: "scale",
    direction: "down",
    duration: 300,
    delay: 0,
    easing: "ease",
    ...overrides,
  };
}

function context(
  overrides: Partial<InteractionConditionContext> = {},
): InteractionConditionContext {
  return {
    search: "",
    cookie: "",
    visitedPaths: [],
    formSubmitted: false,
    linkClicked: false,
    ...overrides,
  };
}

describe("evaluateInteractionConditions", () => {
  it("passes when every rule passes and fails on any miss", () => {
    const conditions = [
      { id: "c1", type: "url-param" as const, name: "promo", value: "1" },
      { id: "c2", type: "cookie" as const, name: "session" },
    ];
    expect(
      evaluateInteractionConditions(
        conditions,
        context({ search: "promo=1", cookie: "session=abc" }),
      ),
    ).toBe(true);
    expect(
      evaluateInteractionConditions(
        conditions,
        context({ search: "promo=2", cookie: "session=abc" }),
      ),
    ).toBe(false);
    expect(
      evaluateInteractionConditions(conditions, context({ search: "promo=1" })),
    ).toBe(false);
  });

  it("matches cookies by decoded name and value", () => {
    expect(
      evaluateInteractionConditions(
        [{ id: "c1", type: "cookie", name: "theme", value: "dark" }],
        context({ cookie: "a=1; theme=dark; b=2" }),
      ),
    ).toBe(true);
    expect(
      evaluateInteractionConditions(
        [{ id: "c1", type: "cookie", name: "theme", value: "light" }],
        context({ cookie: "theme=dark" }),
      ),
    ).toBe(false);
  });

  it("compares normalized visited paths", () => {
    expect(normalizeConditionPath("pricing/")).toBe("/pricing");
    expect(
      evaluateInteractionConditions(
        [{ id: "c1", type: "visited-page", path: "pricing/" }],
        context({ visitedPaths: ["/", "/pricing"] }),
      ),
    ).toBe(true);
  });

  it("reads the form and link session flags", () => {
    expect(
      evaluateInteractionConditions(
        [{ id: "c1", type: "form-submitted" }],
        context({ formSubmitted: true }),
      ),
    ).toBe(true);
    expect(
      evaluateInteractionConditions(
        [{ id: "c1", type: "link-clicked" }],
        context({ linkClicked: false }),
      ),
    ).toBe(false);
  });

  it("treats incomplete rules as unmet", () => {
    expect(
      evaluateInteractionConditions(
        [{ id: "c1", type: "url-param", name: "  " }],
        context({ search: "promo=1" }),
      ),
    ).toBe(false);
  });
});

describe("conditioned interaction CSS", () => {
  function cssFor(children: SceneNode[]): string {
    const { project, page } = projectWith(children);
    return buildPageCss(project, page, PUBLISH);
  }

  it("gates hover state rules behind the trigger class", () => {
    const card = createFrame({ id: "node_card" });
    card.interactions = [
      effect({
        conditions: [{ id: "c1", type: "url-param", name: "promo", value: "1" }],
      }),
    ];
    const css = cssFor([card]);
    const cls = nodeClassName("node_card");
    expect(css).toContain(`.wfm-hover-met.${cls}:hover`);
    expect(css).not.toMatch(new RegExp(`(^|\\n)\\.${cls}:hover`));
  });

  it("moves a conditioned appear animation off the base rule", () => {
    const card = createFrame({ id: "node_card" });
    card.interactions = [
      effect({
        trigger: "appear",
        effect: "fade",
        conditions: [{ id: "c1", type: "cookie", name: "session" }],
      }),
    ];
    const css = cssFor([card]);
    const cls = nodeClassName("node_card");
    expect(css).toContain(`.wfm-js .wfm-appear-met.${cls} {`);
    expect(css).toContain("@keyframes wfm-i_effect-appear");
    const baseRule = new RegExp(`\\.${cls} \\{([^}]*)\\}`).exec(css)?.[1] ?? "";
    expect(baseRule).not.toContain("animation");
  });

  it("gates the scroll hidden state behind the trigger class", () => {
    const card = createFrame({ id: "node_card" });
    card.interactions = [
      effect({
        id: "i_scroll",
        trigger: "scroll",
        effect: "fade",
        conditions: [{ id: "c1", type: "visited-page", path: "/" }],
      }),
    ];
    const css = cssFor([card]);
    expect(css).toContain('.wfm-js .wfm-scroll-met[data-wfm-scroll="i_scroll"]');
  });

  it("leaves unconditional interactions unchanged", () => {
    const card = createFrame({ id: "node_card" });
    card.interactions = [effect({ id: "i_plain" })];
    const css = cssFor([card]);
    const cls = nodeClassName("node_card");
    expect(css).toContain(`.${cls}:hover`);
    expect(css).not.toContain(".wfm-hover-met");
  });
});

describe("condition markup", () => {
  it("emits the trigger map for the runtime", () => {
    const card = createFrame({ id: "node_card" });
    card.interactions = [
      effect({
        conditions: [{ id: "c1", type: "url-param", name: "promo", value: "1" }],
      }),
    ];
    const { project, page } = projectWith([card]);
    const html = renderPageToHtml(project, page, PUBLISH);
    expect(html).toContain("data-wfm-conditions=");
    expect(html).toContain("url-param");
  });
});
