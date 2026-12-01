/**
 * Document operations.
 *
 * Every operation mutates an Immer draft, so the editor can wrap any of them in
 * `produce`/`produceWithPatches` and history comes for free. Operations throw a
 * descriptive error when they are handed a page, component, variant, node,
 * parent or breakpoint that does not exist.
 *
 * Node operations accept a `SceneTarget`, which addresses either a page or one
 * component variant. Page-based calls keep the old `{ pageId, nodeId }` shape.
 */

import { castDraft, current, type Draft, isDraft } from "immer";
import {
  createCodeComponentNode,
  createCollection,
  createComponentDefinition,
  fontFamilyFromFilename,
  fontFormatFromFilename,
  createFrame,
  createPage,
  createResponsive,
  DEFAULT_CODE_COMPONENT_SOURCE,
  mergeDeep,
  resolveResponsive,
} from "./defaults";
import { createId } from "./ids";
import { componentSignature } from "./signature";
import {
  componentSlotNames,
  findCmsBindingNodes,
  findCodeComponentNodes,
  findComponentInstances,
  walkNode,
} from "./tree";
import type {
  AssetFolder,
  AssetId,
  BoxProps,
  BreakpointId,
  CodeComponent,
  CodeComponentId,
  CodeComponentPropValue,
  CodePropertyControl,
  CmsBinding,
  Collection,
  CollectionField,
  CollectionFieldId,
  CollectionFieldType,
  CollectionId,
  CollectionItem,
  CollectionItemId,
  CollectionValue,
  ColorStyle,
  FontAsset,
  FontFormat,
  ColorStyleId,
  ComponentDefinition,
  ComponentId,
  ComponentInstanceNode,
  ComponentProperty,
  ComponentPropertyValue,
  ComponentVariant,
  DeepPartial,
  Fill,
  FrameNode,
  Guide,
  ImageProps,
  Interaction,
  InteractionCondition,
  InteractionConditionType,
  InteractionDirection,
  InteractionEasing,
  InteractionEffect,
  InteractionTrigger,
  OverlayPosition,
  OverlaySettings,
  NodeId,
  NodeLocation,
  Page,
  PageId,
  PageKind,
  PageTransition,
  Project,
  PropertyBinding,
  PropertyId,
  PublishConfig,
  Responsive,
  SceneNode,
  SceneTarget,
  SiteSettings,
  StyleProps,
  TextProps,
  TextStyle,
  TextStyleId,
  TextStyleValues,
  VariantId,
} from "./types";

/** `Omit` over a discriminated union, keeping each member's own fields. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** Input for `addComponentProperty`: a property without (or with) an id. */
export type ComponentPropertyInput = DistributiveOmit<ComponentProperty, "id"> & {
  id?: PropertyId;
};

/* ------------------------------------------------------------------ targets */

type PageTarget = Extract<SceneTarget, { pageId: PageId }>;

function isPageTarget(target: SceneTarget): target is PageTarget {
  return "pageId" in target && target.pageId !== undefined;
}

function getComponentOrThrow(
  project: Draft<Project>,
  componentId: ComponentId,
): Draft<ComponentDefinition> {
  const component = project.components.find((candidate) => candidate.id === componentId);
  if (!component) throw new Error(`Component "${componentId}" was not found.`);
  return component;
}

/** Resolves a variant, falling back to the default variant then the first one. */
function resolveVariantOrThrow(
  project: Draft<Project>,
  componentId: ComponentId,
  variantId?: VariantId,
): { component: Draft<ComponentDefinition>; variant: Draft<ComponentVariant> } {
  const component = getComponentOrThrow(project, componentId);
  if (component.variants.length === 0) {
    throw new Error(`Component "${componentId}" has no variants.`);
  }

  const variant =
    variantId !== undefined
      ? component.variants.find((candidate) => candidate.id === variantId)
      : (component.variants.find((candidate) => candidate.id === component.defaultVariantId) ??
        component.variants[0]);

  if (!variant) {
    throw new Error(`Variant "${variantId}" was not found in component "${componentId}".`);
  }
  return { component, variant };
}

/**
 * The root frame addressed by a target: the page root, or the selected component
 * variant root (the default variant when `variantId` is omitted).
 */
export function getTargetRoot(project: Draft<Project>, target: SceneTarget): Draft<FrameNode> {
  if (isPageTarget(target)) {
    return getPageOrThrow(project, target.pageId).root;
  }
  return resolveVariantOrThrow(project, target.componentId, target.variantId).variant.root;
}

function describeTarget(project: Draft<Project>, target: SceneTarget): string {
  if (isPageTarget(target)) return `page "${target.pageId}"`;
  const { variant } = resolveVariantOrThrow(project, target.componentId, target.variantId);
  return `component "${target.componentId}" variant "${variant.id}"`;
}

function describeRootNode(target: SceneTarget): string {
  return isPageTarget(target) ? "page root" : "component variant root";
}

/** Finds a node inside the target, naming the page/component/variant on failure. */
export function getTargetNodeOrThrow(
  project: Draft<Project>,
  target: SceneTarget,
  nodeId: NodeId,
): Draft<SceneNode> {
  const root = getTargetRoot(project, target);
  const node = findNodeDraft(root, nodeId);
  if (!node) {
    throw new Error(`Node "${nodeId}" was not found in ${describeTarget(project, target)}.`);
  }
  return node;
}

/* -------------------------------------------------------------- draft tree */

function getPageOrThrow(project: Draft<Project>, pageId: PageId): Draft<Page> {
  const page = project.pages.find((candidate) => candidate.id === pageId);
  if (!page) throw new Error(`Page "${pageId}" was not found.`);
  return page;
}

function findNodeDraft(root: Draft<SceneNode>, nodeId: NodeId): Draft<SceneNode> | null {
  if (root.id === nodeId) return root;
  if (root.type === "frame") {
    for (const child of root.children) {
      const found = findNodeDraft(child, nodeId);
      if (found) return found;
    }
  } else if (root.type === "componentInstance" && root.slotContents) {
    for (const children of Object.values(root.slotContents)) {
      for (const child of children) {
        const found = findNodeDraft(child, nodeId);
        if (found) return found;
      }
    }
  }
  return null;
}

function findParentDraft(root: Draft<SceneNode>, nodeId: NodeId): Draft<FrameNode> | null {
  if (root.type === "frame") {
    for (const child of root.children) {
      if (child.id === nodeId) return root;
      const found = findParentDraft(child, nodeId);
      if (found) return found;
    }
  } else if (root.type === "componentInstance" && root.slotContents) {
    for (const children of Object.values(root.slotContents)) {
      for (const child of children) {
        // Top-level slot children have no frame parent; only nested content
        // inside a content frame resolves here.
        const found = findParentDraft(child, nodeId);
        if (found) return found;
      }
    }
  }
  return null;
}

/** The instance slot array holding a top-level content node, for structural edits. */
function findSlotHostDraft(
  root: Draft<SceneNode>,
  nodeId: NodeId,
): { children: Draft<SceneNode>[] } | null {
  const visit = (node: Draft<SceneNode>): { children: Draft<SceneNode>[] } | null => {
    if (node.type === "componentInstance" && node.slotContents) {
      for (const [slotName, children] of Object.entries(node.slotContents)) {
        void slotName;
        if (children.some((child) => child.id === nodeId)) return { children };
        for (const child of children) {
          const found = visit(child);
          if (found) return found;
        }
      }
    }
    if (node.type === "frame") {
      for (const child of node.children) {
        const found = visit(child);
        if (found) return found;
      }
    }
    return null;
  };
  return visit(root);
}

function subtreeContains(node: Draft<SceneNode>, nodeId: NodeId): boolean {
  if (node.id === nodeId) return true;
  if (node.type === "frame") {
    return node.children.some((child) => subtreeContains(child, nodeId));
  }
  return false;
}

function clampIndex(index: number | undefined, length: number): number {
  if (index === undefined) return length;
  if (!Number.isFinite(index)) {
    throw new Error(`Invalid child index: ${String(index)}.`);
  }
  return Math.max(0, Math.min(Math.trunc(index), length));
}

/** Deep-copies JSON data, unwrapping Immer drafts at every level. */
function toPlain<T>(value: T): T {
  if (isDraft(value)) return toPlain(current(value as Draft<T>)) as T;
  if (Array.isArray(value)) return value.map((entry) => toPlain(entry)) as T;
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      out[key] = toPlain(entry);
    }
    return out as T;
  }
  return value;
}

/** Copies a node without attaching it to a draft, so the caller's object is not frozen. */
function detachNode(node: SceneNode): SceneNode {
  return toPlain(node);
}

function assignFreshIds(node: SceneNode, remap: Map<string, string>): void {
  const nextId = createId("node");
  remap.set(node.id, nextId);
  node.id = nextId;
  if (node.interactions) {
    for (const interaction of node.interactions) {
      interaction.id = createId("interaction");
      if (interaction.conditions) {
        for (const condition of interaction.conditions) condition.id = createId("condition");
      }
    }
  }
  if (node.type === "frame") {
    for (const child of node.children) assignFreshIds(child, remap);
  } else if (node.type === "componentInstance" && node.slotContents) {
    for (const children of Object.values(node.slotContents)) {
      for (const child of children) assignFreshIds(child, remap);
    }
  }
}

/** Rewrites copied overlay-target references to the copied node ids. */
function rewriteTargetIds(node: SceneNode, remap: Map<string, string>): void {
  if (node.interactions) {
    for (const interaction of node.interactions) {
      if (!interaction.targetNodeId) continue;
      const nextId = remap.get(interaction.targetNodeId);
      if (nextId) interaction.targetNodeId = nextId;
    }
  }
  if (node.type === "frame") {
    for (const child of node.children) rewriteTargetIds(child, remap);
  } else if (node.type === "componentInstance" && node.slotContents) {
    for (const children of Object.values(node.slotContents)) {
      for (const child of children) rewriteTargetIds(child, remap);
    }
  }
}

function cloneWithFreshIds<T extends SceneNode>(node: T): T {
  const copy = structuredClone(node);
  const remap = new Map<string, string>();
  assignFreshIds(copy, remap);
  rewriteTargetIds(copy, remap);
  return copy;
}

/**
 * Detached deep clones with brand-new node ids. Clipboard paste calls this per
 * paste so pasting the same snapshot twice never reuses ids.
 */
export function cloneNodesForPaste(nodes: SceneNode[]): SceneNode[] {
  return nodes.map((node) => cloneWithFreshIds(detachNode(node)));
}

/* --------------------------------------------------------------- responsive */

interface ResponsiveDraft<P extends object> {
  base: P;
  overrides: Record<BreakpointId, DeepPartial<P>>;
}

/** Unwraps an Immer proxy so `mergeDeep` can structured-clone the value. */
function unwrapDraft<T>(value: T): T {
  if (!isDraft(value)) return value;
  return current(value as Draft<T>) as T;
}

/**
 * Writes responsive props. The primary breakpoint owns `base`; every smaller
 * breakpoint deep-merges into its own override so unrelated fields survive.
 */
function writeResponsive<P extends object>(
  project: Draft<Project>,
  node: { responsive: ResponsiveDraft<P> },
  breakpointId: BreakpointId,
  patch: DeepPartial<P>,
): void {
  const primary = project.breakpoints[0];
  if (!primary) {
    throw new Error("Project has no breakpoints; cannot write responsive props.");
  }
  if (!project.breakpoints.some((breakpoint) => breakpoint.id === breakpointId)) {
    throw new Error(`Breakpoint "${breakpointId}" was not found.`);
  }

  if (breakpointId === primary.id) {
    node.responsive.base = mergeDeep(unwrapDraft(node.responsive.base), patch);
    return;
  }

  // The override may be sparse; mergeDeep handles a partial base and keeps the
  // fields the existing override does not mention.
  const existing = (unwrapDraft(node.responsive.overrides[breakpointId]) ?? {}) as P;
  node.responsive.overrides[breakpointId] = mergeDeep<P>(existing, patch) as DeepPartial<P>;
}

/* --------------------------------------------------------------- breakpoints */

function walkDraftNode(node: Draft<SceneNode>, visitor: (node: Draft<SceneNode>) => void): void {
  visitor(node);
  if (node.type === "frame") {
    for (const child of node.children) walkDraftNode(child, visitor);
  }
}

/**
 * Adds a breakpoint and makes every page root match its canvas width. The list
 * stays ordered widest to narrowest; equal widths keep insertion order.
 * Component variant roots are left untouched because their size is authored.
 */
export function addBreakpoint(
  draft: Draft<Project>,
  options: { name: string; width: number; id?: BreakpointId },
): BreakpointId {
  const name = options.name.trim();
  if (name.length === 0) throw new Error("Breakpoint name cannot be empty.");

  const width = options.width;
  if (!Number.isFinite(width) || !Number.isInteger(width) || width < 1 || width > 10000) {
    throw new Error(
      `Breakpoint width must be a whole number from 1 to 10000, received ${String(width)}.`,
    );
  }
  const primary = draft.breakpoints[0];
  if (primary && width >= primary.width) {
    throw new Error(
      `Breakpoint width must be narrower than the primary breakpoint (${primary.width}px).`,
    );
  }

  if (draft.breakpoints.some((breakpoint) => breakpoint.name === name)) {
    throw new Error(`A breakpoint named "${name}" already exists.`);
  }

  const id = options.id ?? createId("bp");
  if (draft.breakpoints.some((breakpoint) => breakpoint.id === id)) {
    throw new Error(`Breakpoint id "${id}" is already used.`);
  }

  const index = draft.breakpoints.findIndex((breakpoint) => breakpoint.width < width);
  if (index === -1) {
    draft.breakpoints.push({ id, name, width });
  } else {
    draft.breakpoints.splice(index, 0, { id, name, width });
  }

  for (const page of draft.pages) {
    const root = page.root;
    const existing = root.responsive.overrides[id];
    root.responsive.overrides[id] = {
      ...(existing ?? {}),
      size: {
        ...(existing?.size ?? {}),
        width: { mode: "fixed", value: width },
      },
    };
  }

  return id;
}

/**
 * Removes a breakpoint and every override stored under it. The primary and the
 * last breakpoint cannot be removed, since the project needs a fallback.
 */
export function removeBreakpoint(draft: Draft<Project>, breakpointId: BreakpointId): void {
  const index = draft.breakpoints.findIndex((breakpoint) => breakpoint.id === breakpointId);
  if (index === -1) throw new Error(`Breakpoint "${breakpointId}" was not found.`);
  if (draft.breakpoints.length <= 1) throw new Error("Cannot remove the last breakpoint.");
  if (index === 0) throw new Error("Cannot remove the primary breakpoint.");

  draft.breakpoints.splice(index, 1);

  const removeOverride = (node: Draft<SceneNode>): void => {
    delete node.responsive.overrides[breakpointId];
    if (node.type === "componentInstance" && node.styleOverrides) {
      delete node.styleOverrides.overrides[breakpointId];
      const baseEmpty = Object.keys(node.styleOverrides.base).length === 0;
      const layersEmpty = Object.values(node.styleOverrides.overrides).every(
        (layer) => layer === undefined || Object.keys(layer).length === 0,
      );
      if (baseEmpty && layersEmpty) delete node.styleOverrides;
    }
  };
  for (const page of draft.pages) walkDraftNode(page.root, removeOverride);
  for (const component of draft.components) {
    for (const variant of component.variants) walkDraftNode(variant.root, removeOverride);
  }
}

/* --------------------------------------------------------------------- nodes */

export function insertNode(
  draft: Draft<Project>,
  options: SceneTarget & { parentId: NodeId; node: SceneNode; index?: number },
): void {
  const root = getTargetRoot(draft, options);
  const parent = findNodeDraft(root, options.parentId);
  if (!parent) {
    throw new Error(
      `Parent node "${options.parentId}" was not found in ${describeTarget(draft, options)}.`,
    );
  }
  if (parent.type !== "frame") {
    throw new Error(
      `Cannot insert into node "${options.parentId}" of type "${parent.type}"; the parent must be a frame.`,
    );
  }

  const at = clampIndex(options.index, parent.children.length);
  parent.children.splice(at, 0, castDraft(detachNode(options.node)));
}

