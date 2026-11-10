import type { Interaction, OverlaySettings, Page, Project, SceneNode } from "@webfm/model";
import { createFrame, createProject } from "@webfm/model";
import { describe, expect, it } from "vitest";
import { renderPageToHtml } from "./html";
import { buildPageCss, nodeClassName } from "./index";
import type { RenderOptions } from "./types";

const PUBLISH: RenderOptions = { breakpointId: "bp_desktop", mode: "publish" };

const SETTINGS: OverlaySettings = {
  position: "center",
  backdrop: true,
  closeOnEscape: true,
  effect: "scale",
  duration: 250,
  easing: "ease-out",
};

function projectWith(children: SceneNode[] = []): { project: Project; page: Page } {
  const project = createProject({ name: "Overlay test", now: "2026-01-01T00:00:00.000Z" });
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

function openEffect(targetNodeId: string): Interaction {
  return {
    id: "i_open",
    trigger: "tap",
    effect: "show-overlay",
    direction: "down",
    duration: 300,
    delay: 0,
    easing: "ease",
    targetNodeId,
  };
}

function overlayFixture(): { project: Project; page: Page; overlay: SceneNode; source: SceneNode } {
  const overlay = createFrame({ id: "node_overlay", name: "Modal" });
  overlay.overlay = SETTINGS;
  const source = createFrame({ id: "node_source", name: "Open" });
  source.interactions = [openEffect("node_overlay")];
  const { project, page } = projectWith([source, overlay]);
  return { project, page, overlay, source };
}

describe("overlay markup", () => {
  it("renders the fixed wrapper, backdrop and trigger hook", () => {
    const { project, page } = overlayFixture();
    const html = renderPageToHtml(project, page, PUBLISH);

    expect(html).toContain("wfm-overlay wfm-overlay--center");
    expect(html).toContain('data-wfm-overlay="node_overlay"');
    expect(html).toContain('data-wfm-overlay-escape="true"');
    expect(html).toContain("wfm-overlay__backdrop");
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("data-wfm-show-overlay=");
    expect(html).toContain("node_overlay");
  });

  it("does not render the overlay wrapper in the editor", () => {
    const { project, page } = overlayFixture();
    const html = renderPageToHtml(project, page, {
      breakpointId: "bp_desktop",
      mode: "editor",
    });
    expect(html).not.toContain("wfm-overlay__backdrop");
  });
});

describe("overlay CSS", () => {
  it("emits hidden/open chrome, placement and the enter animation", () => {
    const { project, page } = overlayFixture();
    const css = buildPageCss(project, page, PUBLISH);

    expect(css).toContain(".wfm-overlay {");
    expect(css).toContain("display: none");
    expect(css).toContain(".wfm-overlay.wfm-overlay-open");
    expect(css).toContain(".wfm-overlay--center");
    expect(css).toContain("wfm-overlay-enter-node_overlay");
    expect(css).toContain("wfm-overlay-exit-node_overlay");
    expect(css).toContain(".wfm-overlay-closing");
    expect(css).toContain(
      '.wfm-overlay[data-wfm-overlay="node_overlay"].wfm-overlay-open .wfm-overlay__content',
    );
    expect(css).toContain("scale(0.96)");
    expect(css).toContain(`.wfm-overlay .${nodeClassName("node_overlay")}`);
  });

  it("translates the content by the configured offset", () => {
    const { project, page, overlay } = overlayFixture();
    overlay.overlay = { ...SETTINGS, offsetX: 40, offsetY: -20 };
    const css = buildPageCss(project, page, PUBLISH);
    expect(css).toContain("translate: 40px -20px");
  });

  it("adds no overlay chrome for ordinary pages", () => {
    const { project, page } = projectWith([createFrame({ id: "node_card" })]);
    const css = buildPageCss(project, page, PUBLISH);
    expect(css).not.toContain(".wfm-overlay {");
    expect(css).not.toContain("wfm-overlay-enter-");
  });
});
