# CMS

Status: built and verified end to end (2026-11-09) in the editor, Preview and a
static publish artifact.

## Model

```ts
Project.collections: Collection[]

interface Collection {
  id: CollectionId;
  name: string;
  slugFieldId?: CollectionFieldId | null; // field used for :slug
  fields: CollectionField[];
  items: CollectionItem[];
}

interface CollectionField {
  id: CollectionFieldId;
  name: string;
  type: "text" | "richText" | "image" | "number" | "boolean"
      | "date" | "link" | "color" | "option";
  options?: string[]; // option fields
}

interface CollectionItem {
  id: CollectionItemId;
  values: Record<CollectionFieldId, string | number | boolean | null>;
  status?: "draft" | "live";
}
```

- New collections start with Framer's **Title** and **Slug** text fields.
- Image fields store an asset id. Dates store ISO strings. Option fields store
  one of their configured options.
- Values are plain JSON, so projects stay diffable and publishable.

## Dynamic pages

- A page with `collectionId` is a template; its path contains `:slug`
  (default `/<collection>/:slug`).
- Publishing renders one route per item, substituting the slug field value
  (slugified; item id as a fallback). A template whose collection has no items
  still publishes one fallback route with `item` in place of `:slug`.
- The editor canvas and Preview render the template with the selected item
  (`ui-store.cmsItemId`), falling back to the collection's first item.

## Bindings

`NodeBase.cmsBinding?: { collectionId, fieldId } | null` links a text or image
layer to a field on a dynamic page.

- Text layers bind to every field type except `image`; the value is stringified
  for display. Typography and the box stay authored on the layer.
- Image layers bind to `image` fields only; the field value is an asset id.
- A binding only resolves when the page's `collectionId` matches the binding's
  collection; otherwise the authored content is shown.
- Bound plain text can be edited on its dynamic page: double-clicking the layer
  opens the inline editor with the current item value, and committing writes the
  value back to the collection item (number and boolean fields coerce their
  text). A bound image layer shows an image picker in the CMS section that
  writes the item's image field; rich-text fields are edited in the CMS item
  table. Edits go through the project store, so undo and autosave cover them.

## References

- A `reference` field stores another collection's item id. The field editor
  chooses the target collection; each item cell picks from that collection's
  items and displays the referenced item's Title.
- Values are validated against the target collection. Deleting a referenced
  item clears the reference to null, and deleting a collection with an incoming
  reference field is refused.
- A text layer bound to a reference field renders the referenced item's title
  (Title, then the first text field). Publishing uses the same resolver.
- A reference field can allow multiple items. Values are stored as a
  comma-separated list of item ids; the cell is a multi-select and a bound text
  layer joins the referenced titles with ", ". Removing a referenced item drops
  only that id from every list.

## Editor workspace

- The five-view switcher (top-left pill / main menu) switches Canvas, CMS and
  Settings; Localization and Analytics remain disabled.
- CMS view: the left sidebar lists collections with item counts; the main area
  shows the selected collection's fields and item table; the right sidebar and
  bottom bar are hidden.
- The collection header can rename the collection, add a field, add items and
  create a dynamic page. Creating the page activates it and returns to Canvas.
- Item cells commit through the project store, so undo and autosave cover CMS
  edits like any other operation.
- Pages shows a CMS badge for dynamic pages; the inspector exposes "CMS text"
  and "CMS image" selects on a dynamic page.
- Page settings can bind any page to a collection. Selecting a collection
  suggests `/<collection>/:slug` when the path has no `:slug`; Save is disabled
  until a dynamic page's path contains it. Clearing the collection leaves the
  route for the author to edit.

## Limits in this slice

- No collection lists, filters, pagination, conditional visibility, rich-text
  formatting, localization, CSV/Sheets sync, or drafts/publishing status
  workflow. On-page editing covers plain text and images; rich text is
  table-only.
- Multiple template pages can bind the same collection; duplicate-template
  guards and a canonical template picker are not built.
- Slug collisions fall back to unique output paths; no canonical slug registry
  is stored.
- Images bind by asset id; external URLs in image fields are not fetched.

## Verification log

- Model: collection/field/item/dynamic-page/binding operations and legacy
  document normalization covered by unit tests.
- Page binding: selecting Articles in Page settings auto-filled
  /articles/:slug; a /cms-probe/:slug page published first/second routes;
  removing :slug disabled Save.
- Store: creating a collection, item value, layer binding and dynamic page is
  covered by an editor store test.
- Renderer: on the seeded dynamic page the canvas and Preview showed the first
  item's title ("First Article") and not the authored fallback; non-dynamic
  pages keep authored content.
- Publish: the static adapter emitted `/articles/first/` and `/articles/second/`
  with each item's title, and wrote the template's CSS once.
- UI: the CMS workspace listed the seeded Articles collection with its item
  count; creating a collection, editing an item cell and switching a text
  layer's binding were exercised with no console errors. The dynamic page was
  created by the same store operation the Create page button invokes. The Pages
  panel marked the dynamic page as CMS, and the inspector exposed the CMS text
  select.
