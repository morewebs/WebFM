import type {
  Asset,
  Collection,
  CollectionField,
  CmsBinding,
  ImageNode,
  Page,
  Project,
  SceneNode,
  TextNode,
} from "@webfm/model";
import { createFrame, createImage, createProject, createText } from "@webfm/model";
import { describe, expect, it } from "vitest";
import { resolveCmsImage, resolveCmsItem, resolveCmsText } from "./cms";
import { renderPageToHtml } from "./html";
import type { RenderOptions } from "./types";

const NOW = "2026-01-01T00:00:00.000Z";
const EDITOR: RenderOptions = { breakpointId: "bp_desktop", mode: "editor" };
const PUBLISH: RenderOptions = { breakpointId: "bp_desktop", mode: "publish" };

const COLLECTION_ID = "collection_articles";
const TITLE_FIELD = "field_title";
const SLUG_FIELD = "field_slug";
const IMAGE_FIELD = "field_image";

const COVER: Asset = {
  id: "asset_cover",
  name: "cover.png",
  mimeType: "image/png",
  size: 1024,
  url: "/media/cover.png",
  createdAt: NOW,
};

function articles(): Collection {
  const fields: CollectionField[] = [
    { id: TITLE_FIELD, name: "Title", type: "text" },
    { id: SLUG_FIELD, name: "Slug", type: "text" },
    { id: IMAGE_FIELD, name: "Cover", type: "image" },
  ];
  return {
    id: COLLECTION_ID,
    name: "Articles",
    slugFieldId: SLUG_FIELD,
    fields,
    items: [
      {
        id: "item_first",
        values: {
          [TITLE_FIELD]: "First article",
          [SLUG_FIELD]: "first",
          [IMAGE_FIELD]: "asset_cover",
        },
        status: "live",
      },
      {
        id: "item_second",
        values: {
          [TITLE_FIELD]: "Second article",
          [SLUG_FIELD]: "second",
          [IMAGE_FIELD]: "asset_cover",
        },
        status: "live",
      },
    ],
  };
}

function projectWith(
  children: SceneNode[] = [],
  collectionId: string | null = COLLECTION_ID,
): { project: Project; page: Page } {
  const project = createProject({ name: "CMS test", now: NOW });
  const page = project.pages[0]!;
  page.collectionId = collectionId;
  page.root = createFrame({
    id: "node_root",
    name: "Desktop",
    props: {
      size: { width: { mode: "fill" }, height: { mode: "hug" } },
      style: { fill: null },
    },
    children,
  });
  project.collections = [articles()];
  project.assets = [COVER];
  return { project, page };
}

function bind<T extends TextNode | ImageNode>(node: T, fieldId: string): T {
  const binding: CmsBinding = { collectionId: COLLECTION_ID, fieldId };
  node.cmsBinding = binding;
  return node;
}

function titledText(content = "Authored title"): TextNode {
  return createText({ id: "node_title", name: "Title", content });
}

describe("resolveCmsItem", () => {
  it("picks the requested item and falls back to the first", () => {
    const { project, page } = projectWith();

    expect(resolveCmsItem(project, page, "item_second")?.id).toBe("item_second");
    expect(resolveCmsItem(project, page)?.id).toBe("item_first");
  });

  it("returns null for a page without a collection", () => {
    const { project, page } = projectWith([], null);

    expect(resolveCmsItem(project, page)).toBeNull();
  });
});

describe("CMS text bindings", () => {
  it("resolves the item value in editor and publish modes", () => {
    const { project, page } = projectWith([bind(titledText(), TITLE_FIELD)]);

    for (const options of [EDITOR, PUBLISH]) {
      const html = renderPageToHtml(project, page, options);
      expect(html).toContain("First article");
      expect(html).not.toContain("Authored title");
    }

    const second = renderPageToHtml(project, page, { ...PUBLISH, cmsItemId: "item_second" });
    expect(second).toContain("Second article");
    expect(second).not.toContain("First article");
  });

  it("casts non-text values to strings", () => {
    const { project, page } = projectWith();
    const collection = project.collections[0]!;
    collection.items[1]!.values[TITLE_FIELD] = 42;
    const node = bind(titledText(), TITLE_FIELD);

    expect(resolveCmsText(project, page, node, "item_second")).toBe("42");
  });

  it("renders an empty string for a null value", () => {
    const { project, page } = projectWith();
    const collection = project.collections[0]!;
    collection.items[0]!.values[TITLE_FIELD] = null;
    const node = bind(titledText(), TITLE_FIELD);

    expect(resolveCmsText(project, page, node)).toBe("");
    expect(renderPageToHtml(project, page, PUBLISH)).not.toContain("Authored title");
  });

  it("falls back to the authored text when there is no binding", () => {
    const node = titledText();
    const { project, page } = projectWith([node]);

    expect(resolveCmsText(project, page, node)).toBeNull();
    expect(renderPageToHtml(project, page, PUBLISH)).toContain("Authored title");
  });

  it("ignores a binding to a collection the page does not belong to", () => {
    const node = bind(titledText(), TITLE_FIELD);
    const { project, page } = projectWith([node], null);

    expect(resolveCmsText(project, page, node)).toBeNull();
    expect(renderPageToHtml(project, page, PUBLISH)).toContain("Authored title");
  });

  it("never resolves an image field as text", () => {
    const node = bind(titledText(), IMAGE_FIELD);
    const { project, page } = projectWith([node]);

    expect(resolveCmsText(project, page, node)).toBeNull();
  });

  it("keeps the editor hidden-copy behavior for a bound layer being edited", () => {
    const { project, page } = projectWith([bind(titledText(), TITLE_FIELD)]);

    const html = renderPageToHtml(project, page, { ...EDITOR, editingNodeId: "node_title" });
    expect(html).toContain("visibility:hidden");
    expect(html).toContain("First article");
  });
});