export function removeNode(draft: Draft<Project>, location: NodeLocation): void {
  const root = getTargetRoot(draft, location);
  const node = findNodeDraft(root, location.nodeId);
  if (!node) {
    throw new Error(
      `Node "${location.nodeId}" was not found in ${describeTarget(draft, location)}.`,
    );
  }
  if (node.id === root.id) {
    throw new Error(`Cannot remove the ${describeRootNode(location)} node "${location.nodeId}".`);
  }

  const parent = findParentDraft(root, location.nodeId);
  if (!parent) {
    const slot = findSlotHostDraft(root, location.nodeId);
    if (!slot) throw new Error(`Cannot remove node "${location.nodeId}": it has no parent.`);
    const slotIndex = slot.children.findIndex((child) => child.id === location.nodeId);
    if (slotIndex === -1) {
      throw new Error(`Node "${location.nodeId}" is not a child of its parent.`);
    }
    slot.children.splice(slotIndex, 1);
    return;
  }
  const index = parent.children.findIndex((child) => child.id === location.nodeId);
  if (index === -1) throw new Error(`Node "${location.nodeId}" is not a child of its parent.`);
  parent.children.splice(index, 1);
}

/**
 * Replaces one node with another in place. The caller provides the prepared
 * replacement, usually a detached frame with fresh child ids.
 */
export function replaceNode(
  draft: Draft<Project>,
  location: NodeLocation,
  node: SceneNode,
): void {
  const root = getTargetRoot(draft, location);
  const existing = findNodeDraft(root, location.nodeId);
  if (!existing) {
    throw new Error(
      `Node "${location.nodeId}" was not found in ${describeTarget(draft, location)}.`,
    );
  }
  if (existing.id === root.id) {
    throw new Error(`Cannot replace the ${describeRootNode(location)} node "${location.nodeId}".`);
  }
  const parent = findParentDraft(root, location.nodeId);
  if (!parent) throw new Error(`Cannot replace node "${location.nodeId}": it has no parent.`);
  const index = parent.children.findIndex((child) => child.id === location.nodeId);
  if (index === -1) throw new Error(`Node "${location.nodeId}" is not a child of its parent.`);
  parent.children.splice(index, 1, castDraft(detachNode(node)));
}

export function moveNode(
  draft: Draft<Project>,
  options: NodeLocation & { parentId: NodeId; index?: number },
): void {
  const root = getTargetRoot(draft, options);
  const node = findNodeDraft(root, options.nodeId);
  if (!node) {
    throw new Error(`Node "${options.nodeId}" was not found in ${describeTarget(draft, options)}.`);
  }

  const oldParent = findParentDraft(root, options.nodeId);
  if (!oldParent) {
    throw new Error(`Cannot move the ${describeRootNode(options)} node "${options.nodeId}".`);
  }

  const newParent = findNodeDraft(root, options.parentId);
  if (!newParent) {
    throw new Error(
      `Parent node "${options.parentId}" was not found in ${describeTarget(draft, options)}.`,
    );
  }
  if (newParent.type !== "frame") {
    throw new Error(
      `Cannot move into node "${options.parentId}" of type "${newParent.type}"; the parent must be a frame.`,
    );
  }
  if (subtreeContains(node, options.parentId)) {
    throw new Error(
      `Cannot move node "${options.nodeId}" into itself or one of its descendants ("${options.parentId}").`,
    );
  }

  const oldIndex = oldParent.children.findIndex((child) => child.id === options.nodeId);
  if (oldIndex === -1) throw new Error(`Node "${options.nodeId}" is not a child of its parent.`);
  oldParent.children.splice(oldIndex, 1);

  // The index is interpreted after removal, in the target parent's final list.
  const at = clampIndex(options.index, newParent.children.length);
  newParent.children.splice(at, 0, node);
}

/* -------------------------------------------------------------- wrapping */

export interface WrapBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Options for `wrapNodes`: the scene target plus the layers and frame shape. */
export type WrapNodesOptions = SceneTarget & {
  nodeIds: NodeId[];
  kind: "frame" | "stack";
  /** Measured union bounds in the shared parent's coordinate space. */
  bounds?: WrapBounds;
  /** Authoritative base positions, relative to the new frame. */
  positions?: Record<NodeId, { x: number; y: number }>;
  name?: string;
};

/** Options for `unwrapNode`: the scene target plus the frame to remove. */
export type UnwrapNodeOptions = SceneTarget & {
  nodeId: NodeId;
  /** Authoritative base positions for the children, relative to the parent. */
  childPositions?: Record<NodeId, { x: number; y: number }>;
};

function fixedLength(size: { mode: string; value?: number } | undefined): number {
  if (!size || size.mode !== "fixed") return 0;
  const value = size.value;
  return value !== undefined && Number.isFinite(value) ? value : 0;
}

/** The union extent of the layers' base positions and fixed sizes. */
function wrappedBounds(nodes: readonly SceneNode[]): WrapBounds {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const node of nodes) {
    const base = node.responsive.base;
    minX = Math.min(minX, base.position.x);
    minY = Math.min(minY, base.position.y);
    maxX = Math.max(maxX, base.position.x + fixedLength(base.size.width));
    maxY = Math.max(maxY, base.position.y + fixedLength(base.size.height));
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return { x: 0, y: 0, width: 400, height: 400 };
  }
  const width = maxX - minX;
  const height = maxY - minY;
  return {
    x: minX,
    y: minY,
    width: width > 0 ? width : 400,
    height: height > 0 ? height : 400,
  };
}

/**
 * Moves a layer into the new frame, rebasing its position on the frame origin.
 * A supplied position is authoritative for the base; responsive overrides keep
 * their visual place by subtracting the frame origin when they set x or y.
 */
function offsetIntoFrame(
  node: SceneNode,
  frame: { x: number; y: number },
  positions?: Record<NodeId, { x: number; y: number }>,
): void {
  const base = node.responsive.base.position;
  const supplied = positions?.[node.id];
  node.responsive.base.position = {
    ...base,
    x: supplied ? supplied.x : base.x - frame.x,
    y: supplied ? supplied.y : base.y - frame.y,
  };

  for (const override of Object.values(node.responsive.overrides)) {
    const position = override.position;
    if (!position) continue;
    const patch: { x?: number; y?: number } = {};
    if (position.x !== undefined) patch.x = position.x - frame.x;
    if (position.y !== undefined) patch.y = position.y - frame.y;
    if (patch.x !== undefined || patch.y !== undefined) {
      override.position = { ...position, ...patch };
    }
  }
}

/**
 * Wraps sibling layers in a new Frame or Stack.
 *
 * All layers must share one frame parent and none may be the scene root. The
 * wrapper takes the lowest index among the selected layers, so the stacking
 * order is preserved, and its children keep their parent order. One call is one
 * history entry. Returns the new frame id.
 */
export function wrapNodes(draft: Draft<Project>, options: WrapNodesOptions): NodeId {
  const root = getTargetRoot(draft, options);
  const nodeIds = [...new Set(options.nodeIds)];
  if (nodeIds.length === 0) {
    throw new Error("Select at least one layer to wrap.");
  }
  if (nodeIds.includes(root.id)) {
    throw new Error(`Cannot wrap the ${describeRootNode(options)} node "${root.id}".`);
  }

  const parents: Draft<FrameNode>[] = [];
  for (const nodeId of nodeIds) {
    const node = findNodeDraft(root, nodeId);
    if (!node) {
      throw new Error(`Node "${nodeId}" was not found in ${describeTarget(draft, options)}.`);
    }
    const parent = findParentDraft(root, nodeId);
    if (!parent) {
      throw new Error(`Cannot wrap node "${nodeId}": it has no parent.`);
    }
    parents.push(parent);
  }

  const parent = parents[0];
  if (!parent) throw new Error("Select at least one layer to wrap.");
  if (parents.some((candidate) => candidate.id !== parent.id)) {
    throw new Error("All wrapped layers must share the same parent.");
  }

  const selected = new Set(nodeIds);
  const ordered = parent.children.filter((child) => selected.has(child.id));
  const lowestIndex = parent.children.findIndex((child) => selected.has(child.id));
  if (lowestIndex === -1) {
    throw new Error("Selected layers are not children of their parent.");
  }

  const bounds = options.bounds ?? wrappedBounds(toPlain(ordered));
  const moved = ordered.map((node) => detachNode(node));
  for (const node of moved) offsetIntoFrame(node, bounds, options.positions);

  // Remove the selected layers before inserting the wrapper at their lowest
  // index; no selected layer sits before that index, so it stays valid.
  for (let index = parent.children.length - 1; index >= 0; index -= 1) {
    const child = parent.children[index];
    if (child && selected.has(child.id)) parent.children.splice(index, 1);
  }

  const frame = createFrame({
    name: options.name ?? (options.kind === "stack" ? "Stack" : "Frame"),
    props: {
      position: { x: bounds.x, y: bounds.y },
      size: {
        width: { mode: "fixed", value: bounds.width },
        height: { mode: "fixed", value: bounds.height },
      },
      style: { fill: null, overflow: "visible" },
      layout:
        options.kind === "stack" ? { mode: "stack", direction: "vertical" } : { mode: "none" },
    },
    children: moved,
  });

  parent.children.splice(lowestIndex, 0, castDraft(frame as SceneNode));
  return frame.id;
}

/**
 * Removes a frame and moves its children into its parent at the frame's index.
 *
 * Children keep their visual position by adding the frame origin to their base
 * (or using a measured `childPositions` entry), and responsive position
 * overrides shift by the same origin. Returns the moved child ids, which is
 * empty for an empty frame.
 */
export function unwrapNode(draft: Draft<Project>, options: UnwrapNodeOptions): NodeId[] {
  const root = getTargetRoot(draft, options);
  const node = findNodeDraft(root, options.nodeId);
  if (!node) {
    throw new Error(`Node "${options.nodeId}" was not found in ${describeTarget(draft, options)}.`);
  }
  if (node.id === root.id) {
    throw new Error(`Cannot remove the ${describeRootNode(options)} node "${options.nodeId}".`);
  }
  if (node.type !== "frame") {
    throw new Error(`Cannot remove node "${options.nodeId}": it is a ${node.type}, not a frame.`);
  }

  const parent = findParentDraft(root, options.nodeId);
  if (!parent) {
    throw new Error(`Cannot remove node "${options.nodeId}": it has no parent.`);
  }
  const index = parent.children.findIndex((child) => child.id === options.nodeId);
  if (index === -1) {
    throw new Error(`Node "${options.nodeId}" is not a child of its parent.`);
  }

  const frame = node.responsive.base.position;
  const children = node.children.map((child) => detachNode(child));
  const moved: NodeId[] = [];

  for (const child of children) {
    const base = child.responsive.base.position;
    const supplied = options.childPositions?.[child.id];
    child.responsive.base.position = {
      ...base,
      x: supplied ? supplied.x : base.x + frame.x,
      y: supplied ? supplied.y : base.y + frame.y,
    };

    for (const override of Object.values(child.responsive.overrides)) {
      const position = override.position;
      if (!position) continue;
      const patch: { x?: number; y?: number } = {};
      if (position.x !== undefined) patch.x = position.x + frame.x;
      if (position.y !== undefined) patch.y = position.y + frame.y;
      if (patch.x !== undefined || patch.y !== undefined) {
        override.position = { ...position, ...patch };
      }
    }
    moved.push(child.id);
  }

  parent.children.splice(index, 1, ...castDraft(children));
  return moved;
}

export function duplicateNode(draft: Draft<Project>, location: NodeLocation): NodeId {
  const root = getTargetRoot(draft, location);
  const node = findNodeDraft(root, location.nodeId);
  if (!node) {
    throw new Error(
      `Node "${location.nodeId}" was not found in ${describeTarget(draft, location)}.`,
    );
  }

  const parent = findParentDraft(root, location.nodeId);
  if (!parent) {
    const slot = findSlotHostDraft(root, location.nodeId);
    if (!slot) {
      throw new Error(
        `Cannot duplicate the ${describeRootNode(location)} node "${location.nodeId}".`,
      );
    }
    const slotIndex = slot.children.findIndex((child) => child.id === location.nodeId);
    if (slotIndex === -1) {
      throw new Error(`Node "${location.nodeId}" is not a child of its parent.`);
    }
    const slotClone = cloneWithFreshIds(detachNode(node));
    slot.children.splice(slotIndex + 1, 0, castDraft(slotClone));
    return slotClone.id;
  }

  const index = parent.children.findIndex((child) => child.id === location.nodeId);
  if (index === -1) throw new Error(`Node "${location.nodeId}" is not a child of its parent.`);

  const clone = cloneWithFreshIds(detachNode(node));
  parent.children.splice(index + 1, 0, castDraft(clone));
  return clone.id;
}

export function updateNode(
  draft: Draft<Project>,
  location: NodeLocation,
  updater: (node: Draft<SceneNode>) => void,
): void {
  updater(getTargetNodeOrThrow(draft, location, location.nodeId));
}

export function updateBoxProps(
  draft: Draft<Project>,
  options: NodeLocation & { breakpointId: BreakpointId; patch: DeepPartial<BoxProps> },
): void {
  const node = getTargetNodeOrThrow(draft, options, options.nodeId);
  writeResponsive(
    draft,
    node as { responsive: ResponsiveDraft<BoxProps> },
    options.breakpointId,
    options.patch,
  );
}

/**
 * Writes sparse style overrides on a component instance. The override is
 * layered over the variant root's resolved style; the instance's own responsive
 * props keep owning position and size.
 */
export function updateInstanceStyle(
  draft: Draft<Project>,
  options: SceneTarget & {
    nodeId: NodeId;
    breakpointId: BreakpointId;
    patch: DeepPartial<StyleProps>;
  },
): void {
  const node = getTargetNodeOrThrow(draft, options, options.nodeId);
  if (node.type !== "componentInstance") {
    throw new Error(`Node "${options.nodeId}" is a ${node.type}; expected a component instance.`);
  }
  if (!node.styleOverrides) node.styleOverrides = { base: {}, overrides: {} };
  writeResponsive(draft, { responsive: node.styleOverrides }, options.breakpointId, options.patch);
}

/**
 * Removes one breakpoint's instance style override layer. The primary
 * breakpoint clears `base`; a smaller one deletes its override entry. Other
 * breakpoints are left intact, and an empty container is removed entirely.
 */
export function clearInstanceStyleOverrides(
  draft: Draft<Project>,
  options: SceneTarget & { nodeId: NodeId; breakpointId: BreakpointId },
): void {
  const node = getTargetNodeOrThrow(draft, options, options.nodeId);
  if (node.type !== "componentInstance") {
    throw new Error(`Node "${options.nodeId}" is a ${node.type}; expected a component instance.`);
  }
  const primary = draft.breakpoints[0];
  if (!primary) {
    throw new Error("Project has no breakpoints; cannot clear style overrides.");
  }
  if (!draft.breakpoints.some((breakpoint) => breakpoint.id === options.breakpointId)) {
    throw new Error(`Breakpoint "${options.breakpointId}" was not found.`);
  }

  const overrides = node.styleOverrides;
  if (!overrides) return;

  if (options.breakpointId === primary.id) overrides.base = {};
  else delete overrides.overrides[options.breakpointId];

  const baseEmpty = Object.keys(overrides.base).length === 0;
  const layersEmpty = Object.values(overrides.overrides).every(
    (layer) => layer === undefined || Object.keys(layer).length === 0,
  );
  if (baseEmpty && layersEmpty) delete node.styleOverrides;
}

export function clearInstanceStyleProperty(
  draft: Draft<Project>,
  options: SceneTarget & {
    nodeId: NodeId;
    breakpointId: BreakpointId;
    property: keyof StyleProps;
  },
): void {
  const node = getTargetNodeOrThrow(draft, options, options.nodeId);
  if (node.type !== "componentInstance") {
    throw new Error(`Node "${options.nodeId}" is a ${node.type}; expected a component instance.`);
  }
  const primary = draft.breakpoints[0];
  if (!primary) {
    throw new Error("Project has no breakpoints; cannot clear style overrides.");
  }
  if (!draft.breakpoints.some((breakpoint) => breakpoint.id === options.breakpointId)) {
    throw new Error(`Breakpoint "${options.breakpointId}" was not found.`);
  }

  const overrides = node.styleOverrides;
  if (!overrides) return;
  const layer =
    options.breakpointId === primary.id
      ? overrides.base
      : overrides.overrides[options.breakpointId];
  if (!layer) return;
  delete layer[options.property];

  if (options.breakpointId !== primary.id && Object.keys(layer).length === 0) {
    delete overrides.overrides[options.breakpointId];
  }
  const baseEmpty = Object.keys(overrides.base).length === 0;
  const layersEmpty = Object.values(overrides.overrides).every(
    (entry) => entry === undefined || Object.keys(entry).length === 0,
  );
  if (baseEmpty && layersEmpty) delete node.styleOverrides;
}

export function updateTextProps(
  draft: Draft<Project>,
  options: NodeLocation & { breakpointId: BreakpointId; patch: DeepPartial<TextProps> },
): void {
  const node = getTargetNodeOrThrow(draft, options, options.nodeId);
  if (node.type !== "text") {
    throw new Error(`Node "${options.nodeId}" is a ${node.type}; expected a text node.`);
  }
  writeResponsive(draft, node, options.breakpointId, options.patch);
}

