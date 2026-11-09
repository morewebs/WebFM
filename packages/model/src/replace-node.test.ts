import { describe, expect, it } from "vitest";
import { createFrame, createProject, replaceNode } from "./index";

describe("replaceNode", () => {
  it("replaces a node in place and keeps the parent", () => {
    const project = createProject();
    const page = project.pages[0]!;
    page.root.children.push(createFrame({ id: "node_old", name: "Old" }));
    const replacement = createFrame({ id: "node_new", name: "New" });
    const index = page.root.children.length;

    replaceNode(project, { pageId: page.id, nodeId: "node_old" }, replacement);

    expect(page.root.children).toHaveLength(index);
    expect(page.root.children[0]!.id).toBe("node_new");
    expect(page.root.children[0]!.name).toBe("New");
  });

  it("refuses to replace the page root or a missing node", () => {
    const project = createProject();
    const page = project.pages[0]!;
    expect(() =>
      replaceNode(project, { pageId: page.id, nodeId: page.root.id }, createFrame({})),
    ).toThrow(/Cannot replace/);
    expect(() =>
      replaceNode(project, { pageId: page.id, nodeId: "node_missing" }, createFrame({})),
    ).toThrow(/not found/);
  });
});
