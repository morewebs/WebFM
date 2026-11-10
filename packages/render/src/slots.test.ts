import type { Project, SceneNode } from "@webfm/model";
import {
  createComponentDefinition,
  createComponentInstance,
  createFrame,
  createProject,
  createText,
} from "@webfm/model";
import { describe, expect, it } from "vitest";
import { buildPageCss, nodeClassName } from "./index";
import { renderPageToHtml } from "./html";
import type { RenderOptions } from "./types";

const PUBLISH: RenderOptions = { breakpointId: "bp_desktop", mode: "publish" };
const EDITOR: RenderOptions = { breakpointId: "bp_desktop", mode: "editor" };

function fixture() {
  const project = createProject({ name: "Slots", now: "2026-01-01T00:00:00.000Z" });
  const page = project.pages[0]!;
  const slot = createFrame({
    id: "node_slot",
    name: "Slot",
    children: [createText({ id: "node_default", content: "Master default" })],
  });
  slot.slotName = "Content";
  const component = createComponentDefinition({
    id: "component_card",
    name: "Card",
    root: createFrame({
      id: "node_master_root",
      name: "Card",
      props: {
        size: { width: { mode: "fixed", value: 240 }, height: { mode: "fixed", value: 120 } },
      },
      children: [slot],
    }),
  });
  project.components = [component];
  const instance = createComponentInstance({
    id: "node_instance",
    componentId: "component_card",
  });
  page.root = createFrame({
    id: "node_root",
    name: "Desktop",
    props: {
      size: { width: { mode: "fixed", value: 1200 }, height: { mode: "fixed", value: 1000 } },
      style: { fill: null },
    },
    children: [instance] as SceneNode[],
  });
  return { project, page, instance, component };
}

describe("slot rendering", () => {
  it("shows the master default children when the instance has no content", () => {
    const { project, page } = fixture();
    const html = renderPageToHtml(project, page, PUBLISH);
    expect(html).toContain("Master default");
    expect(html).toContain("node_default");
  });

  it("replaces the master defaults with instance content", () => {
    const { project, page, instance } = fixture();
    instance.slotContents = {
      Content: [createText({ id: "node_own", content: "Instance content" })],
    };
    const html = renderPageToHtml(project, page, PUBLISH);
    expect(html).toContain("Instance content");
    expect(html).not.toContain("Master default");
    expect(html).toContain("node_own");
  });

  it("treats an explicitly empty slot as empty rather than defaults", () => {
    const { project, page, instance } = fixture();
    instance.slotContents = { Content: [] };
    const html = renderPageToHtml(project, page, PUBLISH);
    expect(html).not.toContain("Master default");
  });

  it("emits CSS for instance content instead of the master defaults", () => {
    const { project, page, instance } = fixture();
    instance.slotContents = { Content: [] };
    const css = buildPageCss(project, page, PUBLISH);
    expect(css).not.toContain(`.${nodeClassName("node_instance--node_default")}`);
    instance.slotContents = {
      Content: [createText({ id: "node_own", content: "Instance content" })],
    };
    const next = buildPageCss(project, page, PUBLISH);
    expect(next).toContain(`.${nodeClassName("node_instance--node_own")}`);
    expect(next).not.toContain(`.${nodeClassName("node_instance--node_default")}`);
  });

  it("renders slot content in editor mode for selection", () => {
    const { project, page, instance } = fixture();
    instance.slotContents = {
      Content: [createText({ id: "node_own", content: "Instance content" })],
    };
    const html = renderPageToHtml(project, page, EDITOR);
    expect(html).toContain("Instance content");
    expect(html).toContain('data-node-id="node_own"');
  });
});