export function updateImageProps(
  draft: Draft<Project>,
  options: NodeLocation & { breakpointId: BreakpointId; patch: DeepPartial<ImageProps> },
): void {
  const node = getTargetNodeOrThrow(draft, options, options.nodeId);
  if (node.type !== "image") {
    throw new Error(`Node "${options.nodeId}" is a ${node.type}; expected an image node.`);
  }
  writeResponsive(draft, node, options.breakpointId, options.patch);
}

export function renameNode(draft: Draft<Project>, location: NodeLocation, name: string): void {
  getTargetNodeOrThrow(draft, location, location.nodeId).name = name;
}

export function setNodeVisible(
  draft: Draft<Project>,
  location: NodeLocation,
  visible: boolean,
): void {
  getTargetNodeOrThrow(draft, location, location.nodeId).visible = visible;
}

/**
 * Marks a page-root layer as an overlay (or clears the flag). Overlays render
 * fixed above the page and start hidden in Preview and publish.
 */
export function setNodeOverlay(
  draft: Draft<Project>,
  location: NodeLocation,
  settings: OverlaySettings | null,
): void {
  if (!isPageTarget(location)) {
    throw new Error("Overlays are page layers; component variants cannot be overlays.");
  }
  const root = getTargetRoot(draft, location);
  const node = findNodeDraft(root, location.nodeId);
  if (!node) {
    throw new Error(`Node "${location.nodeId}" was not found in the page.`);
  }
  if (node.id === root.id) {
    throw new Error("The page root cannot be an overlay.");
  }
  const parent = findParentDraft(root, location.nodeId);
  if (!parent || parent.id !== root.id) {
    throw new Error("An overlay must be a direct child of the page root.");
  }
  if (settings === null) {
    delete node.overlay;
    return;
  }
  validateOverlaySettings(settings);
  node.overlay = { ...settings };
}

export function setNodeLocked(
  draft: Draft<Project>,
  location: NodeLocation,
  locked: boolean,
): void {
  getTargetNodeOrThrow(draft, location, location.nodeId).locked = locked;
}

/* -------------------------------------------------------------- interactions */

const INTERACTION_TRIGGERS: readonly InteractionTrigger[] = [
  "appear",
  "scroll",
  "hover",
  "tap",
  "press",
  "drag",
  "loop",
];
const INTERACTION_EFFECTS: readonly InteractionEffect[] = [
  "fade",
  "slide",
  "scale",
  "show-overlay",
  "close-overlay",
  "set-variant",
];
const OVERLAY_POSITIONS: readonly OverlayPosition[] = [
  "center",
  "top",
  "bottom",
  "left",
  "right",
];
const INTERACTION_DIRECTIONS: readonly InteractionDirection[] = ["up", "down", "left", "right"];
const INTERACTION_EASINGS: readonly InteractionEasing[] = [
  "ease",
  "linear",
  "ease-in",
  "ease-out",
  "ease-in-out",
  "cubic-bezier",
];
const INTERACTION_CONDITION_TYPES: readonly InteractionConditionType[] = [
  "cookie",
  "url-param",
  "visited-page",
  "form-submitted",
  "link-clicked",
];
const MAX_INTERACTION_TIME = 10000;
const DEFAULT_CUBIC_BEZIER: [number, number, number, number] = [0.4, 0, 0.2, 1];

/** Input for `addInteraction`: an interaction without, or with, an id. */
export type InteractionInput = Omit<Interaction, "id"> & { id?: string };

function assertOneOf<T extends string>(
  field: string,
  value: string,
  allowed: readonly T[],
): asserts value is T {
  if (!allowed.includes(value as T)) {
    throw new Error(
      `Interaction ${field} must be one of ${allowed.map((entry) => `"${entry}"`).join(", ")}, received "${String(value)}".`,
    );
  }
}

function assertCubicBezier(value: unknown): asserts value is [number, number, number, number] {
  if (
    !Array.isArray(value) ||
    value.length !== 4 ||
    !value.every((entry) => typeof entry === "number" && Number.isFinite(entry)) ||
    value[0] < 0 ||
    value[0] > 1 ||
    value[2] < 0 ||
    value[2] > 1
  ) {
    throw new Error(
      "Interaction customEasing must be four finite numbers with x values from 0 to 1.",
    );
  }
}

function assertInteractionTime(field: "duration" | "delay", value: number): void {
  if (!Number.isInteger(value) || value < 0 || value > MAX_INTERACTION_TIME) {
    throw new Error(
      `Interaction ${field} must be a whole number from 0 to ${MAX_INTERACTION_TIME}, received ${String(value)}.`,
    );
  }
}

function validateConditions(conditions: readonly InteractionCondition[]): void {
  const ids = new Set<string>();
  for (const condition of conditions) {
    if (typeof condition.id !== "string" || condition.id.trim().length === 0) {
      throw new Error("Interaction conditions need a non-empty id.");
    }
    if (ids.has(condition.id)) {
      throw new Error(`Interaction condition id "${condition.id}" is used twice.`);
    }
    ids.add(condition.id);
    assertOneOf("condition type", condition.type, INTERACTION_CONDITION_TYPES);
    // Incomplete rules are allowed while editing; the runtime treats an empty
    // cookie/parameter name or path as unmet instead of failing the save.
    if (
      (condition.type === "cookie" || condition.type === "url-param") &&
      condition.name !== undefined &&
      typeof condition.name !== "string"
    ) {
      throw new Error(`Interaction ${condition.type} condition name must be a string.`);
    }
    if (
      condition.type === "visited-page" &&
      condition.path !== undefined &&
      typeof condition.path !== "string"
    ) {
      throw new Error("Interaction visited-page condition path must be a string.");
    }
  }
}

function cloneConditions(
  conditions: readonly InteractionCondition[] | undefined,
): InteractionCondition[] | undefined {
  if (conditions === undefined) return undefined;
  return conditions.map((condition) => ({ ...condition }));
}

function validateOverlaySettings(settings: OverlaySettings): void {
  assertOneOf("position", settings.position, OVERLAY_POSITIONS);
  assertOneOf("overlay effect", settings.effect, ["fade", "scale"] as const);
  assertOneOf("easing", settings.easing, INTERACTION_EASINGS);
  if (settings.customEasing !== undefined && settings.customEasing !== null) {
    assertCubicBezier(settings.customEasing);
  }
  if (settings.easing === "cubic-bezier") {
    assertCubicBezier(settings.customEasing ?? DEFAULT_CUBIC_BEZIER);
  }
  if (typeof settings.backdrop !== "boolean") {
    throw new Error("Overlay backdrop must be a boolean.");
  }
  if (typeof settings.closeOnEscape !== "boolean") {
    throw new Error("Overlay closeOnEscape must be a boolean.");
  }
  assertInteractionTime("duration", settings.duration);
}

function validateInteraction(input: Partial<InteractionInput>): void {
  if (input.trigger !== undefined) assertOneOf("trigger", input.trigger, INTERACTION_TRIGGERS);
  if (input.effect !== undefined) assertOneOf("effect", input.effect, INTERACTION_EFFECTS);
  if (input.direction !== undefined) {
    assertOneOf("direction", input.direction, INTERACTION_DIRECTIONS);
  }
  if (input.easing !== undefined) assertOneOf("easing", input.easing, INTERACTION_EASINGS);
  if (input.customEasing !== undefined && input.customEasing !== null) {
    assertCubicBezier(input.customEasing);
  }
  if (input.easing === "cubic-bezier") {
    assertCubicBezier(input.customEasing ?? DEFAULT_CUBIC_BEZIER);
  }
  if (input.duration !== undefined) assertInteractionTime("duration", input.duration);
  if (input.delay !== undefined) assertInteractionTime("delay", input.delay);
  if (
    input.targetNodeId !== undefined &&
    input.targetNodeId !== null &&
    typeof input.targetNodeId !== "string"
  ) {
    throw new Error("Interaction targetNodeId must be a node id or null.");
  }
  if (
    input.targetVariantId !== undefined &&
    input.targetVariantId !== null &&
    typeof input.targetVariantId !== "string"
  ) {
    throw new Error("Interaction targetVariantId must be a variant id or null.");
  }
  if (input.conditions !== undefined) {
    if (!Array.isArray(input.conditions)) {
      throw new Error("Interaction conditions must be an array.");
    }
    validateConditions(input.conditions);
  }
  if (input.scrollSpeed !== undefined && input.scrollSpeed !== null) {
    if (
      typeof input.scrollSpeed !== "number" ||
      !Number.isFinite(input.scrollSpeed) ||
      Math.abs(input.scrollSpeed) > 5
    ) {
      throw new Error(
        `Interaction scrollSpeed must be a finite number from -5 to 5, received ${String(input.scrollSpeed)}.`,
      );
    }
  }
}

/**
 * Show overlay needs an existing page-root overlay. Close overlay may name one,
 * or omit it to close the overlay that contains the trigger.
 */
function validateSetVariantTarget(
  draft: Draft<Project>,
  location: NodeLocation,
  input: Partial<Pick<Interaction, "effect" | "targetNodeId" | "targetVariantId">>,
): void {
  if (input.effect !== "set-variant") return;
  if (!input.targetNodeId) {
    throw new Error("A Set variant effect needs a component instance target.");
  }
  const root = getTargetRoot(draft, location);
  const target = findNodeDraft(root, input.targetNodeId);
  if (!target) {
    throw new Error(`Set variant target "${input.targetNodeId}" was not found.`);
  }
  if (target.type !== "componentInstance") {
    throw new Error(`Node "${input.targetNodeId}" is not a component instance.`);
  }
  const component = draft.components.find((entry) => entry.id === target.componentId);
  if (!component) {
    throw new Error(`Component "${target.componentId}" was not found.`);
  }
  if (!input.targetVariantId) {
    throw new Error("A Set variant effect needs a variant target.");
  }
  if (!component.variants.some((variant) => variant.id === input.targetVariantId)) {
    throw new Error(
      `Variant "${input.targetVariantId}" was not found on component "${component.id}".`,
    );
  }
}

function validateOverlayEffectTarget(
  draft: Draft<Project>,
  location: NodeLocation,
  input: Partial<Pick<Interaction, "effect" | "targetNodeId">>,
): void {
  if (input.effect !== "show-overlay" && input.effect !== "close-overlay") return;
  if (input.targetNodeId === null || input.targetNodeId === undefined) {
    if (input.effect === "show-overlay") {
      throw new Error("A Show overlay effect needs an overlay target.");
    }
    return;
  }
  const root = getTargetRoot(draft, location);
  const target = findNodeDraft(root, input.targetNodeId);
  if (!target) {
    throw new Error(`Overlay target "${input.targetNodeId}" was not found.`);
  }
  if (!target.overlay) {
    throw new Error(`Node "${input.targetNodeId}" is not an overlay.`);
  }
}

function getInteractionOrThrow(node: Draft<SceneNode>, interactionId: string): Draft<Interaction> {
  const interaction = node.interactions?.find((candidate) => candidate.id === interactionId);
  if (!interaction) {
    throw new Error(`Interaction "${interactionId}" was not found on node "${node.id}".`);
  }
  return interaction;
}

/** Adds an effect to a node and returns its id. */
export function addInteraction(
  draft: Draft<Project>,
  location: NodeLocation,
  input: InteractionInput,
): string {
  validateInteraction(input);
  validateOverlayEffectTarget(draft, location, input);
  validateSetVariantTarget(draft, location, input);
  const node = getTargetNodeOrThrow(draft, location, location.nodeId);

  if (!node.interactions) node.interactions = [];
  const interactions = node.interactions;

  let id = input.id;
  if (id !== undefined) {
    if (interactions.some((candidate) => candidate.id === id)) {
      throw new Error(`Interaction id "${id}" is already used on node "${node.id}".`);
    }
  } else {
    do {
      id = createId("interaction");
    } while (interactions.some((candidate) => candidate.id === id));
  }

  const { id: _ignored, ...fields } = input;
  if (fields.easing === "cubic-bezier" && fields.customEasing === undefined) {
    fields.customEasing = [...DEFAULT_CUBIC_BEZIER];
  }
  if (fields.conditions !== undefined) fields.conditions = cloneConditions(fields.conditions);
  interactions.push({ id, ...fields });
  return id;
}

/** Applies a validated patch to an existing effect. */
export function updateInteraction(
  draft: Draft<Project>,
  location: NodeLocation,
  interactionId: string,
  patch: Partial<Omit<Interaction, "id">>,
): void {
  const node = getTargetNodeOrThrow(draft, location, location.nodeId);
  const interaction = getInteractionOrThrow(node, interactionId);
  validateInteraction(patch);
  validateOverlayEffectTarget(draft, location, {
    effect: patch.effect ?? interaction.effect,
    targetNodeId:
      patch.targetNodeId !== undefined ? patch.targetNodeId : interaction.targetNodeId,
  });
  validateSetVariantTarget(draft, location, {
    effect: patch.effect ?? interaction.effect,
    targetNodeId:
      patch.targetNodeId !== undefined ? patch.targetNodeId : interaction.targetNodeId,
    targetVariantId:
      patch.targetVariantId !== undefined
        ? patch.targetVariantId
        : interaction.targetVariantId,
  });

  if (patch.trigger !== undefined) interaction.trigger = patch.trigger;
  if (patch.effect !== undefined) interaction.effect = patch.effect;
  if (patch.direction !== undefined) interaction.direction = patch.direction;
  if (patch.targetNodeId !== undefined) {
    if (patch.targetNodeId === null) delete interaction.targetNodeId;
    else interaction.targetNodeId = patch.targetNodeId;
  }
  if (patch.targetVariantId !== undefined) {
    if (patch.targetVariantId === null) delete interaction.targetVariantId;
    else interaction.targetVariantId = patch.targetVariantId;
  }
  if (patch.duration !== undefined) interaction.duration = patch.duration;
  if (patch.delay !== undefined) interaction.delay = patch.delay;
  if (patch.scrollSpeed !== undefined) interaction.scrollSpeed = patch.scrollSpeed;
  if (patch.easing !== undefined) interaction.easing = patch.easing;
  if (patch.customEasing !== undefined) interaction.customEasing = patch.customEasing;
  if (patch.conditions !== undefined) {
    const conditions = cloneConditions(patch.conditions);
    if (conditions && conditions.length > 0) interaction.conditions = conditions;
    else delete interaction.conditions;
  }
  if (patch.easing === "cubic-bezier" && interaction.customEasing == null) {
    interaction.customEasing = [...DEFAULT_CUBIC_BEZIER];
  }
}

/** Removes an effect from a node. */
export function removeInteraction(
  draft: Draft<Project>,
  location: NodeLocation,
  interactionId: string,
): void {
  const node = getTargetNodeOrThrow(draft, location, location.nodeId);
  const index = node.interactions?.findIndex((candidate) => candidate.id === interactionId) ?? -1;
  if (!node.interactions || index === -1) {
    throw new Error(`Interaction "${interactionId}" was not found on node "${node.id}".`);
  }
  node.interactions.splice(index, 1);
}

/* ---------------------------------------------------------------- components */

const BOX_PROP_KEYS = ["layout", "size", "position", "style"] as const;

/** Copies only the four BoxProps fields that exist on a node's props. */
function pickBoxFields(source: object): Partial<BoxProps> {
  const out: Record<string, unknown> = {};
  for (const key of BOX_PROP_KEYS) {
    const value = (source as Record<string, unknown>)[key];
    if (value !== undefined) out[key] = structuredClone(value);
  }
  return out as Partial<BoxProps>;
}

/** A box-only copy of a node's responsive value, stripping text/image props. */
function boxOnlyResponsive(source: {
  base: object;
  overrides: Record<string, object | undefined>;
}): Responsive<BoxProps> {
  const overrides: Record<BreakpointId, DeepPartial<BoxProps>> = {};
  for (const [breakpointId, override] of Object.entries(source.overrides)) {
    if (override === undefined) continue;
    overrides[breakpointId] = pickBoxFields(override) as DeepPartial<BoxProps>;
  }
  return {
    base: pickBoxFields(source.base) as BoxProps,
    overrides,
  };
}

/** Resets a variant root's position to the origin at every breakpoint. */
function resetPosition(node: SceneNode): void {
  node.responsive.base.position = { ...node.responsive.base.position, x: 0, y: 0 };
  for (const override of Object.values(node.responsive.overrides)) {
    if (override.position !== undefined) {
      override.position = { ...override.position, x: 0, y: 0 };
    }
  }
}

