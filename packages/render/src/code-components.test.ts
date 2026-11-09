import type { Page, Project } from "@webfm/model";
import {
  createCodeComponent,
  createCodeComponentNode,
  createFrame,
  createProject,
} from "@webfm/model";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { buildPageCss, nodeClassName } from "./index";
import { renderPageToHtml } from "./html";
import type { RenderOptions } from "./types";

const EDITOR: RenderOptions = { breakpointId: "bp_desktop", mode: "editor" };
const PUBLISH: RenderOptions = { breakpointId: "bp_desktop", mode: "publish" };

interface CodeProject {
  project: Project;
  page: Page;
  nodeId: string;
  className: string;
}

function projectWithCodeComponent(): CodeProject {
  const project = createProject({ name: "Code component test", now: "2026-01-01T00:00:00.000Z" });
  const page = project.pages[0]!;

  const definition = createCodeComponent({
    id: "code_hero",
    name: "Hero",
    defaultProps: { title: "Default title", count: 1 },
  });
  project.codeComponents = [definition];

  const node = createCodeComponentNode({
    id: "node_code",
    name: "Hero",
    codeComponentId: definition.id,
    propertyValues: { title: "Override title" },
  });

  page.root = createFrame({
    id: "node_root",
    name: "Desktop",
    props: {
      size: { width: { mode: "fill" }, height: { mode: "hug" } },
      style: { fill: null },
    },
    children: [node],
  });

  return { project, page, nodeId: node.id, className: nodeClassName(node.id) };
}

describe("code component rendering", () => {
  it("renders the wrapper and callback content in editor mode", () => {
    const { project, page, nodeId } = projectWithCodeComponent();
    const html = renderPageToHtml(project, page, {
      ...EDITOR,
      renderCodeComponent: () =>
        createElement("span", { "data-live": "yes" }, "Live code component"),
    });

    expect(html).toContain(`data-node-id="${nodeId}"`);
    expect(html).toContain(`data-node-type="codeComponent"`);
    expect(html).toContain('data-live="yes"');
    expect(html).toContain("Live code component");
    expect(html).not.toContain("data-wfm-code=");
  });

  it("emits publish data attributes with merged default and node props", () => {
    const { project, page } = projectWithCodeComponent();
    const html = renderPageToHtml(project, page, PUBLISH);

    expect(html).toContain('data-wfm-code="code_hero"');

    const match = html.match(/data-wfm-code-props="([^"]*)"/);
    expect(match).not.toBeNull();
    const decoded = match![1]!.replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    expect(JSON.parse(decoded)).toEqual({ title: "Override title", count: 1 });
  });

  it("collects the wrapper rule into the published stylesheet", () => {
    const { project, page, className } = projectWithCodeComponent();
    const css = buildPageCss(project, page, PUBLISH);

    expect(css).toContain(`.${className} {`);
  });
});
