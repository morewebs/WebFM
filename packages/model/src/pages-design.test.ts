import { describe, expect, it } from "vitest";
import { addPage, createProject, duplicatePage, removePage } from "./index";

describe("design pages", () => {
  it("adds design pages outside the site page list semantics", () => {
    const project = createProject();
    const first = addPage(project, { kind: "design" });
    const second = addPage(project, { kind: "design" });
    const firstPage = project.pages.find((page) => page.id === first)!;
    const secondPage = project.pages.find((page) => page.id === second)!;

    expect(firstPage.kind).toBe("design");
    expect(firstPage.name).toBe("Design");
    expect(firstPage.path).toBe("/design");
    expect(secondPage.name).toBe("Design 2");
    expect(secondPage.path).toBe("/design-2");
  });

  it("copies the design kind when duplicating", () => {
    const project = createProject();
    const design = addPage(project, { kind: "design" });
    const copyId = duplicatePage(project, design);
    const copy = project.pages.find((page) => page.id === copyId)!;

    expect(copy.kind).toBe("design");
    expect(copy.name).toBe("Design copy");
    expect(copy.path).toBe("/design-copy");
  });

  it("keeps the last site page but can delete design pages", () => {
    const project = createProject();
    const design = addPage(project, { kind: "design" });
    const site = project.pages.find((page) => page.kind !== "design")!;

    expect(() => removePage(project, site.id)).toThrow(/last page/);
    removePage(project, design);
    expect(project.pages).toHaveLength(1);
    expect(project.pages[0]!.kind).toBeUndefined();
  });
});