function uniqueVariantName(
  component: { variants: Array<{ name: string }> },
  requested?: string,
): string {
  const taken = (candidate: string): boolean =>
    component.variants.some((variant) => variant.name === candidate);
  const trimmed = requested?.trim();
  if (trimmed !== undefined && trimmed.length > 0) {
    if (!taken(trimmed)) return trimmed;
    let suffix = 2;
    while (taken(`${trimmed} ${suffix}`)) suffix += 1;
    return `${trimmed} ${suffix}`;
  }

  let suffix = component.variants.length + 1;
  while (taken(`Variant ${suffix}`)) suffix += 1;
  return `Variant ${suffix}`;
}

export function createComponentFromNode(
  draft: Draft<Project>,
  options: SceneTarget & { nodeId: NodeId; name?: string },
): { componentId: ComponentId; variantId: VariantId; instanceId: NodeId } {
  const root = getTargetRoot(draft, options);
  const node = findNodeDraft(root, options.nodeId);
  if (!node) {
    throw new Error(
      `Node "${options.nodeId}" was not found in ${describeTarget(draft, options)}.`,
    );
  }
  if (node.id === root.id) {
    throw new Error(
      `Cannot create a component from the ${describeRootNode(options)} node "${options.nodeId}".`,
    );
  }

  const parent = findParentDraft(root, options.nodeId);
  if (!parent) {
    throw new Error(`Cannot create a component from node "${options.nodeId}": it has no parent.`);
  }
  const index = parent.children.findIndex((child) => child.id === options.nodeId);
  if (index === -1) throw new Error(`Node "${options.nodeId}" is not a child of its parent.`);

  const original = detachNode(node);
  const componentName = options.name?.trim() || original.name || "Component";

  const clone = cloneWithFreshIds(original);
  let variantRoot: FrameNode;
  if (clone.type === "frame") {
    resetPosition(clone);
    variantRoot = clone;
  } else {
    // Text, images and other leaves become the child of a hug-sized wrapper.
    resetPosition(clone);
    variantRoot = createFrame({
      name: componentName,
      props: {
        layout: { mode: "none" },
        size: { width: { mode: "hug" }, height: { mode: "hug" } },
        style: { fill: null },
      },
      children: [clone],
    });
  }

  const component = createComponentDefinition({ name: componentName, root: variantRoot });
  draft.components.push(castDraft(component));

  const instance: ComponentInstanceNode = {
    id: createId("node"),
    type: "componentInstance",
    name: componentName,
    visible: original.visible,
    locked: original.locked,
    responsive: boxOnlyResponsive(original.responsive),
    componentId: component.id,
    variantId: component.defaultVariantId,
    componentSignature: componentSignature(component),
    propertyValues: {},
  };
  parent.children[index] = castDraft(instance);

  return {
    componentId: component.id,
    variantId: component.defaultVariantId,
    instanceId: instance.id,
  };
}

export function insertComponentInstance(
  draft: Draft<Project>,
  options: {
    target: SceneTarget;
    parentId: NodeId;
    componentId: ComponentId;
    variantId?: VariantId;
    index?: number;
    position?: { x: number; y: number };
  },
): NodeId {
  if (options.target.componentId === options.componentId) {
    throw new Error(`Cannot insert component "${options.componentId}" into itself.`);
  }
  const { component, variant } = resolveVariantOrThrow(
    draft,
    options.componentId,
    options.variantId,
  );
  const base = structuredClone(unwrapDraft(variant.root.responsive.base));

  const instance: ComponentInstanceNode = {
    id: createId("node"),
    type: "componentInstance",
    name: component.name,
    visible: true,
    locked: false,
    responsive: createResponsive({
      ...base,
      position: options.position ? { ...options.position } : { x: 0, y: 0 },
    }),
    componentId: component.id,
    variantId: variant.id,
    componentSignature: componentSignature(component),
    propertyValues: {},
  };

  insertNode(draft, {
    ...options.target,
    parentId: options.parentId,
    node: instance,
    index: options.index,
  });
  return instance.id;
}

export function addComponentVariant(
  draft: Draft<Project>,
  options: { componentId: ComponentId; name?: string; fromVariantId?: VariantId },
): VariantId {
  const component = getComponentOrThrow(draft, options.componentId);
  if (component.variants.length === 0) {
    throw new Error(`Component "${options.componentId}" has no variants.`);
  }

  const source =
    options.fromVariantId !== undefined
      ? component.variants.find((variant) => variant.id === options.fromVariantId)
      : (component.variants.find((variant) => variant.id === component.defaultVariantId) ??
        component.variants[0]);
  if (!source) {
    throw new Error(
      `Variant "${options.fromVariantId}" was not found in component "${options.componentId}".`,
    );
  }

  const variant: ComponentVariant = {
    id: createId("variant"),
    name: uniqueVariantName(component, options.name),
    // Variants share node ids with the source variant: corresponding layers keep
    // their identity across variants so component-wide bindings resolve in all
    // of them. The variant itself gets a fresh id.
    root: structuredClone(detachNode(source.root) as FrameNode),
    ...(source.propertyDefaults
      ? { propertyDefaults: { ...source.propertyDefaults } }
      : {}),
  };
  component.variants.push(castDraft(variant));
  return variant.id;
}

export function renameComponentVariant(
  draft: Draft<Project>,
  options: { componentId: ComponentId; variantId: VariantId; name: string },
): void {
  const component = getComponentOrThrow(draft, options.componentId);
  const trimmed = options.name.trim();
  if (trimmed.length === 0) throw new Error("Variant name cannot be empty.");

  const variant = component.variants.find((candidate) => candidate.id === options.variantId);
  if (!variant) {
    throw new Error(
      `Variant "${options.variantId}" was not found in component "${options.componentId}".`,
    );
  }
  if (
    component.variants.some(
      (candidate) => candidate.id !== options.variantId && candidate.name === trimmed,
    )
  ) {
    throw new Error(
      `A variant named "${trimmed}" already exists in component "${options.componentId}".`,
    );
  }
  variant.name = trimmed;
}

export function setComponentDefaultVariant(
  draft: Draft<Project>,
  options: { componentId: ComponentId; variantId: VariantId },
): void {
  const component = getComponentOrThrow(draft, options.componentId);
  if (!component.variants.some((variant) => variant.id === options.variantId)) {
    throw new Error(
      `Variant "${options.variantId}" was not found in component "${options.componentId}".`,
    );
  }
  component.defaultVariantId = options.variantId;
}

export function deleteComponentVariant(
  draft: Draft<Project>,
  options: { componentId: ComponentId; variantId: VariantId },
): void {
  const component = getComponentOrThrow(draft, options.componentId);
  if (component.variants.length <= 1) {
    throw new Error(`Cannot delete the last variant of component "${options.componentId}".`);
  }
  const index = component.variants.findIndex((variant) => variant.id === options.variantId);
  if (index === -1) {
    throw new Error(
      `Variant "${options.variantId}" was not found in component "${options.componentId}".`,
    );
  }

  const [removed] = component.variants.splice(index, 1);
  if (removed && component.defaultVariantId === removed.id) {
    component.defaultVariantId = component.variants[0]!.id;
  }
}

export function renameComponent(
  draft: Draft<Project>,
  options: { componentId: ComponentId; name: string },
): void {
  const trimmed = options.name.trim();
  if (trimmed.length === 0) throw new Error("Component name cannot be empty.");
  getComponentOrThrow(draft, options.componentId).name = trimmed;
}

/** Every instance of a component in the project, including inside slot content. */
function componentInstancesDraft(
  draft: Draft<Project>,
  componentId: ComponentId,
): ComponentInstanceNode[] {
  const instances: ComponentInstanceNode[] = [];
  for (const page of draft.pages) {
    instances.push(...(findComponentInstances(page, componentId) as ComponentInstanceNode[]));
  }
  for (const component of draft.components) {
    for (const variant of component.variants) {
      instances.push(
        ...(findComponentInstances(variant.root, componentId) as ComponentInstanceNode[]),
      );
    }
  }
  return instances;
}

const UNSAFE_SLOT_NAMES = new Set(["__proto__", "prototype", "constructor"]);

function validateSlotName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) throw new Error("Slot name cannot be empty.");
  if (UNSAFE_SLOT_NAMES.has(trimmed)) {
    throw new Error(`"${trimmed}" is not a valid slot name.`);
  }
  return trimmed;
}

/**
 * True when another slot frame in the same variant root already uses `name`.
 * Different variants may declare the same slot name: that is how one slot is
 * shared by a multi-variant component.
 */
function slotNameTakenInRoot(
  root: Draft<SceneNode>,
  name: string,
  except?: NodeId,
): boolean {
  let found = false;
  const visit = (node: Draft<SceneNode>): void => {
    if (found || node.type !== "frame") return;
    if (node.slotName === name && node.id !== except) {
      found = true;
      return;
    }
    for (const child of node.children) visit(child);
  };
  visit(root);
  return found;
}

/**
 * Marks a frame inside a component as a named slot, or clears the mark. Slot
 * names are unique within the component across all variants. Clearing the last
 * frame with a name drops that slot's per-instance content; if another variant
 * still declares the slot, instance content survives.
 */
export function setNodeSlot(
  draft: Draft<Project>,
  location: NodeLocation,
  slotName: string | null,
): void {
  if (isPageTarget(location)) {
    throw new Error("Slots live inside components; a page frame cannot be a slot.");
  }
  const root = getTargetRoot(draft, location);
  const node = findNodeDraft(root, location.nodeId);
  if (!node) {
    throw new Error(`Node "${location.nodeId}" was not found in the component.`);
  }
  if (node.type !== "frame") {
    throw new Error(`Node "${location.nodeId}" is a ${node.type}; slots must be frames.`);
  }
  if (findSlotHostDraft(root, location.nodeId)) {
    throw new Error("Slot content cannot itself become a slot.");
  }
  const component = getComponentOrThrow(draft, location.componentId);

  if (slotName === null) {
    const previous = node.slotName ?? null;
    node.slotName = null;
    if (previous && !componentSlotNames(component).includes(previous)) {
      for (const instance of componentInstancesDraft(draft, component.id)) {
        if (!instance.slotContents) continue;
        delete instance.slotContents[previous];
        if (Object.keys(instance.slotContents).length === 0) {
          instance.slotContents = undefined;
        }
      }
    }
    return;
  }

  const trimmed = validateSlotName(slotName);
  if (slotNameTakenInRoot(root, trimmed, node.id)) {
    throw new Error(`A slot named "${trimmed}" already exists in this variant.`);
  }
  node.slotName = trimmed;
}

/**
 * Renames a slot across every variant that declares it and migrates each
 * instance's content key, so existing slot content survives the rename.
 */
export function renameComponentSlot(
  draft: Draft<Project>,
  options: { componentId: ComponentId; nodeId: NodeId; name: string },
): void {
  const component = getComponentOrThrow(draft, options.componentId);
  const trimmed = validateSlotName(options.name);

  let source: Draft<FrameNode> | null = null;
  for (const variant of component.variants) {
    const node = findNodeDraft(variant.root, options.nodeId);
    if (node && node.type === "frame" && node.slotName) {
      source = node;
      break;
    }
  }
  if (!source || !source.slotName) {
    throw new Error(`Node "${options.nodeId}" is not a slot in this component.`);
  }
  const previous = source.slotName;
  if (previous === trimmed) return;

  for (const variant of component.variants) {
    const hasPrevious = slotNameTakenInRoot(variant.root, previous);
    if (hasPrevious && slotNameTakenInRoot(variant.root, trimmed)) {
      throw new Error(`A slot named "${trimmed}" already exists in this variant.`);
    }
  }

  for (const variant of component.variants) {
    const rename = (node: Draft<SceneNode>): void => {
      if (node.type !== "frame") return;
      if (node.slotName === previous) node.slotName = trimmed;
      for (const child of node.children) rename(child);
    };
    rename(variant.root);
  }

  for (const instance of componentInstancesDraft(draft, component.id)) {
    if (!instance.slotContents || !(previous in instance.slotContents)) continue;
    const content = instance.slotContents[previous]!;
    delete instance.slotContents[previous];
    instance.slotContents[trimmed] = content;
  }
}

function instanceWithSlotOrThrow(
  draft: Draft<Project>,
  location: NodeLocation,
  slotName: string,
): Draft<ComponentInstanceNode> {
  const root = getTargetRoot(draft, location);
  const node = findNodeDraft(root, location.nodeId);
  if (!node) {
    throw new Error(`Node "${location.nodeId}" was not found.`);
  }
  if (node.type !== "componentInstance") {
    throw new Error(`Node "${location.nodeId}" is a ${node.type}; expected a component instance.`);
  }
  const component = getComponentOrThrow(draft, node.componentId);
  if (!componentSlotNames(component).includes(slotName)) {
    throw new Error(`Component "${component.name}" has no slot named "${slotName}".`);
  }
  return node;
}

/**
 * Replaces an instance's content for one slot. `null` removes the override and
 * restores the master slot's default children.
 */
export function setInstanceSlotContent(
  draft: Draft<Project>,
  location: NodeLocation,
  slotName: string,
  children: SceneNode[] | null,
): void {
  const node = instanceWithSlotOrThrow(draft, location, slotName);
  if (children === null) {
    if (!node.slotContents) return;
    delete node.slotContents[slotName];
    if (Object.keys(node.slotContents).length === 0) node.slotContents = undefined;
    return;
  }
  node.slotContents = node.slotContents ?? {};
  node.slotContents[slotName] = castDraft(children) as Draft<SceneNode[]>;
}

/**
 * Moves existing layers from anywhere in the scene into an instance slot. The
 * nodes keep their ids and styles; the caller normalizes positions if needed.
 */
export function moveNodesToInstanceSlot(
  draft: Draft<Project>,
  location: NodeLocation,
  slotName: string,
  nodeIds: NodeId[],
): void {
  const instance = instanceWithSlotOrThrow(draft, location, slotName);
  const root = getTargetRoot(draft, location);
  const unique = [...new Set(nodeIds)];
  if (unique.length === 0) return;

  const moving: Draft<SceneNode>[] = [];
  for (const nodeId of unique) {
    if (nodeId === root.id) {
      throw new Error(`Cannot move the ${describeRootNode(location)} into a slot.`);
    }
    const node = findNodeDraft(root, nodeId);
    if (!node) {
      throw new Error(`Node "${nodeId}" was not found in the scene.`);
    }
    if (node.id === instance.id || subtreeContains(node, instance.id)) {
      throw new Error("Cannot move an instance or its ancestor into its own slot.");
    }
    if (unique.some((other) => other !== nodeId && subtreeContains(node, other))) {
      throw new Error("Cannot move a layer and one of its descendants into a slot together.");
    }
    moving.push(node);
  }

  for (const nodeId of unique) {
    const parent = findParentDraft(root, nodeId);
    if (parent) {
      const index = parent.children.findIndex((child) => child.id === nodeId);
      if (index === -1) throw new Error(`Node "${nodeId}" is not a child of its parent.`);
      parent.children.splice(index, 1);
      continue;
    }
    const host = findSlotHostDraft(root, nodeId);
    if (!host) throw new Error(`Cannot move node "${nodeId}": it has no parent.`);
    const slotIndex = host.children.findIndex((child) => child.id === nodeId);
    if (slotIndex === -1) {
      throw new Error(`Node "${nodeId}" is not a child of its parent.`);
    }
    host.children.splice(slotIndex, 1);
  }

  instance.slotContents = instance.slotContents ?? {};
  const current = instance.slotContents[slotName] ?? [];
  instance.slotContents[slotName] = [...current, ...castDraft(moving)];
}

/** Appends one layer to an instance slot, starting from empty content. */
export function appendInstanceSlotContent(
  draft: Draft<Project>,
  location: NodeLocation,
  slotName: string,
  node: SceneNode,
): NodeId {
  const instance = instanceWithSlotOrThrow(draft, location, slotName);
  instance.slotContents = instance.slotContents ?? {};
  const children = instance.slotContents[slotName] ?? [];
  instance.slotContents[slotName] = [...children, castDraft(detachNode(node))];
  return node.id;
}

/** Removes one top-level layer from an instance slot. */
export function removeInstanceSlotContent(
  draft: Draft<Project>,
  location: NodeLocation,
  slotName: string,
  nodeId: NodeId,
): void {
  const instance = instanceWithSlotOrThrow(draft, location, slotName);
  const children = instance.slotContents?.[slotName];
  if (!children) return;
  const index = children.findIndex((child) => child.id === nodeId);
  if (index === -1) {
    throw new Error(`Node "${nodeId}" is not content of slot "${slotName}".`);
  }
  children.splice(index, 1);
}

