import type {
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

/**
 * The text a bound text layer shows for the current item. A binding only
 * resolves on the page that belongs to the binding's collection, and image
 * fields are never rendered as text. Returns null when the authored content
 * should be used instead.
 */
export function resolveCmsText(
  project: Project,
  page: Page,
  node: TextNode,
  itemId?: CollectionItemId | null,
): string | null {
  const binding = node.cmsBinding;
  if (!binding) return null;
  const collection = collectionFor(project, page, binding.collectionId);
  if (!collection) return null;
  const field = collection.fields.find((candidate) => candidate.id === binding.fieldId);
  if (!field || field.type === "image") return null;
  const item = resolveCmsItem(project, page, itemId);
  if (!item) return null;
  const value = item.values[binding.fieldId];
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
  const collection = collectionFor(project, page, binding.collectionId);
  if (!collection) return null;
  const field = collection.fields.find((candidate) => candidate.id === binding.fieldId);
  if (!field || field.type !== "image") return null;
  const item = resolveCmsItem(project, page, itemId);
  if (!item) return null;
  const value = item.values[binding.fieldId];
  if (typeof value !== "string" || value.length === 0) return null;
  return { assetId: value };
}
