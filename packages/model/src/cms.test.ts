import { describe, expect, it } from "vitest";
import {
  addCollection,
  addCollectionField,
  addCollectionItem,
  addCollectionPage,
  createProject,
  createText,
  findCmsBindingNodes,
  normalizeProject,
  removeCollection,
  removeCollectionField,
  setCollectionItemValue,
  setNodeCmsBinding,
  updateCollectionField,
  updatePage,
} from "./index";

function project() {
  return createProject({ name: "CMS", now: "2026-01-01T00:00:00.000Z" });
}

describe("cms model", () => {
  it("starts empty and normalizes legacy documents", () => {
    const created = project();
    expect(created.collections).toEqual([]);
    const legacy = { ...created } as Record<string, unknown>;
    delete legacy.collections;
    expect(normalizeProject(legacy as never).collections).toEqual([]);
  });

  it("creates a collection with Title and Slug fields", () => {
    const draft = project();
    const id = addCollection(draft, { name: "Articles" });
    const collection = draft.collections[0]!;
    expect(collection.id).toBe(id);
    expect(collection.fields.map((field) => field.name)).toEqual(["Title", "Slug"]);
    expect(collection.slugFieldId).toBe(collection.fields[1]!.id);
    expect(() => addCollection(draft, { name: "articles" })).toThrow(/already exists/);
  });

  it("adds fields and item values, validating types", () => {
    const draft = project();
    const collectionId = addCollection(draft, { name: "Posts" });
    const summaryId = addCollectionField(draft, {
      collectionId,
      name: "Summary",
      type: "text",
    });
    const publishedId = addCollectionField(draft, {
      collectionId,
      name: "Published",
      type: "boolean",
    });
    const itemId = addCollectionItem(draft, { collectionId });
    const collection = draft.collections[0]!;
    expect(collection.items[0]!.id).toBe(itemId);
    expect(collection.items[0]!.values[summaryId]).toBeNull();

    setCollectionItemValue(draft, {
      collectionId,
      itemId,
      fieldId: summaryId,
      value: "Hello",
    });
    expect(collection.items[0]!.values[summaryId]).toBe("Hello");
    expect(() =>
      setCollectionItemValue(draft, {
        collectionId,
        itemId,
        fieldId: publishedId,
        value: "yes",
      }),
    ).toThrow(/expects a boolean/);
  });

  it("creates a dynamic page and binds text and image layers", () => {
    const draft = project();
    const collectionId = addCollection(draft, { name: "Articles" });
    const slugFieldId = draft.collections[0]!.slugFieldId!;
    const pageId = addCollectionPage(draft, { collectionId });
    const page = draft.pages.find((candidate) => candidate.id === pageId)!;
    expect(page.collectionId).toBe(collectionId);
    expect(page.path).toBe("/articles/:slug");

    const text = createText({ id: "node_title", content: "Hello" });
    page.root.children.push(text);
    setNodeCmsBinding(draft, { pageId, nodeId: text.id }, { collectionId, fieldId: slugFieldId });
    expect(findCmsBindingNodes(draft, collectionId)).toHaveLength(1);

    updateCollectionField(draft, { collectionId, fieldId: slugFieldId, name: "Path" });
    removeCollectionField(draft, { collectionId, fieldId: slugFieldId });
    expect(findCmsBindingNodes(draft, collectionId)).toHaveLength(0);
    expect(draft.collections[0]!.slugFieldId).toBeNull();
  });

  it("guards collection deletion until pages and bindings are gone", () => {
    const draft = project();
    const collectionId = addCollection(draft, { name: "Articles" });
    const pageId = addCollectionPage(draft, { collectionId });
    expect(() => removeCollection(draft, collectionId)).toThrow(/uses it/);

    updatePage(draft, { pageId, collectionId: null });
    removeCollection(draft, collectionId);
    expect(draft.collections).toEqual([]);
  });
});