export function deleteComponent(
  draft: Draft<Project>,
  options: { componentId: ComponentId },
): void {
  const index = draft.components.findIndex((component) => component.id === options.componentId);
  if (index === -1) throw new Error(`Component "${options.componentId}" was not found.`);
  const component = draft.components[index]!;

  // Instances inside this component's own variants disappear with it; every
  // page and every other component must be free of references.
  const references: ComponentInstanceNode[] = [];
  for (const page of draft.pages) {
    references.push(...findComponentInstances(page, options.componentId));
  }
  for (const other of draft.components) {
    if (other.id === options.componentId) continue;
    for (const variant of other.variants) {
      references.push(...findComponentInstances(variant.root, options.componentId));
    }
  }

  if (references.length > 0) {
    throw new Error(
      `Cannot delete component "${component.name}": ${references.length} instance(s) still reference it.`,
    );
  }
  draft.components.splice(index, 1);
}

export function setInstanceVariant(
  draft: Draft<Project>,
  location: NodeLocation,
  variantId: VariantId,
): void {
  const node = getTargetNodeOrThrow(draft, location, location.nodeId);
  if (node.type !== "componentInstance") {
    throw new Error(`Node "${location.nodeId}" is a ${node.type}; expected a component instance.`);
  }
  const component = getComponentOrThrow(draft, node.componentId);
  if (!component.variants.some((variant) => variant.id === variantId)) {
    throw new Error(`Variant "${variantId}" was not found in component "${node.componentId}".`);
  }
  node.variantId = variantId;
}

/**
 * Replaces an instance's component while keeping its box, responsive values
 * and style overrides. Property values are cleared for the new component.
 */
export function replaceComponentInstance(
  draft: Draft<Project>,
  location: NodeLocation,
  componentId: ComponentId,
  variantId?: VariantId,
): void {
  const node = getTargetNodeOrThrow(draft, location, location.nodeId);
  if (node.type !== "componentInstance") {
    throw new Error(`Node "${location.nodeId}" is a ${node.type}; expected a component instance.`);
  }
  const { component, variant } = resolveVariantOrThrow(draft, componentId, variantId);
  if (node.componentId === componentId) {
    if (variantId !== undefined) node.variantId = variant.id;
    return;
  }
  node.componentId = component.id;
  node.variantId = variant.id;
  node.componentSignature = componentSignature(component);
  node.propertyValues = {};
  // Slot content is authored against the old master's slot names.
  node.slotContents = undefined;
  node.name = component.name;
}

/** Marks an instance as synced with its component master. */
export function syncComponentInstance(draft: Draft<Project>, location: NodeLocation): void {
  const node = getTargetNodeOrThrow(draft, location, location.nodeId);
  if (node.type !== "componentInstance") {
    throw new Error(`Node "${location.nodeId}" is a ${node.type}; expected a component instance.`);
  }
  const component = getComponentOrThrow(draft, node.componentId);
  node.componentSignature = componentSignature(component);
}

export function setInstancePropertyValue(
  draft: Draft<Project>,
  location: NodeLocation,
  propertyId: PropertyId,
  value: ComponentPropertyValue,
): void {
  const node = getTargetNodeOrThrow(draft, location, location.nodeId);
  if (node.type !== "componentInstance") {
    throw new Error(`Node "${location.nodeId}" is a ${node.type}; expected a component instance.`);
  }
  const component = getComponentOrThrow(draft, node.componentId);
  if (!component.properties.some((property) => property.id === propertyId)) {
    throw new Error(`Property "${propertyId}" was not found on component "${node.componentId}".`);
  }
  node.propertyValues[propertyId] = value;
}

/** Clears an instance override so the component property default applies again. */
export function removeInstancePropertyValue(
  draft: Draft<Project>,
  location: NodeLocation,
  propertyId: PropertyId,
): void {
  const node = getTargetNodeOrThrow(draft, location, location.nodeId);
  if (node.type !== "componentInstance") {
    throw new Error(`Node "${location.nodeId}" is a ${node.type}; expected a component instance.`);
  }
  delete node.propertyValues[propertyId];
}

/** Sets or clears one variant's sparse default for a component property. */
export function setVariantPropertyDefault(
  draft: Draft<Project>,
  options: {
    componentId: ComponentId;
    variantId: VariantId;
    propertyId: PropertyId;
    value: ComponentPropertyValue | null;
  },
): void {
  const component = getComponentOrThrow(draft, options.componentId);
  if (!component.properties.some((property) => property.id === options.propertyId)) {
    throw new Error(
      `Property "${options.propertyId}" was not found on component "${options.componentId}".`,
    );
  }
  const variant = component.variants.find((candidate) => candidate.id === options.variantId);
  if (!variant) {
    throw new Error(
      `Variant "${options.variantId}" was not found in component "${options.componentId}".`,
    );
  }
  if (options.value === null) {
    if (variant.propertyDefaults === undefined) return;
    delete variant.propertyDefaults[options.propertyId];
    if (Object.keys(variant.propertyDefaults).length === 0) delete variant.propertyDefaults;
    return;
  }
  variant.propertyDefaults = {
    ...(variant.propertyDefaults ?? {}),
    [options.propertyId]: options.value,
  };
}

export function addComponentProperty(
  draft: Draft<Project>,
  options: { componentId: ComponentId; property: ComponentPropertyInput },
): PropertyId {
  const component = getComponentOrThrow(draft, options.componentId);
  const name = options.property.name.trim();
  if (name.length === 0) throw new Error("Component property name cannot be empty.");
  if (component.properties.some((property) => property.name === name)) {
    throw new Error(
      `A component property named "${name}" already exists in component "${options.componentId}".`,
    );
  }

  const id = options.property.id ?? createId("prop");
  if (component.properties.some((property) => property.id === id)) {
    throw new Error(
      `Component property id "${id}" is already used in component "${options.componentId}".`,
    );
  }

  const property = { ...options.property, id, name } as ComponentProperty;
  component.properties.push(castDraft(property));
  return id;
}

export function removeComponentProperty(
  draft: Draft<Project>,
  options: { componentId: ComponentId; propertyId: PropertyId },
): void {
  const component = getComponentOrThrow(draft, options.componentId);
  const index = component.properties.findIndex((property) => property.id === options.propertyId);
  if (index === -1) {
    throw new Error(
      `Property "${options.propertyId}" was not found on component "${options.componentId}".`,
    );
  }
  component.properties.splice(index, 1);

  for (let i = component.bindings.length - 1; i >= 0; i -= 1) {
    if (component.bindings[i]!.propertyId === options.propertyId) {
      component.bindings.splice(i, 1);
    }
  }

  // Per-variant defaults for a removed property disappear with it.
  for (const variant of component.variants) {
    if (variant.propertyDefaults === undefined) continue;
    delete variant.propertyDefaults[options.propertyId];
    if (Object.keys(variant.propertyDefaults).length === 0) {
      delete variant.propertyDefaults;
    }
  }

  // Remove the stale value from every instance in the project.
  for (const instance of findComponentInstances(draft, options.componentId)) {
    delete instance.propertyValues[options.propertyId];
  }
}

export function setComponentBinding(
  draft: Draft<Project>,
  options: { componentId: ComponentId; binding: PropertyBinding },
): void {
  const component = getComponentOrThrow(draft, options.componentId);
  if (!component.properties.some((property) => property.id === options.binding.propertyId)) {
    throw new Error(
      `Property "${options.binding.propertyId}" was not found on component "${options.componentId}".`,
    );
  }

  // Bindings are component-wide, unlike Framer's per-variant bindings, so the
  // node must exist in every variant.
  for (const variant of component.variants) {
    if (!findNodeDraft(variant.root, options.binding.nodeId)) {
      throw new Error(
        `Cannot bind property "${options.binding.propertyId}" to node "${options.binding.nodeId}": ` +
          `the node was not found in variant "${variant.id}" of component "${options.componentId}".`,
      );
    }
  }

  const index = component.bindings.findIndex(
    (binding) => binding.propertyId === options.binding.propertyId,
  );
  if (index === -1) {
    component.bindings.push(castDraft({ ...options.binding }));
  } else {
    component.bindings[index] = castDraft({ ...options.binding });
  }
}

/* --------------------------------------------------------- code components */

function codeComponentOrThrow(
  project: Draft<Project>,
  codeComponentId: CodeComponentId,
): Draft<CodeComponent> {
  const definition = project.codeComponents.find(
    (candidate) => candidate.id === codeComponentId,
  );
  if (!definition) {
    throw new Error(`Code component "${codeComponentId}" was not found.`);
  }
  return definition;
}

export interface AddCodeComponentOptions {
  id?: CodeComponentId;
  name?: string;
  source?: string;
  controls?: CodePropertyControl[];
  defaultProps?: Record<string, CodeComponentPropValue>;
}

export function addCodeComponent(
  draft: Draft<Project>,
  options: AddCodeComponentOptions = {},
): CodeComponentId {
  const name = (options.name ?? "Code Component").trim();
  if (name.length === 0) throw new Error("Code component name cannot be empty.");
  if (draft.codeComponents.some((definition) => definition.name === name)) {
    throw new Error(`A code component named "${name}" already exists.`);
  }
  const id = options.id ?? createId("code");
  if (draft.codeComponents.some((definition) => definition.id === id)) {
    throw new Error(`Code component id "${id}" is already used.`);
  }
  const definition: CodeComponent = {
    id,
    name,
    source: options.source ?? DEFAULT_CODE_COMPONENT_SOURCE,
    ...(options.controls ? { controls: options.controls } : {}),
    ...(options.defaultProps ? { defaultProps: options.defaultProps } : {}),
  };
  draft.codeComponents.push(castDraft(definition));
  return id;
}

export interface UpdateCodeComponentOptions {
  name?: string;
  source?: string;
  controls?: CodePropertyControl[];
  defaultProps?: Record<string, CodeComponentPropValue>;
}

export function updateCodeComponent(
  draft: Draft<Project>,
  codeComponentId: CodeComponentId,
  options: UpdateCodeComponentOptions,
): void {
  const definition = codeComponentOrThrow(draft, codeComponentId);
  if (options.name !== undefined) {
    const name = options.name.trim();
    if (name.length === 0) throw new Error("Code component name cannot be empty.");
    if (
      draft.codeComponents.some(
        (candidate) => candidate.id !== codeComponentId && candidate.name === name,
      )
    ) {
      throw new Error(`A code component named "${name}" already exists.`);
    }
    definition.name = name;
  }
  if (options.source !== undefined) definition.source = options.source;
  if (options.controls !== undefined) definition.controls = castDraft(options.controls);
  if (options.defaultProps !== undefined) {
    definition.defaultProps = castDraft(options.defaultProps);
  }
}

export function removeCodeComponent(
  draft: Draft<Project>,
  codeComponentId: CodeComponentId,
): void {
  const index = draft.codeComponents.findIndex(
    (definition) => definition.id === codeComponentId,
  );
  if (index === -1) throw new Error(`Code component "${codeComponentId}" was not found.`);
  const definition = draft.codeComponents[index]!;
  const references = findCodeComponentNodes(draft, codeComponentId);
  if (references.length > 0) {
    throw new Error(
      `Cannot delete code component "${definition.name}": ${references.length} layer(s) still reference it.`,
    );
  }
  draft.codeComponents.splice(index, 1);
}

export function insertCodeComponentNode(
  draft: Draft<Project>,
  options: {
    pageId: PageId;
    parentId: NodeId;
    codeComponentId: CodeComponentId;
    index?: number;
    position?: { x: number; y: number };
  },
): NodeId {
  const definition = codeComponentOrThrow(draft, options.codeComponentId);
  const node = createCodeComponentNode({
    codeComponentId: definition.id,
    name: definition.name,
    ...(options.position ? { props: { position: options.position } } : {}),
  });
  insertNode(draft, {
    pageId: options.pageId,
    parentId: options.parentId,
    node,
    ...(options.index === undefined ? {} : { index: options.index }),
  });
  return node.id;
}

export function setCodeComponentPropertyValue(
  draft: Draft<Project>,
  location: NodeLocation,
  name: string,
  value: CodeComponentPropValue,
): void {
  const node = getTargetNodeOrThrow(draft, location, location.nodeId);
  if (node.type !== "codeComponent") {
    throw new Error(`Node "${location.nodeId}" is a ${node.type}; expected a code component.`);
  }
  const key = name.trim();
  if (key.length === 0) throw new Error("Code component property name cannot be empty.");
  node.propertyValues[key] = value;
}

export function removeCodeComponentPropertyValue(
  draft: Draft<Project>,
  location: NodeLocation,
  name: string,
): void {
  const node = getTargetNodeOrThrow(draft, location, location.nodeId);
  if (node.type !== "codeComponent") {
    throw new Error(`Node "${location.nodeId}" is a ${node.type}; expected a code component.`);
  }
  delete node.propertyValues[name];
}

/* ---------------------------------------------------------------------- cms */

const COLLECTION_FIELD_TYPES: ReadonlyArray<CollectionFieldType> = [
  "text",
  "richText",
  "image",
  "number",
  "boolean",
  "date",
  "link",
  "color",
  "option",
  "reference",
];

function collectionOrThrow(
  project: Draft<Project>,
  collectionId: CollectionId,
): Draft<Collection> {
  const collection = project.collections.find((candidate) => candidate.id === collectionId);
  if (!collection) throw new Error(`Collection "${collectionId}" was not found.`);
  return collection;
}

function collectionFieldOrThrow(
  collection: Draft<Collection>,
  fieldId: CollectionFieldId,
): Draft<CollectionField> {
  const field = collection.fields.find((candidate) => candidate.id === fieldId);
  if (!field) {
    throw new Error(`Field "${fieldId}" was not found in collection "${collection.id}".`);
  }
  return field;
}

function assertCollectionFieldType(type: string): asserts type is CollectionFieldType {
  if (!COLLECTION_FIELD_TYPES.includes(type as CollectionFieldType)) {
    throw new Error(`Unknown collection field type "${type}".`);
  }
}

function assertUniqueFieldName(
  collection: Draft<Collection>,
  name: string,
  exceptId?: CollectionFieldId,
): void {
  if (
    collection.fields.some(
      (field) => field.id !== exceptId && field.name.toLowerCase() === name.toLowerCase(),
    )
  ) {
    throw new Error(`A field named "${name}" already exists in collection "${collection.name}".`);
  }
}

function assertValueForField(
  field: Draft<CollectionField>,
  value: CollectionValue,
): void {
  if (value === null) return;
  if (field.type === "number" && typeof value !== "number") {
    throw new Error(`Field "${field.name}" expects a number.`);
  }
  if (field.type === "boolean" && typeof value !== "boolean") {
    throw new Error(`Field "${field.name}" expects a boolean.`);
  }
  if (field.type !== "number" && field.type !== "boolean" && typeof value !== "string") {
    throw new Error(`Field "${field.name}" expects text.`);
  }
  if (field.type === "option" && field.options && field.options.length > 0) {
    if (typeof value === "string" && !field.options.includes(value)) {
      throw new Error(`"${value}" is not an option of field "${field.name}".`);
    }
  }
}

export interface AddCollectionOptions {
  id?: CollectionId;
  name?: string;
  fields?: CollectionField[];
}

export function addCollection(
  draft: Draft<Project>,
  options: AddCollectionOptions = {},
): CollectionId {
  const name = (options.name ?? "Collection").trim();
  if (name.length === 0) throw new Error("Collection name cannot be empty.");
  if (draft.collections.some((collection) => collection.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`A collection named "${name}" already exists.`);
  }
  if (options.id !== undefined && draft.collections.some((c) => c.id === options.id)) {
    throw new Error(`Collection id "${options.id}" is already used.`);
  }
  const collection = createCollection({
    name,
    ...(options.id === undefined ? {} : { id: options.id }),
    ...(options.fields === undefined ? {} : { fields: options.fields }),
  });
  draft.collections.push(castDraft(collection));
  return collection.id;
}

export function renameCollection(
  draft: Draft<Project>,
  options: { collectionId: CollectionId; name: string },
): void {
  const collection = collectionOrThrow(draft, options.collectionId);
  const name = options.name.trim();
  if (name.length === 0) throw new Error("Collection name cannot be empty.");
  if (
    draft.collections.some(
      (candidate) => candidate.id !== collection.id && candidate.name.toLowerCase() === name.toLowerCase(),
    )
  ) {
    throw new Error(`A collection named "${name}" already exists.`);
  }
  collection.name = name;
}

