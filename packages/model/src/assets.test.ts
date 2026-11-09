import { describe, expect, it } from "vitest";
import {
  addAssetFolder,
  createProject,
  normalizeProject,
  removeAssetFolder,
  renameAssetFolder,
  setAssetFolder,
} from "./index";
import type { Asset, Project } from "./types";

function asset(id: string): Asset {
  return {
    id,
    name: `${id}.png`,
    mimeType: "image/png",
    size: 1,
    url: `/api/projects/p/assets/${id}`,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("asset folders", () => {
  it("adds unique folders and assigns assets", () => {
    const project = createProject();
    project.assets.push(asset("asset_a"));
    const first = addAssetFolder(project, { name: "Images", id: "folder_1" });
    expect(first).toBe("folder_1");
    expect(project.assetFolders).toEqual([{ id: "folder_1", name: "Images" }]);

    addAssetFolder(project, { name: "Images" });
    expect(project.assetFolders[1]!.name).toBe("Images 2");

    setAssetFolder(project, "asset_a", first);
    expect(project.assets[0]!.folderId).toBe("folder_1");
    expect(() => setAssetFolder(project, "asset_a", "missing")).toThrow(/not found/);
  });

  it("renames, removes and unfiles assets", () => {
    const project = createProject();
    project.assets.push(asset("asset_a"));
    const folder = addAssetFolder(project, { name: "Images" });
    setAssetFolder(project, "asset_a", folder);

    renameAssetFolder(project, folder, "Pictures");
    expect(project.assetFolders[0]!.name).toBe("Pictures");

    removeAssetFolder(project, folder);
    expect(project.assetFolders).toEqual([]);
    expect(project.assets[0]!.folderId).toBeNull();
  });

  it("normalizes legacy projects without folders", () => {
    const project = createProject();
    const legacy = { ...project, assetFolders: undefined } as unknown as Project;
    expect(normalizeProject(legacy).assetFolders).toEqual([]);
  });

  it("rejects duplicate folder ids and missing folders or assets", () => {
    const project = createProject();
    addAssetFolder(project, { id: "folder_1", name: "Images" });
    expect(() => addAssetFolder(project, { id: "folder_1", name: "Other" })).toThrow(
      /already used/,
    );
    expect(() => renameAssetFolder(project, "missing", "Name")).toThrow(/not found/);
    expect(() => removeAssetFolder(project, "missing")).toThrow(/not found/);
    expect(() => setAssetFolder(project, "missing", null)).toThrow(/not found/);
  });
});
