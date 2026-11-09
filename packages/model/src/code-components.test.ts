import { describe, expect, it } from "vitest";
import {
  addCodeComponent,
  createCodeComponent,
  createCodeComponentNode,
  createProject,
  findCodeComponentNodes,
  insertCodeComponentNode,
  normalizeProject,
  removeCodeComponent,
  removeCodeComponentPropertyValue,
  removeNode,
  setCodeComponentPropertyValue,
  updateCodeComponent,
} from "./index";

function project() {
  return createProject({ name: "Code", now: "2026-01-01T00:00:00.000Z" });
}

describe("code components", () => {
  it("starts empty on a new project and normalizes old documents", () => {
    const created = project();
    expect(created.codeComponents).toEqual([]);

    const old = { ...created } as Record<string, unknown>;
    delete old.codeComponents;
    const normalized = normalizeProject(old as never);
    expect(normalized.codeComponents).toEqual([]);
  });

  it("creates, renames and updates a code component", () => {
    const draft = project();
    const id = addCodeComponent(draft, { name: "Hero" });
    const definition = draft.codeComponents[0]!;
    expect(definition.id).toBe(id);
    expect(definition.name).toBe("Hero");
    expect(definition.source).toContain("addPropertyControls");

    updateCodeComponent(draft, id, {
      name: "Hero Card",
      source: "export default function Component() { return <div />; }",
      controls: [{ name: "title", type: "string", defaultValue: "Hello" }],
      defaultProps: { title: "Hello" },
    });
    expect(definition.name).toBe("Hero Card");
    expect(definition.controls?.[0]?.name).toBe("title");
    expect(definition.defaultProps).toEqual({ title: "Hello" });
  });

  it("rejects duplicate names and invalid ids", () => {
    const draft = project();
    addCodeComponent(draft, { name: "One" });
    expect(() => addCodeComponent(draft, { name: "One" })).toThrow(/already exists/);
    expect(() => addCodeComponent(draft, { name: "  " })).toThrow(/cannot be empty/);
    expect(() => updateCodeComponent(draft, "code_missing", { name: "Two" })).toThrow(
      /was not found/,
    );
  });

  it("inserts a layer and stores property values", () => {
    const draft = project();
    const codeId = addCodeComponent(draft, { name: "Card" });
    const page = draft.pages[0]!;
    const nodeId = insertCodeComponentNode(draft, {
      pageId: page.id,
      parentId: page.root.id,
      codeComponentId: codeId,
      position: { x: 10, y: 20 },
    });

    const nodes = findCodeComponentNodes(draft, codeId);
    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.id).toBe(nodeId);
    expect(nodes[0]?.responsive.base.position).toMatchObject({ x: 10, y: 20 });

    setCodeComponentPropertyValue(draft, { pageId: page.id, nodeId }, "title", "Hello");
    expect(nodes[0]?.propertyValues).toEqual({ title: "Hello" });
    removeCodeComponentPropertyValue(draft, { pageId: page.id, nodeId }, "title");
    expect(nodes[0]?.propertyValues).toEqual({});

    removeNode(draft, { pageId: page.id, nodeId });
    expect(findCodeComponentNodes(draft, codeId)).toHaveLength(0);
    removeCodeComponent(draft, codeId);
    expect(draft.codeComponents).toEqual([]);
  });

  it("protects a code component that still has layers", () => {
    const draft = project();
    const codeId = addCodeComponent(draft, { name: "Card" });
    const page = draft.pages[0]!;
    insertCodeComponentNode(draft, {
      pageId: page.id,
      parentId: page.root.id,
      codeComponentId: codeId,
    });
    expect(() => removeCodeComponent(draft, codeId)).toThrow(/layer\(s\) still reference/);
  });

  it("creates a standalone definition and node factory for tests and imports", () => {
    const definition = createCodeComponent({ name: "Standalone" });
    expect(definition.id).toMatch(/^code_/);
    const node = createCodeComponentNode({ codeComponentId: definition.id });
    expect(node.type).toBe("codeComponent");
    expect(node.responsive.base.size.width).toEqual({ mode: "fixed", value: 320 });
  });
});