export function removeCollection(draft: Draft<Project>, collectionId: CollectionId): void {
  const index = draft.collections.findIndex((collection) => collection.id === collectionId);
  if (index === -1) throw new Error(`Collection "${collectionId}" was not found.`);
  const collection = draft.collections[index]!;
  const pages = draft.pages.filter((page) => page.collectionId === collectionId);
  if (pages.length > 0) {
    throw new Error(
      `Cannot delete collection "${collection.name}": page "${pages[0]!.name}" uses it.`,
    );
  }
  const bindings = findCmsBindingNodes(draft, collectionId);
  if (bindings.length > 0) {
    throw new Error(
      `Cannot delete collection "${collection.name}": ${bindings.length} layer(s) still bind to it.`,
    );
  }
  for (const other of draft.collections) {
    if (other.id === collectionId) continue;
    const referencing = other.fields.find(
      (field) => field.type === "reference" && field.collectionId === collectionId,
    );
    if (referencing) {
      throw new Error(
        `Cannot delete collection "${collection.name}": field "${referencing.name}" in collection "${other.name}" references it.`,
      );
    }
  }
  draft.collections.splice(index, 1);
}

export interface AddCollectionFieldOptions {
  collectionId: CollectionId;
  name: string;
  type: CollectionFieldType;
  options?: string[];
  referenceCollectionId?: CollectionId;
  multiple?: boolean;
}

export function addCollectionField(
  draft: Draft<Project>,
  options: AddCollectionFieldOptions,
): CollectionFieldId {
  const collection = collectionOrThrow(draft, options.collectionId);
  const name = options.name.trim();
  if (name.length === 0) throw new Error("Field name cannot be empty.");
  assertCollectionFieldType(options.type);
  assertUniqueFieldName(collection, name);
  if (options.type === "reference") {
    if (options.referenceCollectionId === undefined) {
      throw new Error("A reference field needs a target collection.");
    }
    if (!draft.collections.some((candidate) => candidate.id === options.referenceCollectionId)) {
      throw new Error(`Collection "${options.referenceCollectionId}" was not found.`);
    }
  }
  const id = createId("field");
  const field: CollectionField = {
    id,
    name,
    type: options.type,
    ...(options.type === "option" ? { options: options.options ?? [] } : {}),
    ...(options.type === "reference"
      ? {
          collectionId: options.referenceCollectionId,
          ...(options.multiple === true ? { multiple: true } : {}),
        }
      : {}),
  };
  collection.fields.push(castDraft(field));
  for (const item of collection.items) item.values[id] = null;
  if (collection.slugFieldId == null && name.toLowerCase() === "slug" && options.type === "text") {
    collection.slugFieldId = id;
  }
  return id;
}

export interface UpdateCollectionFieldOptions {
  collectionId: CollectionId;
  fieldId: CollectionFieldId;
  name?: string;
  type?: CollectionFieldType;
  options?: string[];
  referenceCollectionId?: CollectionId;
  multiple?: boolean;
}

export function updateCollectionField(
  draft: Draft<Project>,
  options: UpdateCollectionFieldOptions,
): void {
  const collection = collectionOrThrow(draft, options.collectionId);
  const field = collectionFieldOrThrow(collection, options.fieldId);
  if (options.name !== undefined) {
    const name = options.name.trim();
    if (name.length === 0) throw new Error("Field name cannot be empty.");
    assertUniqueFieldName(collection, name, field.id);
    field.name = name;
  }
  if (options.type !== undefined) {
    assertCollectionFieldType(options.type);
    if (options.type === "reference" && options.referenceCollectionId === undefined) {
      throw new Error("A reference field needs a target collection.");
    }
    field.type = options.type;
    if (options.type !== "option") delete field.options;
    if (options.type !== "reference") {
      delete field.collectionId;
      delete field.multiple;
    }
  }
  if (options.referenceCollectionId !== undefined) {
    if (field.type !== "reference") {
      throw new Error("Only reference fields have a target collection.");
    }
    if (!draft.collections.some((candidate) => candidate.id === options.referenceCollectionId)) {
      throw new Error(`Collection "${options.referenceCollectionId}" was not found.`);
    }
    field.collectionId = options.referenceCollectionId;
  }
  if (options.options !== undefined && field.type === "option") {
    field.options = [...options.options];
  }
  if (options.multiple !== undefined) {
    if (field.type !== "reference") {
      throw new Error("Only reference fields can allow multiple items.");
    }
    if (options.multiple) field.multiple = true;
    else delete field.multiple;
  }
}

export function removeCollectionField(
  draft: Draft<Project>,
  options: { collectionId: CollectionId; fieldId: CollectionFieldId },
): void {
  const collection = collectionOrThrow(draft, options.collectionId);
  const index = collection.fields.findIndex((field) => field.id === options.fieldId);
  if (index === -1) {
    throw new Error(`Field "${options.fieldId}" was not found in collection "${collection.id}".`);
  }
  collection.fields.splice(index, 1);
  for (const item of collection.items) delete item.values[options.fieldId];
  if (collection.slugFieldId === options.fieldId) collection.slugFieldId = null;

  const clearBinding = (node: Draft<SceneNode>): void => {
    if (
      node.cmsBinding?.collectionId === collection.id &&
      node.cmsBinding.fieldId === options.fieldId
    ) {
      delete node.cmsBinding;
    }
  };
  for (const page of draft.pages) walkDraftNode(page.root, clearBinding);
  for (const component of draft.components) {
    for (const variant of component.variants) walkDraftNode(variant.root, clearBinding);
  }
}

export function addCollectionItem(
  draft: Draft<Project>,
  options: { collectionId: CollectionId; values?: Record<CollectionFieldId, CollectionValue> },
): CollectionItemId {
  const collection = collectionOrThrow(draft, options.collectionId);
  const values: Record<CollectionFieldId, CollectionValue> = {};
  for (const field of collection.fields) {
    const value = options.values?.[field.id] ?? null;
    assertValueForField(field, value);
    values[field.id] = value;
  }
  const item: CollectionItem = {
    id: createId("item"),
    values,
    status: "live",
  };
  collection.items.push(castDraft(item));
  return item.id;
}

export function setCollectionItemValue(
  draft: Draft<Project>,
  options: {
    collectionId: CollectionId;
    itemId: CollectionItemId;
    fieldId: CollectionFieldId;
    value: CollectionValue;
  },
): void {
  const collection = collectionOrThrow(draft, options.collectionId);
  const field = collectionFieldOrThrow(collection, options.fieldId);
  const item = collection.items.find((candidate) => candidate.id === options.itemId);
  if (!item) {
    throw new Error(`Item "${options.itemId}" was not found in collection "${collection.id}".`);
  }
  assertValueForField(field, options.value);
  if (field.type === "reference" && typeof options.value === "string") {
    const target = draft.collections.find(
      (candidate) => candidate.id === field.collectionId,
    );
    const ids = options.value
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id.length > 0);
    if (field.multiple !== true && ids.length > 1) {
      throw new Error(`Field "${field.name}" expects one referenced item.`);
    }
    for (const id of ids) {
      if (!target || !target.items.some((candidate) => candidate.id === id)) {
        throw new Error(`"${id}" is not an item of the referenced collection.`);
      }
    }
  }
  item.values[options.fieldId] = options.value;
}

export function updateCollectionItem(
  draft: Draft<Project>,
  options: {
    collectionId: CollectionId;
    itemId: CollectionItemId;
    values: Record<CollectionFieldId, CollectionValue>;
  },
): void {
  for (const [fieldId, value] of Object.entries(options.values)) {
    setCollectionItemValue(draft, {
      collectionId: options.collectionId,
      itemId: options.itemId,
      fieldId,
      value,
    });
  }
}

export function removeCollectionItem(
  draft: Draft<Project>,
  options: { collectionId: CollectionId; itemId: CollectionItemId },
): void {
  const collection = collectionOrThrow(draft, options.collectionId);
  const index = collection.items.findIndex((item) => item.id === options.itemId);
  if (index === -1) {
    throw new Error(`Item "${options.itemId}" was not found in collection "${collection.id}".`);
  }
  collection.items.splice(index, 1);
  for (const other of draft.collections) {
    for (const field of other.fields) {
      if (field.type !== "reference" || field.collectionId !== collection.id) continue;
      for (const otherItem of other.items) {
        if (field.multiple === true) {
          const ids = String(otherItem.values[field.id] ?? "")
            .split(",")
            .map((id) => id.trim())
            .filter((id) => id.length > 0 && id !== options.itemId);
          otherItem.values[field.id] = ids.length > 0 ? ids.join(",") : null;
        } else if (otherItem.values[field.id] === options.itemId) {
          otherItem.values[field.id] = null;
        }
      }
    }
  }
}

export function setNodeCmsBinding(
  draft: Draft<Project>,
  location: NodeLocation,
  binding: CmsBinding | null,
): void {
  const node = getTargetNodeOrThrow(draft, location, location.nodeId);
  if (binding === null) {
    delete node.cmsBinding;
    return;
  }
  if (node.type !== "text" && node.type !== "image") {
    throw new Error(
      `Node "${location.nodeId}" is a ${node.type}; bindings support text and image layers.`,
    );
  }
  const collection = collectionOrThrow(draft, binding.collectionId);
  const field = collectionFieldOrThrow(collection, binding.fieldId);
  if (node.type === "image" && field.type !== "image") {
    throw new Error(`Image layers bind to image fields; "${field.name}" is ${field.type}.`);
  }
  if (node.type === "text" && field.type === "image") {
    throw new Error(`Text layers cannot bind to the image field "${field.name}".`);
  }
  node.cmsBinding = { collectionId: binding.collectionId, fieldId: binding.fieldId };
}

/** Marks a frame as a collection list, or clears the marker. */
export function setNodeCmsList(
  draft: Draft<Project>,
  location: NodeLocation,
  settings: { collectionId: CollectionId; limit?: number | null } | null,
): void {
  const node = getTargetNodeOrThrow(draft, location, location.nodeId);
  if (node.type !== "frame") {
    throw new Error(
      `Node "${location.nodeId}" is a ${node.type}; collection lists must be frames.`,
    );
  }
  if (settings === null) {
    delete node.cmsList;
    return;
  }
  collectionOrThrow(draft, settings.collectionId);
  if (settings.limit !== undefined && settings.limit !== null) {
    if (!Number.isFinite(settings.limit) || settings.limit < 1) {
      throw new Error("Collection list limit must be a positive number.");
    }
  }
  node.cmsList = {
    collectionId: settings.collectionId,
    limit:
      settings.limit === undefined || settings.limit === null
        ? null
        : Math.trunc(settings.limit),
  };
}

export interface AddCollectionPageOptions {
  collectionId: CollectionId;
  name?: string;
  path?: string;
}

/** Adds a dynamic page template bound to a collection; its path uses :slug. */
export function addCollectionPage(
  draft: Draft<Project>,
  options: AddCollectionPageOptions,
): PageId {
  const collection = collectionOrThrow(draft, options.collectionId);
  const segment =
    collection.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "collection";
  const pageId = addPage(draft, {
    name: options.name ?? `${collection.name} Detail`,
    path: options.path ?? `/${segment}/:slug`,
  });
  const page = getPageOrThrow(draft, pageId);
  page.collectionId = collection.id;
  return pageId;
}

/* -------------------------------------------------------------------- fonts */

function fontAssetOrThrow(project: Draft<Project>, id: string): Draft<FontAsset> {
  const font = project.fonts.find((candidate) => candidate.id === id);
  if (!font) throw new Error(`Font "${id}" was not found.`);
  return font;
}

export interface AddFontAssetOptions {
  id?: string;
  name: string;
  family?: string;
  assetId: AssetId;
  weight?: number;
  style?: "normal" | "italic";
  format?: FontFormat;
}

function getAssetFolderOrThrow(
  draft: Draft<Project>,
  folderId: string,
): Draft<AssetFolder> {
  const folder = draft.assetFolders.find((candidate) => candidate.id === folderId);
  if (!folder) throw new Error(`Asset folder "${folderId}" was not found.`);
  return folder;
}

function uniqueAssetFolderName(
  draft: Draft<Project>,
  name: string,
  excludeId?: string,
): string {
  const base = name.trim() || "Folder";
  const taken = (candidate: string): boolean =>
    draft.assetFolders.some(
      (folder) => folder.id !== excludeId && folder.name === candidate,
    );
  if (!taken(base)) return base;
  let suffix = 2;
  while (taken(`${base} ${suffix}`)) suffix += 1;
  return `${base} ${suffix}`;
}

export function addAssetFolder(
  draft: Draft<Project>,
  options: { name?: string; id?: string } = {},
): string {
  const id = options.id ?? createId("folder");
  if (draft.assetFolders.some((folder) => folder.id === id)) {
    throw new Error(`Asset folder id "${id}" is already used.`);
  }
  const name = uniqueAssetFolderName(draft, options.name ?? "Folder");
  draft.assetFolders.push({ id, name });
  return id;
}

export function renameAssetFolder(
  draft: Draft<Project>,
  folderId: string,
  name: string,
): void {
  const folder = getAssetFolderOrThrow(draft, folderId);
  folder.name = uniqueAssetFolderName(draft, name, folderId);
}

export function removeAssetFolder(draft: Draft<Project>, folderId: string): void {
  const index = draft.assetFolders.findIndex((folder) => folder.id === folderId);
  if (index === -1) throw new Error(`Asset folder "${folderId}" was not found.`);
  draft.assetFolders.splice(index, 1);
  for (const asset of draft.assets) {
    if (asset.folderId === folderId) asset.folderId = null;
  }
}

export function setAssetFolder(
  draft: Draft<Project>,
  assetId: string,
  folderId: string | null,
): void {
  const asset = draft.assets.find((candidate) => candidate.id === assetId);
  if (!asset) throw new Error(`Asset "${assetId}" was not found.`);
  if (folderId !== null) getAssetFolderOrThrow(draft, folderId);
  asset.folderId = folderId;
}

export function addFontAsset(
  draft: Draft<Project>,
  options: AddFontAssetOptions,
): string {
  const name = options.name.trim();
  if (name.length === 0) throw new Error("Font name cannot be empty.");
  if (!draft.assets.some((asset) => asset.id === options.assetId)) {
    throw new Error(`Asset "${options.assetId}" was not found.`);
  }
  const family = (options.family ?? fontFamilyFromFilename(name)).trim();
  if (family.length === 0) throw new Error("Font family cannot be empty.");
  const weight = options.weight ?? 400;
  if (!Number.isFinite(weight) || weight < 1 || weight > 1000) {
    throw new Error(`Font weight must be from 1 to 1000, received ${String(weight)}.`);
  }
  const format = options.format ?? fontFormatFromFilename(name) ?? "woff2";
  const id = options.id ?? createId("font");
  if (draft.fonts.some((font) => font.id === id)) {
    throw new Error(`Font id "${id}" is already used.`);
  }
  const font: FontAsset = {
    id,
    name,
    family,
    assetId: options.assetId,
    weight: Math.round(weight),
    style: options.style ?? "normal",
    format,
  };
  draft.fonts.push(castDraft(font));
  return id;
}

export interface UpdateFontAssetOptions {
  name?: string;
  family?: string;
  weight?: number;
  style?: "normal" | "italic";
  format?: FontFormat;
}

export function updateFontAsset(
  draft: Draft<Project>,
  id: string,
  patch: UpdateFontAssetOptions,
): void {
  const font = fontAssetOrThrow(draft, id);
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (name.length === 0) throw new Error("Font name cannot be empty.");
    font.name = name;
  }
  if (patch.family !== undefined) {
    const family = patch.family.trim();
    if (family.length === 0) throw new Error("Font family cannot be empty.");
    font.family = family;
  }
  if (patch.weight !== undefined) {
    if (!Number.isFinite(patch.weight) || patch.weight < 1 || patch.weight > 1000) {
      throw new Error(
        `Font weight must be from 1 to 1000, received ${String(patch.weight)}.`,
      );
    }
    font.weight = Math.round(patch.weight);
  }
  if (patch.style !== undefined) font.style = patch.style;
  if (patch.format !== undefined) font.format = patch.format;
}

export function removeFontAsset(draft: Draft<Project>, id: string): void {
  const index = draft.fonts.findIndex((font) => font.id === id);
  if (index === -1) throw new Error(`Font "${id}" was not found.`);
  draft.fonts.splice(index, 1);
}

/* -------------------------------------------------------------- color styles */

/** Input for `addColorStyle`. The caller normally generates a unique name. */
export interface ColorStyleInput {
  name: string;
  color: string;
  opacity: number;
  id?: ColorStyleId;
}

/** Fields `updateColorStyle` may change. Omitted fields keep their value. */
export interface ColorStylePatch {
  name?: string;
  color?: string;
  opacity?: number;
}

function normalizeColorStyleName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) throw new Error("Color style name cannot be empty.");
  return trimmed;
}

function normalizeColorStyleColor(color: string): string {
  const trimmed = color.trim();
  if (trimmed.length === 0) throw new Error("Color style color cannot be empty.");
  return trimmed;
}

function normalizeColorStyleOpacity(opacity: number): number {
  if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) {
    throw new Error(`Color style opacity must be from 0 to 1, received ${String(opacity)}.`);
  }
  return opacity;
}

