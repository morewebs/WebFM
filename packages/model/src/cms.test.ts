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
  removeCollectionItem,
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

  it("binds an existing page to a collection through updatePage", () => {
    const draft = project();
    const collectionId = addCollection(draft, { name: "Articles" });
    const pageId = draft.pages[0]!.id;

    updatePage(draft, { pageId, path: "/articles/:slug", collectionId });
    expect(draft.pages[0]!.collectionId).toBe(collectionId);
    expect(draft.pages[0]!.path).toBe("/articles/:slug");

    updatePage(draft, { pageId, collectionId: null });
    expect(draft.pages[0]!.collectionId).toBeNull();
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

describe("cms references", () => {
  it("creates reference fields, validates values and cleans them", () => {
    const draft = project();
    const articles = addCollection(draft, { name: "Articles" });
    const categories = addCollection(draft, { name: "Categories" });
    const categoryItem = addCollectionItem(draft, { collectionId: categories });
    const referenceId = addCollectionField(draft, {
      collectionId: articles,
      name: "Category",
      type: "reference",
      referenceCollectionId: categories,
    });
    const field = draft.collections
      .find((collection) => collection.id === articles)!
      .fields.find((candidate) => candidate.id === referenceId)!;
    expect(field.collectionId).toBe(categories);

    const articleItem = addCollectionItem(draft, { collectionId: articles });
    setCollectionItemValue(draft, {
      collectionId: articles,
      itemId: articleItem,
      fieldId: referenceId,
      value: categoryItem,
    });
    expect(
      draft.collections
        .find((collection) => collection.id === articles)!
        .items.find((item) => item.id === articleItem)!
        .values[referenceId],
    ).toBe(categoryItem);

    expect(() =>
      setCollectionItemValue(draft, {
        collectionId: articles,
        itemId: articleItem,
        fieldId: referenceId,
        value: "missing-item",
      }),
    ).toThrow(/not an item/);
    expect(() => removeCollection(draft, categories)).toThrow(/references it/);

    removeCollectionItem(draft, { collectionId: categories, itemId: categoryItem });
    expect(
      draft.collections
        .find((collection) => collection.id === articles)!
        .items.find((item) => item.id === articleItem)!
        .values[referenceId],
    ).toBeNull();

    removeCollectionField(draft, { collectionId: articles, fieldId: referenceId });
    removeCollection(draft, categories);
    expect(draft.collections.map((collection) => collection.name)).toEqual(["Articles"]);
  });
});

describe("cms multi-references", () => {
  it("stores and cleans several referenced items", () => {
    const draft = project();
    const articles = addCollection(draft, { name: "Articles" });
    const categories = addCollection(draft, { name: "Categories" });
    const news = addCollectionItem(draft, { collectionId: categories });
    const events = addCollectionItem(draft, { collectionId: categories });
    const fieldId = addCollectionField(draft, {
      collectionId: articles,
      name: "Categories",
      type: "reference",
      referenceCollectionId: categories,
      multiple: true,
    });
    const field = draft.collections
      .find((collection) => collection.id === articles)!
      .fields.find((candidate) => candidate.id === fieldId)!;
    expect(field.multiple).toBe(true);

    const article = addCollectionItem(draft, { collectionId: articles });
    setCollectionItemValue(draft, {
      collectionId: articles,
      itemId: article,
      fieldId,
      value: `${news},${events}`,
    });
    expect(
      draft.collections
        .find((collection) => collection.id === articles)!
        .items.find((item) => item.id === article)!
        .values[fieldId],
    ).toBe(`${news},${events}`);

    removeCollectionItem(draft, { collectionId: categories, itemId: news });
    expect(
      draft.collections
        .find((collection) => collection.id === articles)!
        .items.find((item) => item.id === article)!
        .values[fieldId],
    ).toBe(events);

    expect(() =>
      setCollectionItemValue(draft, {
        collectionId: articles,
        itemId: article,
        fieldId,
        value: `${events},missing`,
      }),
    ).toThrow(/not an item/);
  });

  it("rejects several items in a single reference field", () => {
    const draft = project();
    const articles = addCollection(draft, { name: "Articles" });
    const categories = addCollection(draft, { name: "Categories" });
    const news = addCollectionItem(draft, { collectionId: categories });
    const events = addCollectionItem(draft, { collectionId: categories });
    const fieldId = addCollectionField(draft, {
      collectionId: articles,
      name: "Category",
      type: "reference",
      referenceCollectionId: categories,
    });
    const article = addCollectionItem(draft, { collectionId: articles });
    expect(() =>
      setCollectionItemValue(draft, {
        collectionId: articles,
        itemId: article,
        fieldId,
        value: `${news},${events}`,
      }),
    ).toThrow(/expects one referenced item/);
  });
});
