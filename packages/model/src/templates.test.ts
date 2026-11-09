import { describe, expect, it } from "vitest";
import {
  addPageFromTemplate,
  createFrame,
  createPageTemplate,
  createProject,
  normalizeProject,
  removePageTemplate,
  renamePageTemplate,
} from "./index";
import type { Project } from "./types";

describe("page templates", () => {
  it("captures a page with fresh node ids and a unique name", () => {
    const project = createProject();
    const page = project.pages[0]!;
    const child = createFrame({});
    child.id = "node_template_child";
    page.root.children.push(child);

    const id = createPageTemplate(project, page.id, { id: "template_1" });
    const template = project.templates[0]!;
    expect(id).toBe("template_1");
    expect(template.name).toBe("Home");
    expect(template.root.id).not.toBe(page.root.id);
    expect(template.root.children[0]!.id).not.toBe("node_template_child");
    expect(template.background).toEqual(page.background);

    createPageTemplate(project, page.id);
    expect(project.templates[1]!.name).toBe("Home 2");
    expect(() =>
      createPageTemplate(project, page.id, { id: "template_1" }),
    ).toThrow(/already used/);
  });

  it("adds pages from a template with unique names and paths", () => {
    const project = createProject();
    const id = createPageTemplate(project, project.pages[0]!.id, {
      name: "Landing Page",
    });
    const first = addPageFromTemplate(project, id);
    const second = addPageFromTemplate(project, id);

    expect(project.pages).toHaveLength(3);
    expect(project.pages[1]!.id).toBe(first);
    expect(project.pages[1]!.name).toBe("Landing Page");
    expect(project.pages[1]!.path).toBe("/landing-page");
    expect(project.pages[2]!.name).toBe("Landing Page 2");
    expect(project.pages[2]!.path).toBe("/landing-page-2");
    expect(project.pages[1]!.root.id).not.toBe(project.templates[0]!.root.id);
    expect(project.pages[1]!.background).toEqual(project.pages[0]!.background);
  });

  it("renames and removes templates and rejects missing ids", () => {
    const project = createProject();
    const id = createPageTemplate(project, project.pages[0]!.id);

    renamePageTemplate(project, id, "Marketing");
    expect(project.templates[0]!.name).toBe("Marketing");
    removePageTemplate(project, id);
    expect(project.templates).toEqual([]);

    expect(() => renamePageTemplate(project, "missing", "Name")).toThrow(/not found/);
    expect(() => removePageTemplate(project, "missing")).toThrow(/not found/);
    expect(() => addPageFromTemplate(project, "missing")).toThrow(/not found/);
  });

  it("normalizes legacy projects without templates", () => {
    const project = createProject();
    const legacy = { ...project, templates: undefined } as unknown as Project;
    expect(normalizeProject(legacy).templates).toEqual([]);
  });
});