function assertUniqueColorStyleName(
  project: Draft<Project>,
  name: string,
  excludeId?: ColorStyleId,
): void {
  const key = name.trim().toLowerCase();
  const clash = project.colorStyles.some(
    (style) => style.id !== excludeId && style.name.trim().toLowerCase() === key,
  );
  if (clash) throw new Error(`A color style named "${name}" already exists.`);
}

/** Visits every page root and every component variant root. */
function walkProjectNodes(
  project: Draft<Project>,
  visitor: (node: Draft<SceneNode>) => void,
): void {
  for (const page of project.pages) walkDraftNode(page.root, visitor);
  for (const component of project.components) {
    for (const variant of component.variants) walkDraftNode(variant.root, visitor);
  }
}

/**
 * Visits the base props and every breakpoint override of a node. Style links
 * live in `base` and may also be present in a sparse override, so propagation
 * and detaching must cover both.
 */
function forEachBoxLayer(
  node: Draft<SceneNode>,
  visitor: (props: DeepPartial<BoxProps & TextProps>) => void,
): void {
  const responsive = node.responsive as unknown as {
    base: BoxProps & TextProps;
    overrides: Record<BreakpointId, DeepPartial<BoxProps & TextProps> | undefined>;
  };
  visitor(responsive.base);
  for (const override of Object.values(responsive.overrides)) {
    if (override) visitor(override);
  }
}

/** Visits an instance's base style-override layer and every breakpoint layer. */
function forEachInstanceStyleLayer(
  instance: Draft<ComponentInstanceNode>,
  visitor: (layer: DeepPartial<StyleProps>) => void,
): void {
  const overrides = instance.styleOverrides as unknown as
    | {
        base: DeepPartial<StyleProps>;
        overrides: Record<BreakpointId, DeepPartial<StyleProps> | undefined>;
      }
    | undefined;
  if (!overrides) return;
  visitor(overrides.base);
  for (const layer of Object.values(overrides.overrides)) {
    if (layer) visitor(layer);
  }
}

/** The variant root an instance resolves to, or null when it is missing. */
function findInstanceRootDraft(
  project: Draft<Project>,
  instance: ComponentInstanceNode,
): Draft<FrameNode> | null {
  const component = project.components.find((candidate) => candidate.id === instance.componentId);
  if (!component) return null;
  const requestedId = instance.variantId ?? component.defaultVariantId;
  const variant =
    component.variants.find((candidate) => candidate.id === requestedId) ??
    component.variants.find((candidate) => candidate.id === component.defaultVariantId) ??
    component.variants[0];
  return variant?.root ?? null;
}

/**
 * Recursively compares the fields a patch mentions against a resolved value.
 * Undefined patch fields are ignored, matching `mergeDeep`'s behavior.
 */
export function partialMatches(base: unknown, patch: unknown): boolean {
  if (patch === undefined) return true;
  if (Array.isArray(patch)) return deepEquals(base, patch);
  if (patch !== null && typeof patch === "object") {
    if (base === null || typeof base !== "object") return false;
    return Object.entries(patch as Record<string, unknown>).every(
      ([key, value]) =>
        value === undefined || partialMatches((base as Record<string, unknown>)[key], value),
    );
  }
  return Object.is(base, patch);
}

function deepEquals(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length && left.every((entry, index) => deepEquals(entry, right[index]))
    );
  }
  if (left !== null && right !== null && typeof left === "object" && typeof right === "object") {
    const leftRecord = left as Record<string, unknown>;
    const rightRecord = right as Record<string, unknown>;
    const leftKeys = Object.keys(leftRecord);
    const rightKeys = Object.keys(rightRecord);
    return (
      leftKeys.length === rightKeys.length &&
      leftKeys.every((key) => deepEquals(leftRecord[key], rightRecord[key]))
    );
  }
  return Object.is(left, right);
}

function getColorStyleOrThrow(project: Draft<Project>, id: ColorStyleId): Draft<ColorStyle> {
  const style = project.colorStyles.find((candidate) => candidate.id === id);
  if (!style) throw new Error(`Color style "${id}" was not found.`);
  return style;
}

/**
 * Recolors an instance's style-override layers that follow the color style.
 * The chain starts from the variant root's fill link at each breakpoint, then
 * runs through the instance layers widest-to-narrowest with the same three
 * link states as responsive fills: an explicit other id ends the chain, an
 * omitted id inherits it, and a non-solid fill ends it.
 */
function propagateColorStyleToInstance(
  project: Draft<Project>,
  instance: Draft<ComponentInstanceNode>,
  id: ColorStyleId,
  color: string,
  opacity: number,
): void {
  const rawOverrides = instance.styleOverrides as unknown as
    | {
        base: DeepPartial<StyleProps>;
        overrides: Record<BreakpointId, DeepPartial<StyleProps> | undefined>;
      }
    | undefined;
  if (!rawOverrides) return;

  const root = findInstanceRootDraft(project, instance);
  const rootResponsive = root
    ? (unwrapDraft(root.responsive) as unknown as Responsive<BoxProps>)
    : null;

  for (let index = 0; index < project.breakpoints.length; index += 1) {
    const breakpoint = project.breakpoints[index]!;
    const rootFill = rootResponsive
      ? resolveResponsive(rootResponsive, breakpoint.id, project.breakpoints).style.fill
      : null;
    let linked = rootFill?.type === "solid" && rootFill.styleId === id;

    for (let layerIndex = 0; layerIndex <= index; layerIndex += 1) {
      const layer =
        layerIndex === 0
          ? rawOverrides.base
          : rawOverrides.overrides[project.breakpoints[layerIndex]!.id];
      const fill = layer?.fill;
      if (fill === undefined) continue;
      if (fill === null) {
        // An explicit remove-fill override ends the color-link chain.
        linked = false;
        continue;
      }
      // A sparse fill (no `type`) inherits its resolved type from the wider
      // layer; only an explicit non-solid type breaks the link.
      const sparse = fill as {
        type?: string;
        color?: string;
        opacity?: number;
        styleId?: string | null;
      };
      if (sparse.type !== undefined && sparse.type !== "solid") {
        linked = false;
        continue;
      }
      if (sparse.styleId !== undefined) linked = sparse.styleId === id;
      if (linked) {
        sparse.color = color;
        sparse.opacity = opacity;
      }
    }
  }
}

function instanceReferencesColorStyle(instance: ComponentInstanceNode, id: ColorStyleId): boolean {
  const overrides = instance.styleOverrides;
  if (!overrides) return false;
  return [overrides.base, ...Object.values(overrides.overrides)].some(
    (layer) => (layer?.fill as { styleId?: string | null } | undefined)?.styleId === id,
  );
}

/**
 * Adds a color style and returns its id. Names are trimmed and must be unique
 * (case-insensitive); `color` and `opacity` are validated.
 */
export function addColorStyle(draft: Draft<Project>, input: ColorStyleInput): ColorStyleId {
  const name = normalizeColorStyleName(input.name);
  const color = normalizeColorStyleColor(input.color);
  const opacity = normalizeColorStyleOpacity(input.opacity);
  assertUniqueColorStyleName(draft, name);

  const id = input.id ?? createId("color");
  if (draft.colorStyles.some((style) => style.id === id)) {
    throw new Error(`Color style id "${id}" is already used.`);
  }
  draft.colorStyles.push({ id, name, color, opacity });
  return id;
}

/**
 * Updates a color style and pushes the resolved color/opacity into every solid
 * fill and text color that references it, across all pages and component
 * variants (including breakpoint overrides). One caller operation = one entry.
 */
export function updateColorStyle(
  draft: Draft<Project>,
  id: ColorStyleId,
  patch: ColorStylePatch,
): void {
  const style = getColorStyleOrThrow(draft, id);

  if (patch.name !== undefined) {
    const name = normalizeColorStyleName(patch.name);
    assertUniqueColorStyleName(draft, name, id);
    style.name = name;
  }
  if (patch.color !== undefined) style.color = normalizeColorStyleColor(patch.color);
  if (patch.opacity !== undefined) style.opacity = normalizeColorStyleOpacity(patch.opacity);

  // Only color and opacity are denormalized into usages; a rename needs no walk.
  if (patch.color === undefined && patch.opacity === undefined) return;

  const { color, opacity } = style;
  walkProjectNodes(draft, (node) => {
    const responsive = node.responsive as unknown as {
      base: BoxProps & TextProps;
      overrides: Record<BreakpointId, DeepPartial<BoxProps & TextProps> | undefined>;
    };
    const baseFill = responsive.base.style.fill;
    // Follow the same widest-to-narrowest cascade the renderer uses: an
    // override may introduce a link, carry it forward, or detach with null.
    let fillLinked = baseFill?.type === "solid" && baseFill.styleId === id;
    let textLinked = node.type === "text" && responsive.base.colorStyleId === id;

    if (fillLinked && baseFill?.type === "solid") {
      baseFill.color = color;
      baseFill.opacity = opacity;
    }
    if (textLinked) responsive.base.text = { ...responsive.base.text, color };

    for (const breakpoint of draft.breakpoints.slice(1)) {
      const override = responsive.overrides[breakpoint.id];
      if (!override) continue;

      const fill = override.style?.fill;
      if (fill === undefined) {
        // No fill override: inherit the link state from the wider breakpoint.
      } else if (fill === null) {
        // An explicit remove-fill override ends the chain.
        fillLinked = false;
      } else if (fill.type !== undefined && fill.type !== "solid") {
        // A gradient/image override replaces the fill, so the link stops here.
        fillLinked = false;
      } else {
        // Any explicit id that is not this style ends the chain; a different
        // style id must not be recolored by edits to this one.
        const sparse = fill as {
          color?: string;
          opacity?: number;
          styleId?: string | null;
        };
        if (sparse.styleId !== undefined) fillLinked = sparse.styleId === id;
        if (fillLinked) {
          sparse.color = color;
          sparse.opacity = opacity;
        }
      }

      if (node.type === "text") {
        if (override.colorStyleId !== undefined) {
          textLinked = override.colorStyleId === id;
        }
        if (textLinked) override.text = { ...(override.text ?? {}), color };
      }
    }

    if (node.type === "componentInstance") {
      propagateColorStyleToInstance(draft, node, id, color, opacity);
    }
  });
}

/**
 * Deletes a color style and clears every reference. Linked fills and text keep
 * their last denormalized color, so there are no dangling ids and nothing
 * changes visually.
 */
export function removeColorStyle(draft: Draft<Project>, id: ColorStyleId): void {
  getColorStyleOrThrow(draft, id);
  const index = draft.colorStyles.findIndex((style) => style.id === id);
  if (index !== -1) draft.colorStyles.splice(index, 1);

  walkProjectNodes(draft, (node) => {
    forEachBoxLayer(node, (props) => {
      const fill = props.style?.fill as { styleId?: string | null } | null | undefined;
      if (fill?.styleId === id) fill.styleId = null;
      if (node.type === "text" && props.colorStyleId === id) props.colorStyleId = null;
    });
    if (node.type === "componentInstance") {
      forEachInstanceStyleLayer(node, (layer) => {
        const fill = layer.fill as { styleId?: string | null } | null | undefined;
        if (fill?.styleId === id) fill.styleId = null;
      });
    }
  });
}

/**
 * Number of layers that reference a style. A node counts once even when both
 * its base and a breakpoint override carry the link.
 */
export function countColorStyleUsages(project: Project, id: ColorStyleId): number {
  let count = 0;
  const scan = (root: SceneNode): void => {
    walkNode(root, (node) => {
      let linked = false;
      forEachBoxLayer(node as Draft<SceneNode>, (props) => {
        const fill = props.style?.fill as { styleId?: string | null } | null | undefined;
        if (fill?.styleId === id) linked = true;
        if (node.type === "text" && props.colorStyleId === id) linked = true;
      });
      if (!linked && node.type === "componentInstance" && instanceReferencesColorStyle(node, id)) {
        linked = true;
      }
      if (linked) count += 1;
    });
  };

  for (const page of project.pages) scan(page.root);
  for (const component of project.components) {
    for (const variant of component.variants) scan(variant.root);
  }
  return count;
}

/* --------------------------------------------------------------- text styles */

/** Input for `addTextStyle`. The caller normally generates a unique name. */
export interface TextStyleInput {
  name: string;
  values: TextStyleValues;
  id?: TextStyleId;
}

/** Fields `updateTextStyle` may change. Omitted fields keep their value. */
export interface TextStylePatch {
  name?: string;
  values?: Partial<TextStyleValues>;
}

function normalizeTextStyleName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) throw new Error("Text style name cannot be empty.");
  return trimmed;
}

function assertUniqueTextStyleName(
  project: Draft<Project>,
  name: string,
  excludeId?: TextStyleId,
): void {
  const key = name.trim().toLowerCase();
  const clash = project.textStyles.some(
    (style) => style.id !== excludeId && style.name.trim().toLowerCase() === key,
  );
  if (clash) throw new Error(`A text style named "${name}" already exists.`);
}

/** Validates the typography values a text style would write. */
function validateTextStyleValues(values: Partial<TextStyleValues>): void {
  const numbers: Array<
    "fontSize" | "fontWeight" | "letterSpacing" | "paragraphSpacing"
  > = ["fontSize", "fontWeight", "letterSpacing", "paragraphSpacing"];
  for (const key of numbers) {
    const value = values[key];
    if (value !== undefined && !Number.isFinite(value)) {
      throw new Error(`Text style ${key} must be a finite number, received ${String(value)}.`);
    }
  }

  if (values.lineHeight !== undefined && values.lineHeight !== "auto") {
    if (!Number.isFinite(values.lineHeight) || values.lineHeight < 0) {
      throw new Error(
        `Text style line height must be "auto" or a non-negative number, received ${String(values.lineHeight)}.`,
      );
    }
  }
  if (values.paragraphSpacing !== undefined && values.paragraphSpacing < 0) {
    throw new Error(
      `Text style paragraph spacing must be a non-negative number, received ${String(values.paragraphSpacing)}.`,
    );
  }

  if (values.fontFamily !== undefined && values.fontFamily.trim().length === 0) {
    throw new Error("Text style font family cannot be empty.");
  }
  if (values.color !== undefined && values.color.trim().length === 0) {
    throw new Error("Text style color cannot be empty.");
  }
}

function getTextStyleOrThrow(project: Draft<Project>, id: TextStyleId): Draft<TextStyle> {
  const style = project.textStyles.find((candidate) => candidate.id === id);
  if (!style) throw new Error(`Text style "${id}" was not found.`);
  return style;
}

/**
 * Adds a text style and returns its id. Names are trimmed and must be unique
 * (case-insensitive); numeric values must be finite and line height must be
 * either a non-negative number or "auto".
 */
export function addTextStyle(draft: Draft<Project>, input: TextStyleInput): TextStyleId {
  const name = normalizeTextStyleName(input.name);
  validateTextStyleValues(input.values);
  assertUniqueTextStyleName(draft, name);

  const id = input.id ?? createId("text");
  if (draft.textStyles.some((style) => style.id === id)) {
    throw new Error(`Text style id "${id}" is already used.`);
  }

  draft.textStyles.push({
    id,
    name,
    values: {
      ...input.values,
      fontFamily: input.values.fontFamily.trim(),
      color: input.values.color.trim(),
    },
  });
  return id;
}

/** Writes style values into a usage, creating the text partial when needed. */
function writeTextStyleValues(
  props: DeepPartial<BoxProps & TextProps>,
  values: Partial<TextStyleValues>,
  skipColor: boolean,
): void {
  const text: Partial<TextStyleValues> = { ...values };
  if (skipColor) delete text.color;
  if (Object.keys(text).length === 0) return;
  props.text = { ...(props.text ?? {}), ...text };
}

/**
 * Pushes changed typography fields into every linked text layer, across all
 * pages and component variants, following the widest-to-narrowest breakpoint
 * cascade. A base `textStyleId === id` links; an override with `id` links,
 * `null` detaches and `undefined` inherits. The text color is skipped on layers
 * whose cascaded `colorStyleId` is non-null, because a color style wins for
 * color only.
 */
function propagateTextStyleValues(
  draft: Draft<Project>,
  styleId: TextStyleId,
  values: Partial<TextStyleValues>,
): void {
  walkProjectNodes(draft, (node) => {
    if (node.type !== "text") return;
    const responsive = node.responsive as unknown as {
      base: BoxProps & TextProps;
      overrides: Record<BreakpointId, DeepPartial<BoxProps & TextProps> | undefined>;
    };

    let textLinked = responsive.base.textStyleId === styleId;
    let colorLinked = responsive.base.colorStyleId != null;
    if (textLinked) writeTextStyleValues(responsive.base, values, colorLinked);

    for (const breakpoint of draft.breakpoints.slice(1)) {
      const override = responsive.overrides[breakpoint.id];
      if (!override) continue;

      // A different style id here owns this breakpoint; only edits to that
      // style may touch its values.
      if (override.textStyleId !== undefined) {
        textLinked = override.textStyleId === styleId;
      }

      if (override.colorStyleId === null) colorLinked = false;
      else if (override.colorStyleId !== undefined) colorLinked = true;

      if (textLinked) writeTextStyleValues(override, values, colorLinked);
    }
  });
}