describe("CMS image bindings", () => {
  function coverImage(): ImageNode {
    const node = createImage({
      id: "node_cover",
      name: "Cover",
      props: {
        image: {
          assetId: "asset_authored",
          src: "",
          alt: "Authored cover",
        },
      },
    });
    return bind(node, IMAGE_FIELD);
  }

  it("resolves the bound asset id", () => {
    const node = coverImage();
    const { project, page } = projectWith([node]);

    expect(resolveCmsImage(project, page, node)).toEqual({ assetId: "asset_cover" });
  });

  it("renders the bound asset while keeping the authored alt", () => {
    const { project, page } = projectWith([coverImage()]);

    const html = renderPageToHtml(project, page, PUBLISH);
    expect(html).toContain('src="/media/cover.png"');
    expect(html).toContain('alt="Authored cover"');
    expect(html).not.toContain("asset_authored");
  });

  it("falls back to the authored image without a binding", () => {
    const node = createImage({
      id: "node_cover",
      props: { image: { assetId: "asset_authored", src: "", alt: "Authored cover" } },
    });
    const { project, page } = projectWith([node]);

    expect(resolveCmsImage(project, page, node)).toBeNull();
  });

  it("ignores a text field on an image layer", () => {
    const node = bind(coverImage(), TITLE_FIELD);
    const { project, page } = projectWith([node]);

    expect(resolveCmsImage(project, page, node)).toBeNull();
  });

  it("returns null for an empty or missing asset value", () => {
    const { project, page } = projectWith();
    const collection = project.collections[0]!;
    const node = coverImage();

    collection.items[0]!.values[IMAGE_FIELD] = null;
    expect(resolveCmsImage(project, page, node)).toBeNull();

    collection.items[0]!.values[IMAGE_FIELD] = "";
    expect(resolveCmsImage(project, page, node)).toBeNull();
  });
});

describe("cms reference fields", () => {
  it("resolves a reference field to the referenced item title", () => {
    const { project, page } = projectWith();
    const categories: Collection = {
      id: "collection_categories",
      name: "Categories",
      fields: [{ id: "field_category_title", name: "Title", type: "text" }],
      items: [
        {
          id: "item_news",
          values: { field_category_title: "News" },
          status: "live",
        },
      ],
    };
    const articlesCollection = project.collections[0]!;
    articlesCollection.fields.push({
      id: "field_category",
      name: "Category",
      type: "reference",
      collectionId: "collection_categories",
    });
    articlesCollection.items[0]!.values.field_category = "item_news";
    project.collections.push(categories);

    const text = createText({ id: "node_reference", content: "Fallback" });
    text.cmsBinding = { collectionId: COLLECTION_ID, fieldId: "field_category" };
    page.root.children.push(text);

    expect(resolveCmsText(project, page, text)).toBe("News");
    expect(renderPageToHtml(project, page, EDITOR)).toContain("News");
  });

  it("returns an empty string when the reference is missing", () => {
    const { project, page } = projectWith();
    const articlesCollection = project.collections[0]!;
    articlesCollection.fields.push({
      id: "field_category",
      name: "Category",
      type: "reference",
      collectionId: "collection_missing",
    });
    articlesCollection.items[0]!.values.field_category = "item_missing";

    const text = createText({ id: "node_reference", content: "Fallback" });
    text.cmsBinding = { collectionId: COLLECTION_ID, fieldId: "field_category" };
    page.root.children.push(text);

    expect(resolveCmsText(project, page, text)).toBe("");
  });
});

describe("cms multi-reference fields", () => {
  it("renders referenced titles joined in order", () => {
    const { project, page } = projectWith();
    const categories: Collection = {
      id: "collection_categories",
      name: "Categories",
      fields: [{ id: "field_category_title", name: "Title", type: "text" }],
      items: [
        { id: "item_news", values: { field_category_title: "News" }, status: "live" },
        { id: "item_events", values: { field_category_title: "Events" }, status: "live" },
      ],
    };
    const articlesCollection = project.collections[0]!;
    articlesCollection.fields.push({
      id: "field_categories",
      name: "Categories",
      type: "reference",
      collectionId: "collection_categories",
      multiple: true,
    });
    articlesCollection.items[0]!.values.field_categories = "item_news,item_events";
    project.collections.push(categories);

    const text = createText({ id: "node_reference", content: "Fallback" });
    text.cmsBinding = { collectionId: COLLECTION_ID, fieldId: "field_categories" };
    page.root.children.push(text);

    expect(resolveCmsText(project, page, text)).toBe("News, Events");
    expect(renderPageToHtml(project, page, EDITOR)).toContain("News, Events");
  });
});
