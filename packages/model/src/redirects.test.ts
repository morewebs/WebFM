import { produce } from "immer";
import { describe, expect, it } from "vitest";
import { createProject, defaultSiteSettings } from "./defaults";
import { updateSiteSettings } from "./operations";

describe("redirect settings", () => {
  it("defaults to an empty list and stores rules", () => {
    expect(defaultSiteSettings().redirects).toEqual([]);
    const project = createProject({ name: "Redirects", now: "2026-01-01T00:00:00.000Z" });
    const next = produce(project, (draft) => {
      updateSiteSettings(draft, {
        redirects: [{ id: "r1", from: "/old", to: "/new" }],
      });
    });
    expect(next.siteSettings.redirects).toEqual([
      { id: "r1", from: "/old", to: "/new" },
    ]);
  });

  it("rejects duplicate ids and duplicate sources but allows drafts", () => {
    const project = createProject({ name: "Redirects", now: "2026-01-01T00:00:00.000Z" });
    expect(() =>
      produce(project, (draft) => {
        updateSiteSettings(draft, {
          redirects: [
            { id: "r1", from: "/a", to: "/b" },
            { id: "r1", from: "/c", to: "/d" },
          ],
        });
      }),
    ).toThrow(/used twice/);

    expect(() =>
      produce(project, (draft) => {
        updateSiteSettings(draft, {
          redirects: [
            { id: "r1", from: "/a", to: "/b" },
            { id: "r2", from: "/a", to: "/c" },
          ],
        });
      }),
    ).toThrow(/source/);

    const drafted = produce(project, (draft) => {
      updateSiteSettings(draft, {
        redirects: [{ id: "r3", from: "", to: "" }],
      });
    });
    expect(drafted.siteSettings.redirects).toEqual([{ id: "r3", from: "", to: "" }]);
  });
});
