import type {
  CmsListSettings,
  Collection,
  CollectionItem,
  CollectionItemId,
  ImageNode,
  Page,
  Project,
  TextNode,
} from "@webfm/model";

function collectionFor(
  project: Project,
  page: Page,
  collectionId: string,
): Collection | null {
  if (!page.collectionId || page.collectionId !== collectionId) return null;
  return project.collections.find((collection) => collection.id === collectionId) ?? null;
}

/**
 * A binding resolves against an explicitly supplied item (a collection-list
 * row) even when the page itself belongs to another collection. Without an
 * item the page must be that collection's dynamic template.
 */
function collectionForBinding(
  project: Project,
  page: Page,
  collectionId: string,
  itemId: CollectionItemId | null | undefined,
): Collection | null {
  if (itemId === undefined || itemId === null) {
    return collectionFor(project, page, collectionId);
  }
  return project.collections.find((collection) => collection.id === collectionId) ?? null;
}

/** Items rendered by a collection list frame, in collection order. */
export function resolveCmsListItems(
  project: Project,
  settings: CmsListSettings,
): CollectionItem[] {
  const collection = project.collections.find(
    (candidate) => candidate.id === settings.collectionId,
  );
  if (!collection) return [];
  const limit =
    settings.limit === undefined || settings.limit === null
      ? collection.items.length
      : Math.min(collection.items.length, Math.max(0, Math.trunc(settings.limit)));
  return collection.items.slice(0, limit);
}

/**
 * The CMS item a dynamic page renders. Without an explicit item the first item
 * of the page's collection is used, which is what the editor canvas shows.
 * Non-dynamic pages always resolve to null.
 */
export function resolveCmsItem(
  project: Project,
  page: Page,
  itemId?: CollectionItemId | null,
): CollectionItem | null {
  if (!page.collectionId) return null;
  const collection = project.collections.find(
    (candidate) => candidate.id === page.collectionId,
  );
  if (!collection) return null;
  if (itemId !== undefined && itemId !== null) {
    return collection.items.find((item) => item.id === itemId) ?? null;
  }
  return collection.items[0] ?? null;
}

/** The display title of a referenced item: its Title, then first text field. */
export function referenceTitle(
  project: Project,
  collectionId: string | undefined,
  itemId: string | null,
): string | null {
  if (!collectionId || itemId === null) return null;
  const collection = project.collections.find((candidate) => candidate.id === collectionId);
  const item = collection?.items.find((candidate) => candidate.id === itemId);
  if (!collection || !item) return null;

  const titleField = collection.fields.find(
    (field) => field.name.toLowerCase() === "title" && field.type !== "image",
  );
  const titleValue = titleField ? item.values[titleField.id] : null;
  if (typeof titleValue === "string" && titleValue.trim().length > 0) {
    return titleValue;
  }
  for (const field of collection.fields) {
    if (field.type !== "text" && field.type !== "richText") continue;
    const value = item.values[field.id];
    if (typeof value === "string" && value.trim().length > 0) return value;
  }
  return item.id;
}

/**
 * The text a bound text layer shows for the current item. A binding only
 * resolves on the page that belongs to the binding's collection, and image
 * fields are never rendered as text. References resolve to the referenced
 * item's title. Returns null when the authored content should be used instead.
 */
export function resolveCmsText(
  project: Project,
  page: Page,
  node: TextNode,
  itemId?: CollectionItemId | null,
): string | null {
  const binding = node.cmsBinding;
  if (!binding) return null;
  const collection = collectionForBinding(project, page, binding.collectionId, itemId);
  if (!collection) return null;
  const field = collection.fields.find((candidate) => candidate.id === binding.fieldId);
  if (!field || field.type === "image") return null;
  const item =
    itemId === undefined || itemId === null
      ? resolveCmsItem(project, page)
      : (collection.items.find((candidate) => candidate.id === itemId) ?? null);
  if (!item) return null;
  const value = item.values[binding.fieldId];
  if (field.type === "reference") {
    if (typeof value !== "string") return "";
    return value
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id.length > 0)
      .map((id) => referenceTitle(project, field.collectionId, id) ?? "")
      .filter((title) => title.length > 0)
      .join(", ");
  }
  return value === null ? "" : String(value);
}

/**
 * The asset id a bound image layer shows for the current item. Mirrors
 * `resolveCmsText`: the page must belong to the binding's collection and the
 * field must be an image field. Returns null to keep the authored image.
 */
export function resolveCmsImage(
  project: Project,
  page: Page,
  node: ImageNode,
  itemId?: CollectionItemId | null,
): { assetId: string } | null {
  const binding = node.cmsBinding;
  if (!binding) return null;
  const collection = collectionForBinding(project, page, binding.collectionId, itemId);
  if (!collection) return null;
  const field = collection.fields.find((candidate) => candidate.id === binding.fieldId);
  if (!field || field.type !== "image") return null;
  const item =
    itemId === undefined || itemId === null
      ? resolveCmsItem(project, page)
      : (collection.items.find((candidate) => candidate.id === itemId) ?? null);
  if (!item) return null;
  const value = item.values[binding.fieldId];
  if (typeof value !== "string" || value.length === 0) return null;
  return { assetId: value };
}