/**
 * Updates a text style and propagates the changed typography fields into every
 * linked text layer. Renaming alone does not touch usages.
 */
export function updateTextStyle(
  draft: Draft<Project>,
  id: TextStyleId,
  patch: TextStylePatch,
): void {
  const style = getTextStyleOrThrow(draft, id);

  if (patch.name !== undefined) {
    const name = normalizeTextStyleName(patch.name);
    assertUniqueTextStyleName(draft, name, id);
    style.name = name;
  }
  if (patch.values === undefined) return;

  validateTextStyleValues(patch.values);
  const changed: Partial<TextStyleValues> = {};
  const next = patch.values;

  if (next.fontFamily !== undefined) {
    const fontFamily = next.fontFamily.trim();
    if (fontFamily !== style.values.fontFamily) changed.fontFamily = fontFamily;
  }
  if (next.fontSize !== undefined && next.fontSize !== style.values.fontSize) {
    changed.fontSize = next.fontSize;
  }
  if (next.fontWeight !== undefined && next.fontWeight !== style.values.fontWeight) {
    changed.fontWeight = next.fontWeight;
  }
  if (next.lineHeight !== undefined && next.lineHeight !== style.values.lineHeight) {
    changed.lineHeight = next.lineHeight;
  }
  if (next.letterSpacing !== undefined && next.letterSpacing !== style.values.letterSpacing) {
    changed.letterSpacing = next.letterSpacing;
  }
  if (next.color !== undefined) {
    const color = next.color.trim();
    if (color !== style.values.color) changed.color = color;
  }
  if (next.align !== undefined && next.align !== style.values.align) {
    changed.align = next.align;
  }
  if (next.textTransform !== undefined && next.textTransform !== style.values.textTransform) {
    changed.textTransform = next.textTransform;
  }
  if (next.textDecoration !== undefined && next.textDecoration !== style.values.textDecoration) {
    changed.textDecoration = next.textDecoration;
  }
  if (next.italic !== undefined && next.italic !== style.values.italic) {
    changed.italic = next.italic;
  }

  if (Object.keys(changed).length === 0) return;
  Object.assign(style.values, changed);
  propagateTextStyleValues(draft, id, changed);
}

/**
 * Deletes a text style and clears every reference. Linked layers keep their last
 * denormalized typography, so there are no dangling ids and nothing changes
 * visually.
 */
export function removeTextStyle(draft: Draft<Project>, id: TextStyleId): void {
  getTextStyleOrThrow(draft, id);
  const index = draft.textStyles.findIndex((style) => style.id === id);
  if (index !== -1) draft.textStyles.splice(index, 1);

  walkProjectNodes(draft, (node) => {
    if (node.type !== "text") return;
    forEachBoxLayer(node, (props) => {
      if (props.textStyleId === id) props.textStyleId = null;
    });
  });
}

/**
 * Number of text layers that reference a style. A node counts once even when
 * both its base and a breakpoint override carry the link.
 */
export function countTextStyleUsages(project: Project, id: TextStyleId): number {
  let count = 0;
  const scan = (root: SceneNode): void => {
    walkNode(root, (node) => {
      if (node.type !== "text") return;
      let linked = false;
      forEachBoxLayer(node as Draft<SceneNode>, (props) => {
        if (props.textStyleId === id) linked = true;
      });
      if (linked) count += 1;
    });
  };

  for (const page of project.pages) scan(page.root);
  for (const component of project.components) {
    for (const variant of component.variants) scan(variant.root);
  }
  return count;
}

/* --------------------------------------------------------------------- pages */

function normalizePagePath(path: string): string {
  const trimmed = path.trim();
  if (trimmed.length === 0) throw new Error("Page path cannot be empty.");
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

function uniquePagePath(project: Draft<Project>, path: string, excludePageId?: PageId): string {
  const base = normalizePagePath(path);
  const taken = (candidate: string): boolean =>
    project.pages.some((page) => page.id !== excludePageId && page.path === candidate);
  if (!taken(base)) return base;

  let suffix = 2;
  while (taken(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

function uniquePageName(project: Draft<Project>, name: string): string {
  const base = name.trim() || "New Page";
  const taken = (candidate: string): boolean =>
    project.pages.some((page) => page.name === candidate);
  if (!taken(base)) return base;

  let suffix = 2;
  while (taken(`${base} ${suffix}`)) suffix += 1;
  return `${base} ${suffix}`;
}

export function addPage(
  draft: Draft<Project>,
  options: { name?: string; path?: string; kind?: PageKind } = {},
): PageId {
  const design = options.kind === "design";
  const name = uniquePageName(draft, options.name ?? (design ? "Design" : "New Page"));
  const path = uniquePagePath(draft, options.path ?? (design ? "/design" : "/new-page"));
  const breakpoints = draft.breakpoints.map((breakpoint) => ({
    id: breakpoint.id,
    name: breakpoint.name,
    width: breakpoint.width,
  }));
  const page = createPage({
    name,
    path,
    breakpoints,
    ...(design ? { kind: "design" as const } : {}),
  });
  draft.pages.push(castDraft(page));
  return page.id;
}

function validatePageTransition(transition: PageTransition): void {
  assertOneOf("Page transition effect", transition.effect, ["fade", "slide"]);
  assertOneOf("Page transition direction", transition.direction, [
    "up",
    "down",
    "left",
    "right",
  ]);
  assertOneOf("Page transition easing", transition.easing, [
    "ease",
    "linear",
    "ease-in",
    "ease-out",
    "ease-in-out",
    "cubic-bezier",
  ]);
  if (
    !Number.isInteger(transition.duration) ||
    transition.duration < 0 ||
    transition.duration > MAX_INTERACTION_TIME
  ) {
    throw new Error(
      `Page transition duration must be a whole number from 0 to ${MAX_INTERACTION_TIME}.`,
    );
  }
  if (transition.easing === "cubic-bezier") {
    assertCubicBezier(transition.customEasing ?? DEFAULT_CUBIC_BEZIER);
  }
}

export function updatePage(
  draft: Draft<Project>,
  {
    pageId,
    name,
    path,
    background,
    collectionId,
    customHeadCode,
    customBodyCode,
    transition,
  }: {
    pageId: PageId;
    name?: string;
    path?: string;
    background?: Fill | null;
    collectionId?: CollectionId | null;
    customHeadCode?: string;
    customBodyCode?: string;
    transition?: PageTransition | null;
  },
): void {
  const page = getPageOrThrow(draft, pageId);

  if (name !== undefined) {
    const trimmed = name.trim();
    if (trimmed.length === 0) throw new Error("Page name cannot be empty.");
    page.name = trimmed;
  }
  if (path !== undefined) {
    page.path = uniquePagePath(draft, path, pageId);
  }
  if (background !== undefined) {
    page.background = castDraft(background);
  }
  if (collectionId !== undefined) {
    if (collectionId !== null && !draft.collections.some((c) => c.id === collectionId)) {
      throw new Error(`Collection "${collectionId}" was not found.`);
    }
    page.collectionId = collectionId;
  }
  if (customHeadCode !== undefined) page.customHeadCode = customHeadCode;
  if (customBodyCode !== undefined) page.customBodyCode = customBodyCode;
  if (transition !== undefined) {
    if (transition === null) {
      page.transition = null;
    } else {
      const next: PageTransition = { ...transition };
      validatePageTransition(next);
      page.transition = castDraft(next);
    }
  }
}

export function removePage(draft: Draft<Project>, pageId: PageId): void {
  const index = draft.pages.findIndex((page) => page.id === pageId);
  if (index === -1) throw new Error(`Page "${pageId}" was not found.`);
  const page = draft.pages[index]!;
  if (
    page.kind !== "design" &&
    draft.pages.filter((candidate) => candidate.kind !== "design").length <= 1
  ) {
    throw new Error("Cannot remove the last page.");
  }
  draft.pages.splice(index, 1);
}

/** A copied page keeps a resting route: /about -> /about-copy, /articles/:slug -> /articles-copy/:slug. */
function duplicatePagePath(path: string): string {
  if (path === "/") return "/home";
  const segments = path.split("/").filter((segment) => segment.length > 0);
  const last = segments[segments.length - 1];
  if (!last) return "/home";
  if (last.startsWith(":")) {
    const parent = segments[segments.length - 2];
    if (parent) segments[segments.length - 2] = `${parent}-copy`;
    else segments.unshift("page");
  } else {
    segments[segments.length - 1] = `${last}-copy`;
  }
  return `/${segments.join("/")}`;
}

/**
 * Deep-copies a page and returns its new id. Node, effect and guide ids are
 * fresh; the copy keeps the original background, collection binding and
 * breakpoint overrides. Name and path are made unique.
 */
export function duplicatePage(draft: Draft<Project>, pageId: PageId): PageId {
  const page = getPageOrThrow(draft, pageId);
  const name = uniquePageName(draft, `${page.name} copy`);
  const path = uniquePagePath(draft, duplicatePagePath(page.path));
  const root = cloneWithFreshIds(detachNode(page.root)) as FrameNode;
  const copy = createPage({
    name,
    path,
    root,
    background: toPlain(page.background),
  });
  copy.guides = toPlain(page.guides ?? []).map((guide) => ({
    ...guide,
    id: createId("guide"),
  }));
  if (page.collectionId !== undefined) copy.collectionId = page.collectionId;
  if (page.kind !== undefined) copy.kind = page.kind;
  if (page.customHeadCode !== undefined) copy.customHeadCode = page.customHeadCode;
  if (page.customBodyCode !== undefined) copy.customBodyCode = page.customBodyCode;
  if (page.transition !== undefined) copy.transition = toPlain(page.transition);
  draft.pages.push(castDraft(copy));
  return copy.id;
}

/* --------------------------------------------------------------- templates */

function uniqueTemplateName(
  draft: Draft<Project>,
  name: string,
  excludeId?: string,
): string {
  const base = name.trim() || "Template";
  const taken = (candidate: string): boolean =>
    draft.templates.some(
      (template) => template.id !== excludeId && template.name === candidate,
    );
  if (!taken(base)) return base;
  let suffix = 2;
  while (taken(`${base} ${suffix}`)) suffix += 1;
  return `${base} ${suffix}`;
}

function templatePath(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `/${slug || "template"}`;
}

export function createPageTemplate(
  draft: Draft<Project>,
  pageId: PageId,
  options: { name?: string; id?: string } = {},
): string {
  const page = getPageOrThrow(draft, pageId);
  const id = options.id ?? createId("template");
  if (draft.templates.some((template) => template.id === id)) {
    throw new Error(`Page template id "${id}" is already used.`);
  }
  const name = uniqueTemplateName(draft, options.name ?? page.name);
  const root = cloneWithFreshIds(detachNode(page.root)) as FrameNode;
  draft.templates.push(
    castDraft({ id, name, root, background: toPlain(page.background) }),
  );
  return id;
}

export function addPageFromTemplate(
  draft: Draft<Project>,
  templateId: string,
  options: { name?: string; path?: string } = {},
): PageId {
  const template = draft.templates.find((candidate) => candidate.id === templateId);
  if (!template) throw new Error(`Page template "${templateId}" was not found.`);
  const name = uniquePageName(draft, options.name ?? template.name);
  const path = uniquePagePath(draft, options.path ?? templatePath(template.name));
  const root = cloneWithFreshIds(detachNode(template.root)) as FrameNode;
  const page = createPage({
    name,
    path,
    root,
    background: toPlain(template.background),
  });
  draft.pages.push(castDraft(page));
  return page.id;
}

export function renamePageTemplate(
  draft: Draft<Project>,
  templateId: string,
  name: string,
): void {
  const template = draft.templates.find((candidate) => candidate.id === templateId);
  if (!template) throw new Error(`Page template "${templateId}" was not found.`);
  template.name = uniqueTemplateName(draft, name, templateId);
}

export function removePageTemplate(draft: Draft<Project>, templateId: string): void {
  const index = draft.templates.findIndex((template) => template.id === templateId);
  if (index === -1) throw new Error(`Page template "${templateId}" was not found.`);
  draft.templates.splice(index, 1);
}

/* ------------------------------------------------------------------ guides */

function assertGuideAxis(axis: Guide["axis"]): void {
  if (axis !== "x" && axis !== "y") {
    throw new Error(`Guide axis must be "x" or "y", received "${String(axis)}".`);
  }
}

function assertGuidePosition(position: number): void {
  if (!Number.isFinite(position)) {
    throw new Error(`Guide position must be a finite number, received ${String(position)}.`);
  }
}

/**
 * Adds a page guide and returns its id. Positions are page coordinates;
 * `axis: "x"` is a vertical line, `axis: "y"` a horizontal one.
 */
export function addGuide(
  draft: Draft<Project>,
  { pageId, axis, position }: { pageId: PageId; axis: Guide["axis"]; position: number },
): string {
  const page = getPageOrThrow(draft, pageId);
  assertGuideAxis(axis);
  assertGuidePosition(position);
  const guide: Guide = { id: createId("guide"), axis, position };
  if (!page.guides) page.guides = [];
  page.guides.push(guide);
  return guide.id;
}

/** Moves an existing page guide to a new page-coordinate position. */
export function updateGuide(
  draft: Draft<Project>,
  { pageId, guideId, position }: { pageId: PageId; guideId: string; position: number },
): void {
  const page = getPageOrThrow(draft, pageId);
  assertGuidePosition(position);
  const guide = page.guides?.find((candidate) => candidate.id === guideId);
  if (!guide) {
    throw new Error(`Guide "${guideId}" was not found on page "${pageId}".`);
  }
  guide.position = position;
}

/** Removes a page guide. */
export function removeGuide(
  draft: Draft<Project>,
  { pageId, guideId }: { pageId: PageId; guideId: string },
): void {
  const page = getPageOrThrow(draft, pageId);
  const index = page.guides?.findIndex((candidate) => candidate.id === guideId) ?? -1;
  if (index === -1) {
    throw new Error(`Guide "${guideId}" was not found on page "${pageId}".`);
  }
  page.guides?.splice(index, 1);
}

export function updateSiteSettings(
  draft: Draft<Project>,
  patch: Partial<SiteSettings>,
): void {
  const settings = draft.siteSettings;
  if (patch.title !== undefined) settings.title = patch.title.trim();
  if (patch.description !== undefined) settings.description = patch.description;
  if (patch.siteUrl !== undefined) settings.siteUrl = patch.siteUrl.trim();
  if (patch.customHeadCode !== undefined) settings.customHeadCode = patch.customHeadCode;
  if (patch.customBodyCode !== undefined) settings.customBodyCode = patch.customBodyCode;
  if (patch.robotsTxt !== undefined) settings.robotsTxt = patch.robotsTxt;
  if (patch.redirects !== undefined) {
    const ids = new Set<string>();
    const froms = new Set<string>();
    for (const rule of patch.redirects) {
      if (typeof rule.id !== "string" || rule.id.trim().length === 0) {
        throw new Error("Redirect rules need a non-empty id.");
      }
      if (ids.has(rule.id)) {
        throw new Error(`Redirect rule id "${rule.id}" is used twice.`);
      }
      ids.add(rule.id);
      const from = rule.from.trim();
      if (from.length > 0 && froms.has(from)) {
        throw new Error(`Redirect source "${from}" is used twice.`);
      }
      if (from.length > 0) froms.add(from);
    }
    settings.redirects = patch.redirects.map((rule) => ({
      id: rule.id,
      from: rule.from,
      to: rule.to,
    }));
  }
  for (const key of ["faviconAssetId", "ogImageAssetId"] as const) {
    const id = patch[key];
    if (id === undefined) continue;
    if (id !== null && !draft.assets.some((asset) => asset.id === id)) {
      throw new Error(`Asset "${id}" was not found.`);
    }
    settings[key] = id;
  }
}

export function renameProject(draft: Draft<Project>, name: string): void {
  const trimmed = name.trim();
  if (trimmed.length === 0) throw new Error("Project name cannot be empty.");
  draft.name = trimmed;
}

export function setProjectPublish(draft: Draft<Project>, config: PublishConfig | undefined): void {
  if (config === undefined) {
    delete draft.publish;
    return;
  }
  draft.publish = castDraft(config);
}
