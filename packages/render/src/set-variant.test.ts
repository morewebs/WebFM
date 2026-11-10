import type { ComponentDefinition, Page, Project, SceneNode } from "@webfm/model";
import {
  createComponentDefinition,
  createComponentInstance,
  createFrame,
  createText,
  createProject,
} from "@webfm/model";
import { describe, expect, it } from "vitest";
import { renderPageToHtml } from "./html";
import { buildPageCss, nodeClassName } from "./index";
import type { RenderOptions } from "./types";

const PUBLISH: RenderOptions = { breakpointId: "bp_desktop", mode: "publish" };

function cardComponent(): ComponentDefinition {
  const component = createComponentDefinition({
    id: "component_card",
    name: "Card",
    root: createFrame({
      id: "node_default_root",
      name: "Default",
      props: {
        size: { width: { mode: "fixed", value: 200 }, height: { mode: "fixed", value: 100 } },
        style: { fill: { type: "solid", color: "#123456", opacity: 1 } },
      },
      children: [createText({ id: "node_default_label", content: "Default" })],
    }),
  });
  component.variants.push({
    id: "variant_alt",
    name: "Alt",
    root: createFrame({
      id: "node_alt_root",
      name: "Alt",
      props: {
        size: { width: { mode: "fixed", value: 200 }, height: { mode: "fixed", value: 100 } },
        style: { fill: { type: "solid", color: "#abcdef", opacity: 1 } },
      },
      children: [createText({ id: "node_alt_label", content: "Alternate" })],
    }),
  });
  return component;
}

function variantFixture(): { project: Project; page: Page; defaultVariantId: string } {
  const project = createProject({ name: "Variants", now: "2026-01-01T00:00:00.000Z" });
  const page = project.pages[0]!;
  const component = cardComponent();
  project.components = [component];
  const instance = createComponentInstance({
    id: "node_instance",
    componentId: "component_card",
  });
  const source = createFrame({ id: "node_source", name: "Switch" });
  source.interactions = [
    {
      id: "i_switch",
      trigger: "tap",
      effect: "set-variant",
      direction: "down",
      duration: 400,
      delay: 0,
      easing: "ease",
      targetNodeId: "node_instance",
      targetVariantId: "variant_alt",
    },
  ];
  page.root = createFrame({
    id: "node_root",
    name: "Desktop",
    props: {
      size: { width: { mode: "fixed", value: 1200 }, height: { mode: "fixed", value: 1000 } },
      style: { fill: null },
    },
    children: [source, instance] as SceneNode[],
  });
  return { project, page, defaultVariantId: component.defaultVariantId };
}

describe("Set variant markup", () => {
  it("renders every reachable variant and marks the initial one", () => {
    const { project, page, defaultVariantId } = variantFixture();
    const html = renderPageToHtml(project, page, PUBLISH);

    expect(html).toContain('data-wfm-variant-target="node_instance"');
    expect(html).toContain('data-wfm-variant="variant_alt"');
    expect(html).toContain(`data-wfm-variant="${defaultVariantId}"`);
    expect(html).toContain("Default");
    expect(html).toContain("Alternate");
    expect(html).toContain('data-wfm-variant-active="true"');
    expect(html).toContain("data-wfm-set-variant=");
    expect(html).toContain("variant_alt");
  });

  it("keeps the editor on one variant", () => {
    const { project, page } = variantFixture();
    const html = renderPageToHtml(project, page, {
      breakpointId: "bp_desktop",
      mode: "editor",
    });
    expect(html).not.toContain("data-wfm-variant-target");
    expect(html).not.toContain("Alternate");
  });
});

describe("Set variant CSS", () => {
  it("emits the variant toggle rules and one wrapper per variant", () => {
    const { project, page } = variantFixture();
    const css = buildPageCss(project, page, PUBLISH);

    expect(css).toContain(".wfm-variant {");
    expect(css).toContain('.wfm-variant[data-wfm-variant-active="true"]');
    expect(css).toContain(`.${nodeClassName("node_instance--variant_alt")}`);
    expect(css).toContain('--wfm-variant-duration');
  });

  it("does not emit variant rules for pages without Set variant effects", () => {
    const { project, page } = variantFixture();
    page.root.children = page.root.children.filter((child) => child.id !== "node_source");
    const css = buildPageCss(project, page, PUBLISH);
    expect(css).not.toContain(".wfm-variant {");
  });
});
