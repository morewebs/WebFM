import { createFrame, createPage, createProject, createText } from "@webfm/model";
import { describe, expect, it } from "vitest";
import { staticAdapter } from "./index";

describe("static adapter design pages", () => {
  it("does not publish design pages", async () => {
    const project = createProject({ name: "Acme" });
    const design = createPage({
      id: "page_design",
      name: "Design Only",
      path: "/design",
      kind: "design",
      root: createFrame({
        id: "node_root_design",
        children: [createText({ id: "node_design", content: "Design Only" })],
      }),
    });
    project.pages = [project.pages[0]!, design];

    const result = await staticAdapter.publish({
      project,
      config: {},
      assets: {
        async resolve() {
          return null;
        },
      },
    });

    expect(result.files["index.html"]).toContain("Home");
    expect(result.files["design/index.html"]).toBeUndefined();
    expect(Object.keys(result.files).some((path) => path.startsWith("design/"))).toBe(false);
    expect(result.files["styles.css"]).not.toContain("wfm-node_design");
  });
});
