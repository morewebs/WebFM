/**
 * Editor state for one open project.
 *
 * The document lives in `packages/model` history state; this store owns the
 * editor-only state around it (selection, viewport, save status) and wires
 * operations through `applyOperation` so undo/redo comes for free. Autosave is a
 * 600 ms debounce; conflicts are surfaced instead of overwriting the server.
 */

import type { Asset, ProjectSummary } from "@webfm/model";
import {
  addAssetFolder as addAssetFolderOperation,
  appendInstanceSlotContent as appendInstanceSlotContentOperation,
  addBreakpoint as addBreakpointOperation,
  addCodeComponent as addCodeComponentOperation,
  addCollection as addCollectionOperation,
  addCollectionField as addCollectionFieldOperation,
  addCollectionItem as addCollectionItemOperation,
  addCollectionPage as addCollectionPageOperation,
  addColorStyle as addColorStyleOperation,
  addFontAsset as addFontAssetOperation,
  addComponentVariant as addComponentVariantOperation,
  addGuide as addGuideOperation,
  addPageFromTemplate as addPageFromTemplateOperation,
  addTextStyle as addTextStyleOperation,
  applyOperation,
  type BoxProps,
  type Breakpoint,
  type BreakpointId,
  type ColorStyle,
  type ColorStyleId,
  type CmsBinding,
  type CmsListSettings,
  type CodeComponentId,
  type CodeComponentPropValue,
  type CodePropertyControl,
  type CollectionFieldType,
  type CollectionId,
  type CollectionItemId,
  type CollectionValue,
  type AddFontAssetOptions,
  type ColorStylePatch,
  type SiteSettings,
  type UpdateFontAssetOptions,
  type ComponentDefinition,
  type ComponentId,
  type ComponentVariant,
  canRedo,
  canUndo,
  clearInstanceStyleOverrides as clearInstanceStyleOverridesOperation,
  clearInstanceStyleProperty as clearInstanceStylePropertyOperation,
  componentSlotNames,
  createComponentFromNode,
  createFrame,
  createHistory,
  createText,
  createPageTemplate as createPageTemplateOperation,
  type DeepPartial,
  defaultTextProps,
  duplicatePage as duplicatePageOperation,
  duplicateNode,
  findNode,
  findParent,
  findSlotContentHost,
  type Guide,
  getPage,
  getInstanceStyleOverrideLayer,
  type HistoryState,
  hasInstanceStyleOverride,
  type ImageProps,
  insertCodeComponentNode as insertCodeComponentNodeOperation,
  insertComponentInstance as insertComponentInstanceOperation,
  insertNode as insertNodeOperation,
  moveNodesToInstanceSlot as moveNodesToInstanceSlotOperation,
  cloneNodesForPaste,
  isSelfOrDescendant,
  type NodeId,
  type OverlaySettings,
  normalizeProject,
  type Page,
  type PageId,
  type Project,
  partialMatches,
  redo as redoHistory,
  removeBreakpoint as removeBreakpointOperation,
  removeCodeComponent as removeCodeComponentOperation,
  removeCodeComponentPropertyValue as removeCodeComponentPropertyValueOperation,
  removeCollection as removeCollectionOperation,
  removeCollectionField as removeCollectionFieldOperation,
  removeCollectionItem as removeCollectionItemOperation,
  removeFontAsset as removeFontAssetOperation,
  removeInstanceSlotContent as removeInstanceSlotContentOperation,
  renameCollection as renameCollectionOperation,
  removeAssetFolder as removeAssetFolderOperation,
  removeColorStyle as removeColorStyleOperation,
  removeGuide as removeGuideOperation,
  removeNode,
  removePage as removePageOperation,
  replaceNode as replaceNodeOperation,
  removePageTemplate as removePageTemplateOperation,
  removeTextStyle as removeTextStyleOperation,
  renameAssetFolder as renameAssetFolderOperation,
  renameComponent as renameComponentOperation,
  renameComponentSlot as renameComponentSlotOperation,
  renamePageTemplate as renamePageTemplateOperation,
  renameComponentVariant as renameComponentVariantOperation,
  renameNode,
  resolveNodeProps,
  type SceneNode,
  type SceneTarget,
  type StyleProps,
  setAssetFolder as setAssetFolderOperation,
  setCodeComponentPropertyValue as setCodeComponentPropertyValueOperation,
  setCollectionItemValue as setCollectionItemValueOperation,
  replaceComponentInstance as replaceComponentInstanceOperation,
  setInstanceVariant as setInstanceVariantOperation,
  syncComponentInstance as syncComponentInstanceOperation,
  setInstanceSlotContent as setInstanceSlotContentOperation,
  setNodeCmsBinding as setNodeCmsBindingOperation,
  setNodeCmsList as setNodeCmsListOperation,
  setNodeLocked,
  setNodeOverlay as setNodeOverlayOperation,
  setNodeSlot as setNodeSlotOperation,
  setNodeVisible,
  type TextNode,
  type TextProps,
  type TextStyle,
  type TextStyleId,
  type TextStylePatch,
  type TextStyleValues,
  textStyleValuesFromText,
  undo as undoHistory,
  unwrapNode,
  updateBoxProps,
  updateCodeComponent as updateCodeComponentOperation,
  updateCollectionField as updateCollectionFieldOperation,
  updateFontAsset as updateFontAssetOperation,
  updateSiteSettings as updateSiteSettingsOperation,
  updateColorStyle as updateColorStyleOperation,
  updateGuide as updateGuideOperation,
  updateImageProps,
  updateInstanceStyle as updateInstanceStyleOperation,
  updateTextProps,
  updateTextStyle as updateTextStyleOperation,
  type VariantId,
  wrapNodes,
} from "@webfm/model";
import { applySlotContents, resolveComponentInstance, resolveInstanceBox } from "@webfm/render";
import type { Draft } from "immer";
import { create, type StoreApi, type UseBoundStore } from "zustand";
import { ApiError, api as defaultApi, type ProjectApi, type PublishResponse } from "../api/client";

export type LoadState = "idle" | "loading" | "ready" | "error";

export interface Pan {
  x: number;
  y: number;
}

export interface ConflictState {
  expectedVersion: number;
  serverVersion: number | null;
  message: string;
}

export interface InsertNodeOptions {
  parentId?: NodeId;
  index?: number;
}

/** The component variant the editor is currently editing, if any. */
export interface EditingComponent {
  componentId: ComponentId;
  variantId: VariantId;
  /** The instance on the page that opened this edit session, for "Back to page". */
  instanceId?: NodeId;
}

/** The page or component variant that node operations currently address. */
export interface ActiveScene {
  kind: "page" | "component";
  root: SceneNode;
  target: SceneTarget;
  page: Page | null;
  component: ComponentDefinition | null;
  variant: ComponentVariant | null;
}

export interface ProjectStoreState {
  project: Project | null;
  activePageId: PageId;
  activeBreakpointId: BreakpointId;
  editingComponent: EditingComponent | null;
  selection: NodeId[];
  hoveredNodeId: NodeId | null;
  zoom: number;
  pan: Pan;
  history: HistoryState | null;
  saving: boolean;
  dirty: boolean;
  lastSavedAt: number | null;
  loadState: LoadState;
  error: string | null;
  conflict: ConflictState | null;
  /** Archived project rendered read-only by Preview; null when previewing live. */
  snapshotPreview: Project | null;

  openProject(id: string): Promise<void>;
  /** Archived project versions, newest first. */
  listProjectHistory(): Promise<ProjectSummary[]>;
  /** Loads one archived version for the history dialog. */
  loadProjectHistoryVersion(version: number): Promise<Project | null>;
  /** Restores a snapshot as a new working revision and schedules a save. */
  restoreProjectVersion(snapshot: Project): boolean;
  /** Shows an archived version in Preview without touching the live document. */
  openSnapshotPreview(project: Project): void;
  closeSnapshotPreview(): void;
  createProject(name: string): Promise<void>;
  closeProject(): void;
  setActivePage(pageId: PageId): void;
  /** Duplicates a page and activates the copy; node and effect ids are fresh. */
  duplicatePage(pageId: PageId): PageId | null;
  /** Deletes a page; the last page cannot be deleted and a neighbour is activated. */
  removePage(pageId: PageId): void;
  /** Saves the page as a reusable page template. */
  createPageTemplate(pageId: PageId, name?: string): string | null;
  /** Creates and activates a page from a saved template. */
  addPageFromTemplate(templateId: string, name?: string): PageId | null;
  renamePageTemplate(templateId: string, name: string): boolean;
  removePageTemplate(templateId: string): void;
  setActiveBreakpoint(breakpointId: BreakpointId): void;
  addBreakpoint(name: string, width: number): BreakpointId | null;
  removeBreakpoint(breakpointId: BreakpointId): void;
  /**
   * Adds a guide to the active page and returns its id. Guides are page-level
   * editor metadata: even in component edit mode they write to the active page.
   */
  addGuide(axis: Guide["axis"], position: number): string | null;
  updateGuide(guideId: string, position: number): void;
  removeGuide(guideId: string): void;
  select(nodeId: NodeId, additive?: boolean): void;
  selectMany(nodeIds: NodeId[]): void;
  clearSelection(): void;
  /** Selects every unlocked top-level layer of the active scene. */
  selectAll(): void;
  /** Snapshots the selection (top-level layers) for a later paste. */
  copySelection(): number;
  /** True when the layer clipboard holds at least one node. */
  hasClipboardNodes(): boolean;
  /** Pastes the snapshot with fresh ids; returns the new node ids. */
  pasteClipboard(): NodeId[];
  /** Toggles lock on a layer, or on the whole selection when it is selected. */
  toggleLock(nodeId: NodeId): void;
  /** Toggles visibility on a layer, or on the whole selection when selected. */
  toggleVisibility(nodeId: NodeId): void;
  /** Marks a page-root layer as an overlay, or clears the flag. */
  setNodeOverlay(nodeId: NodeId, settings: OverlaySettings | null): void;
  /** Marks a frame as a collection list/repeater, or clears it. */
  setNodeCmsList(nodeId: NodeId, settings: CmsListSettings | null): void;
  /** Turns a frame in the active component into a named slot; returns the name. */
  makeSlot(nodeId: NodeId): string | null;
  /** Renames a slot across every variant and migrates instance content. */
  renameSlot(nodeId: NodeId, name: string): boolean;
  removeSlot(nodeId: NodeId): void;
  /** Adds a text or frame layer to an instance slot and selects it. */
  addSlotContent(instanceId: NodeId, slotName: string, kind: "frame" | "text"): NodeId | null;
  /** Removes one top-level layer from an instance slot. */
  removeSlotContent(instanceId: NodeId, slotName: string, nodeId: NodeId): void;
  /** Drops per-instance content so the master defaults show again. */
  clearSlotContent(instanceId: NodeId, slotName: string): void;
  /** Moves existing layers from the scene into an instance slot. */
  moveNodesToSlot(nodeIds: NodeId[], instanceId: NodeId, slotName: string): boolean;
  setHovered(nodeId: NodeId | null): void;
  setZoom(zoom: number): void;
  setPan(pan: Pan): void;
  applyRecipe(label: string, recipe: (draft: Draft<Project>) => void, coalesceKey?: string): void;
  updateBox(nodeId: NodeId, patch: DeepPartial<BoxProps>, breakpointId?: BreakpointId): void;
  /**
   * Writes sparse style overrides on a component instance at the active
   * breakpoint. Position and size stay owned by `updateBox`.
   */
  updateInstanceStyle(nodeId: NodeId, patch: DeepPartial<StyleProps>): void;
  /** Removes the selected instance's style overrides at the active breakpoint. */
  resetInstanceStyle(nodeId: NodeId): void;
  /** Removes one style property from the active breakpoint's override layer. */
  resetInstanceStyleProperty(nodeId: NodeId, property: keyof StyleProps): void;
  setNodePositions(updates: Array<{ nodeId: NodeId; x: number; y: number }>, label?: string): void;
  updateText(nodeId: NodeId, patch: DeepPartial<TextProps>): void;
  updateImage(nodeId: NodeId, patch: DeepPartial<ImageProps>): void;
  insertNode(node: SceneNode, options?: InsertNodeOptions): NodeId | null;
  /**
   * Removes one node. The inline text editor uses it to discard a text layer
   * that was left empty, matching Framer (empty text layers never persist).
   */
  removeNodeById(nodeId: NodeId): void;
  deleteSelection(): void;
  duplicateSelection(): NodeId[];
  wrapSelection(
    kind: "frame" | "stack",
    bounds: { x: number; y: number; width: number; height: number },
    positions: Record<NodeId, { x: number; y: number }>,
  ): NodeId | null;
  unwrapSelection(
    nodeId: NodeId,
    childPositions?: Record<NodeId, { x: number; y: number }>,
  ): NodeId[];
  enterComponent(componentId: ComponentId, variantId?: VariantId, instanceId?: NodeId): void;
  exitComponent(): void;
  createComponentFromSelection(
    name?: string,
  ): { componentId: ComponentId; variantId: VariantId; instanceId: NodeId } | null;
  insertComponentInstance(componentId: ComponentId, variantId?: VariantId): NodeId | null;
  /**
   * Creates a code component (id null) or saves an existing one with the
   * compiled source and parsed controls/defaults, in one history entry.
   */
  saveCodeComponent(
    id: CodeComponentId | null,
    input: {
      name: string;
      source: string;
      controls?: CodePropertyControl[];
      defaultProps?: Record<string, CodeComponentPropValue>;
    },
  ): CodeComponentId | null;
  /** Inserts a code component layer into the active page. */
  insertCodeComponent(codeComponentId: CodeComponentId): NodeId | null;
  /** Deletes an unreferenced code component. Returns false when it has layers. */
  deleteCodeComponent(id: CodeComponentId): boolean;
  /** Writes an instance property value on the selected code component layer. */
  setCodeComponentProperty(nodeId: NodeId, name: string, value: CodeComponentPropValue): void;
  /** Clears a code component layer override so the default applies again. */
  clearCodeComponentProperty(nodeId: NodeId, name: string): void;
  /** CMS collections and item CRUD; each edit is one history entry. */
  addCollection(name: string): CollectionId | null;
  renameCollection(id: CollectionId, name: string): void;
  removeCollection(id: CollectionId): boolean;
  addCollectionField(
    collectionId: CollectionId,
    input: {
      name: string;
      type: CollectionFieldType;
      options?: string[];
      referenceCollectionId?: CollectionId;
      multiple?: boolean;
    },
  ): string | null;
  updateCollectionField(
    collectionId: CollectionId,
    fieldId: string,
    patch: {
      name?: string;
      type?: CollectionFieldType;
      options?: string[];
      referenceCollectionId?: CollectionId;
      multiple?: boolean;
    },
  ): boolean;
  removeCollectionField(collectionId: CollectionId, fieldId: string): void;
  addCollectionItem(collectionId: CollectionId): CollectionItemId | null;
  setCollectionItemValue(
    collectionId: CollectionId,
    itemId: CollectionItemId,
    fieldId: string,
    value: CollectionValue,
  ): void;
  removeCollectionItem(collectionId: CollectionId, itemId: CollectionItemId): void;
  /** Creates a dynamic page for a collection and activates it. */
  addCollectionPage(collectionId: CollectionId): PageId | null;
  /** Binds the selected text or image layer to a collection field. */
  setNodeCmsBinding(nodeId: NodeId, binding: CmsBinding | null): void;
  /** Registers an uploaded font file as a project font. */
  addFontAsset(input: AddFontAssetOptions): string | null;
  updateFontAsset(id: string, patch: UpdateFontAssetOptions): boolean;
  removeFontAsset(id: string): void;
  /** Asset folder CRUD and asset assignment. */
  addAssetFolder(name?: string): string | null;
  renameAssetFolder(folderId: string, name: string): boolean;
  removeAssetFolder(folderId: string): void;
  setAssetFolder(assetId: string, folderId: string | null): void;
  /** Updates site-wide options used by publishing. */
  updateSiteSettings(patch: Partial<SiteSettings>): boolean;
  addComponentVariant(): VariantId | null;
  setEditingVariant(variantId: VariantId): void;
  setInstanceVariant(nodeId: NodeId, variantId: VariantId): void;
  replaceComponentInstance(
    nodeId: NodeId,
    componentId: ComponentId,
    variantId?: VariantId,
  ): void;
  /** Detaches an instance into a normal frame with fresh child ids. */
  unlinkComponentInstance(nodeId: NodeId): boolean;
  /** Marks an instance as synced with its component master. */
  syncComponentInstance(nodeId: NodeId): void;
  renameComponentVariant(variantId: VariantId, name: string): void;
  renameComponent(componentId: ComponentId, name: string): void;
  /**
   * Adds a project color style. When `fromSelection` is true and the selected
   * layer has a solid fill or text color, that color seeds the new style;
   * otherwise it defaults to #0099ff at full opacity.
   */
  createColorStyle(fromSelection?: boolean): ColorStyleId | null;
  /** Edits a color style and propagates the value to every linked usage. */
  updateColorStyle(id: ColorStyleId, patch: ColorStylePatch): boolean;
  /** Deletes a color style and detaches every linked usage without recoloring. */
  removeColorStyle(id: ColorStyleId): void;
  /** Applies a color style to the selected layer(s) in the active scene. */
  applyColorStyle(id: ColorStyleId): boolean;
  /**
   * Adds a project text style. When `fromSelection` is true and the selection
   * contains a text layer, its resolved typography seeds the style; otherwise it
   * falls back to the default text style. The source layer is linked in the same
   * history entry.
   */
  createTextStyle(fromSelection?: boolean): TextStyleId | null;
  /** Edits a text style and propagates typography to every linked usage. */
  updateTextStyle(id: TextStyleId, patch: TextStylePatch): boolean;
  /** Deletes a text style and detaches every linked usage without retyping. */
  removeTextStyle(id: TextStyleId): void;
  /** Applies a text style to every selected text layer in the active scene. */
  applyTextStyle(id: TextStyleId): boolean;
  undo(): void;
  redo(): void;
  saveNow(): Promise<void>;
  scheduleSave(): void;
  uploadAsset(file: File | Blob): Promise<Asset | null>;
  publish(adapterId: string, options?: Record<string, unknown>): Promise<PublishResponse | null>;
}

export interface ProjectStoreDeps {
  api?: ProjectApi;
  debounceMs?: number;
  historyLimit?: number;
  now?: () => number;
}

const DEFAULT_DEBOUNCE_MS = 600;
const DEFAULT_HISTORY_LIMIT = 100;

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function conflictFrom(error: ApiError, expectedVersion: number): ConflictState {
  let serverVersion: number | null = null;
  if (isRecord(error.body)) {
    const candidate = error.body.currentVersion ?? error.body.serverVersion ?? error.body.version;
    if (typeof candidate === "number" && Number.isFinite(candidate)) serverVersion = candidate;
  }
  return { expectedVersion, serverVersion, message: error.message };
}

/** The active page, falling back to the first page (e.g. after a reload). */
export function activePageOf(project: Project | null, pageId: PageId): Page | null {
  if (!project) return null;
  return project.pages.find((page) => page.id === pageId) ?? project.pages[0] ?? null;
}

/** The active breakpoint, falling back to the primary one. */
export function activeBreakpointOf(
  project: Project | null,
  breakpointId: BreakpointId,
): Breakpoint | null {
  if (!project) return null;
  return (
    project.breakpoints.find((breakpoint) => breakpoint.id === breakpointId) ??
    project.breakpoints[0] ??
    null
  );
}

/**
 * The scene node operations currently address. Component edit mode resolves the
 * component and variant (explicit, then default, then first); otherwise the
 * active page. Returns null when the project or target does not exist.
 */
export function activeSceneOf(
  project: Project | null,
  pageId: PageId,
  editing: EditingComponent | null,
): ActiveScene | null {
  if (!project) return null;

  if (editing) {
    const component = project.components.find((candidate) => candidate.id === editing.componentId);
    if (!component || component.variants.length === 0) return null;
    const variant =
      component.variants.find((candidate) => candidate.id === editing.variantId) ??
      component.variants.find((candidate) => candidate.id === component.defaultVariantId) ??
      component.variants[0];
    if (!variant) return null;
    return {
      kind: "component",
      root: variant.root,
      target: { componentId: component.id, variantId: variant.id },
      page: null,
      component,
      variant,
    };
  }

  const page = activePageOf(project, pageId);
  if (!page) return null;
  return {
    kind: "page",
    root: page.root,
    target: { pageId: page.id },
    page,
    component: null,
    variant: null,
  };
}

/** Highest selected nodes, so deleting a parent and child does not double-delete. */
function topLevelSelection(root: SceneNode, selection: NodeId[]): NodeId[] {
  const unique = [...new Set(selection)].filter(
    (id) => findNode(root, id) !== null && id !== root.id,
  );
  return unique.filter(
    (id) => !unique.some((other) => other !== id && isSelfOrDescendant(root, other, id)),
  );
}

function defaultInsertParent(root: SceneNode, selection: NodeId[]): NodeId {
  const selectedId = selection[0];
  if (!selectedId) return root.id;
  const node = findNode(root, selectedId);
  if (!node) return root.id;
  if (node.type === "frame") return node.id;
  return findParent(root, selectedId)?.id ?? root.id;
}

/** The selected frame, or the active root when the selection is not a frame. */
function insertComponentParent(root: SceneNode, selection: NodeId[]): NodeId {
  const selectedId = selection[0];
  if (!selectedId) return root.id;
  const node = findNode(root, selectedId);
  return node?.type === "frame" ? node.id : root.id;
}

/** Builds a `SceneTarget & extra` object without losing the target's fields. */
function withTarget<T extends object>(target: SceneTarget, extra: T): SceneTarget & T {
  return { ...target, ...extra } as SceneTarget & T;
}

/** A text node's name is automatic while it mirrors its content, is "Text", or is blank. */
function isAutoTextName(name: string, content: string): boolean {
  return name === content || name === "Text" || name.trim() === "";
}

/** The name a text node gets from its content: its first 24 characters, or "Text". */
function autoTextName(content: string): string {
  const name = content.slice(0, 24).trim();
  return name.length > 0 ? name : "Text";
}

const DEFAULT_COLOR_STYLE = { color: "#0099ff", opacity: 1 } as const;

/** "Color 1", "Color 2", … skipping names already in the project. */
function uniqueColorStyleName(styles: ColorStyle[]): string {
  const taken = new Set(styles.map((style) => style.name.trim().toLowerCase()));
  let index = 1;
  while (taken.has(`color ${index}`)) index += 1;
  return `Color ${index}`;
}

/** "Text style 1", "Text style 2", … skipping names already in the project. */
function uniqueTextStyleName(styles: TextStyle[]): string {
  const taken = new Set(styles.map((style) => style.name.trim().toLowerCase()));
  let index = 1;
  while (taken.has(`text style ${index}`)) index += 1;
  return `Text style ${index}`;
}

const TEXT_STYLE_VALUE_KEYS: ReadonlyArray<keyof TextStyleValues> = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
  "color",
  "align",
  "textTransform",
  "textDecoration",
  "italic",
];

/** True when a patch would leave the saved style untouched. */
function isTextStylePatchNoop(style: TextStyle, patch: TextStylePatch): boolean {
  if (patch.name !== undefined && patch.name.trim() !== style.name) return false;
  if (patch.values === undefined) return true;
  for (const key of TEXT_STYLE_VALUE_KEYS) {
    const value = patch.values[key];
    if (value === undefined) continue;
    const normalized = key === "fontFamily" || key === "color" ? String(value).trim() : value;
    if (normalized !== style.values[key]) return false;
  }
  return true;
}

/** True when a resolved text layer already matches a saved style. */
function textLayerMatchesStyle(
  props: BoxProps & TextProps,
  style: TextStyle,
): boolean {
  if (props.textStyleId !== style.id || props.colorStyleId != null) return false;
  const resolved = textStyleValuesFromText(props.text);
  return TEXT_STYLE_VALUE_KEYS.every((key) => resolved[key] === style.values[key]);
}

export type ProjectStore = UseBoundStore<StoreApi<ProjectStoreState>>;

/**
 * In-session layer clipboard. Like Framer's, it survives selection changes and
 * scene switches. Paste deep-clones with fresh ids each time.
 */
let clipboardNodes: SceneNode[] | null = null;

export function createProjectStore(deps: ProjectStoreDeps = {}): ProjectStore {
  const api = deps.api ?? defaultApi;
  const debounceMs = deps.debounceMs ?? DEFAULT_DEBOUNCE_MS;
  const historyLimit = deps.historyLimit ?? DEFAULT_HISTORY_LIMIT;
  const now = deps.now ?? (() => Date.now());

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let loadToken = 0;

  return create<ProjectStoreState>()((set, get) => {
    const cancelScheduledSave = (): void => {
      if (saveTimer !== null) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
    };

    const newHistory = (project: Project): HistoryState =>
      createHistory(project, { limit: historyLimit });

    const activateProject = (project: Project): void => {
      cancelScheduledSave();
      const normalized = normalizeProject(project);
      const page = normalized.pages[0] ?? null;
      const breakpoint = normalized.breakpoints[0] ?? null;
      set({
        project: normalized,
        history: newHistory(normalized),
        activePageId: page?.id ?? "",
        activeBreakpointId: breakpoint?.id ?? "",
        editingComponent: null,
        selection: [],
        hoveredNodeId: null,
        zoom: 1,
        pan: { x: 0, y: 0 },
        saving: false,
        dirty: false,
        lastSavedAt: now(),
        loadState: "ready",
        error: null,
        conflict: null,
        snapshotPreview: null,
      });
    };

    const currentPage = (): Page | null => {
      const state = get();
      return activePageOf(state.project, state.activePageId);
    };

    const currentScene = (): ActiveScene | null => {
      const state = get();
      return activeSceneOf(state.project, state.activePageId, state.editingComponent);
    };

    const saveNow = async (): Promise<void> => {
      const state = get();
      const project = state.project;
      if (!project || state.saving || state.conflict) return;
      cancelScheduledSave();

      const expectedVersion = project.version;
      set({ saving: true, error: null });

      try {
        const savedProject = await api.saveProject(project.id, project, expectedVersion);
        const current = get();
        // The user switched projects while the request was in flight.
        if (current.project?.id !== project.id) return;
        const editedDuringSave = current.project !== project;
        const lastSavedAt = now();

        if (editedDuringSave && current.project) {
          // Keep local edits but adopt the server's new revision, then save again.
          const merged: Project = {
            ...current.project,
            version: savedProject.version,
            updatedAt: savedProject.updatedAt,
          };
          set({
            project: merged,
            history: current.history ? { ...current.history, project: merged } : newHistory(merged),
            saving: false,
            dirty: true,
            lastSavedAt,
            error: null,
          });
          get().scheduleSave();
          return;
        }

        set({
          project: savedProject,
          history: current.history
            ? { ...current.history, project: savedProject }
            : newHistory(savedProject),
          saving: false,
          dirty: false,
          lastSavedAt,
          error: null,
        });
      } catch (error) {
        if (get().project?.id !== project.id) return;
        if (error instanceof ApiError && error.status === 409) {
          set({
            saving: false,
            conflict: conflictFrom(error, expectedVersion),
            error: error.message,
          });
          return;
        }
        set({ saving: false, error: errorMessage(error) });
      }
    };

    const scheduleSave = (): void => {
      const state = get();
      if (!state.project || state.conflict || state.saving) return;
      cancelScheduledSave();
      saveTimer = setTimeout(() => {
        saveTimer = null;
        void get().saveNow();
      }, debounceMs);
    };

    /** Applies a document operation to history; false when it threw. */
    const runRecipe = (
      label: string,
      recipe: (draft: Draft<Project>) => void,
      coalesceKey?: string,
    ): boolean => {
      const state = get();
      if (!state.project || !state.history) return false;
      try {
        const history =
          coalesceKey === undefined
            ? applyOperation(state.history, label, recipe)
            : applyOperation(state.history, label, recipe, { coalesceKey });
        set({ project: history.project, history, dirty: true, error: null });
        get().scheduleSave();
        return true;
      } catch (error) {
        set({ error: errorMessage(error) });
        return false;
      }
    };

    const applyRecipe = (
      label: string,
      recipe: (draft: Draft<Project>) => void,
      coalesceKey?: string,
    ): void => {
      runRecipe(label, recipe, coalesceKey);
    };

    /** Runs a recipe and returns what it captured; null when it threw. */
    const applyRecipeWithResult = <T>(
      label: string,
      recipe: (draft: Draft<Project>) => T,
    ): T | null => {
      let result: T | null = null;
      const applied = runRecipe(label, (draft) => {
        result = recipe(draft);
      });
      return applied ? result : null;
    };

    const updateBox = (
      nodeId: NodeId,
      patch: DeepPartial<BoxProps>,
      breakpointId?: BreakpointId,
    ): void => {
      const scene = currentScene();
      if (!scene) return;
      const activeBreakpointId = breakpointId ?? get().activeBreakpointId;
      applyRecipe("Update box", (draft) => {
        updateBoxProps(
          draft,
          withTarget(scene.target, { nodeId, breakpointId: activeBreakpointId, patch }),
        );
      });
    };

    /**
     * Writes an instance style override. The no-op check compares against the
     * instance's fully resolved appearance, so restating a master value does not
     * create an override or a history entry.
     */
    const updateInstanceStyle = (nodeId: NodeId, patch: DeepPartial<StyleProps>): void => {
      const state = get();
      const scene = currentScene();
      const project = state.project;
      if (!scene || !project) return;
      const node = findNode(scene.root, nodeId);
      if (node?.type !== "componentInstance") return;

      const breakpointId = state.activeBreakpointId;
      const effective = resolveInstanceBox(project, node, breakpointId);
      if (!effective || partialMatches(effective.style, patch)) return;

      applyRecipe("Update instance style", (draft) => {
        updateInstanceStyleOperation(
          draft,
          withTarget(scene.target, { nodeId, breakpointId, patch }),
        );
      });
    };

    /** Clears the active breakpoint's instance style layer; empty is a no-op. */
    const resetInstanceStyle = (nodeId: NodeId): void => {
      const state = get();
      const scene = currentScene();
      const project = state.project;
      if (!scene || !project) return;
      const node = findNode(scene.root, nodeId);
      if (node?.type !== "componentInstance") return;

      const breakpointId = state.activeBreakpointId;
      if (!hasInstanceStyleOverride(node, breakpointId, project.breakpoints)) return;

      applyRecipe("Reset instance style", (draft) => {
        clearInstanceStyleOverridesOperation(
          draft,
          withTarget(scene.target, { nodeId, breakpointId }),
        );
      });
    };

    const resetInstanceStyleProperty = (
      nodeId: NodeId,
      property: keyof StyleProps,
    ): void => {
      const state = get();
      const scene = currentScene();
      const project = state.project;
      if (!scene || !project) return;
      const node = findNode(scene.root, nodeId);
      if (node?.type !== "componentInstance") return;

      const breakpointId = state.activeBreakpointId;
      const layer = getInstanceStyleOverrideLayer(node, breakpointId, project.breakpoints);
      if (!layer || !(property in layer)) return;

      applyRecipe("Reset instance style property", (draft) => {
        clearInstanceStylePropertyOperation(
          draft,
          withTarget(scene.target, { nodeId, breakpointId, property }),
        );
      });
    };

    const setNodePositions = (
      updates: Array<{ nodeId: NodeId; x: number; y: number }>,
      label = "Set positions",
    ): void => {
      if (updates.length === 0) return;
      const scene = currentScene();
      if (!scene) return;
      const breakpointId = get().activeBreakpointId;
      applyRecipe(label, (draft) => {
        for (const { nodeId, x, y } of updates) {
          updateBoxProps(
            draft,
            withTarget(scene.target, {
              nodeId,
              breakpointId,
              patch: { position: { x, y } },
            }),
          );
        }
      });
    };

    const deleteSelection = (): void => {
      const state = get();
      const scene = currentScene();
      if (!scene || state.selection.length === 0) return;
      const topLevel = topLevelSelection(scene.root, state.selection);
      if (topLevel.length === 0) return;
      const first = topLevel[0];
      const parent = first ? findParent(scene.root, first) : null;
      const slotHost = parent || !first ? null : findSlotContentHost(scene.root, first);
      applyRecipe("Delete selection", (draft) => {
        for (const nodeId of topLevel) {
          removeNode(draft, withTarget(scene.target, { nodeId }));
        }
      });
      set({
        selection: parent ? [parent.id] : slotHost ? [slotHost.instance.id] : [],
        hoveredNodeId: null,
      });
    };

    return {
      project: null,
      activePageId: "",
      activeBreakpointId: "",
      editingComponent: null,
      selection: [],
      hoveredNodeId: null,
      zoom: 1,
      pan: { x: 0, y: 0 },
      history: null,
      saving: false,
      dirty: false,
      lastSavedAt: null,
      loadState: "idle",
      error: null,
      conflict: null,
      snapshotPreview: null,

      async listProjectHistory() {
        const project = get().project;
        if (!project || !api.listProjectHistory) return [];
        try {
          return await api.listProjectHistory(project.id);
        } catch (error) {
          set({ error: errorMessage(error) });
          return [];
        }
      },

      async loadProjectHistoryVersion(version) {
        const project = get().project;
        if (!project || !api.getProjectHistoryVersion) return null;
        try {
          return normalizeProject(await api.getProjectHistoryVersion(project.id, version));
        } catch (error) {
          set({ error: errorMessage(error) });
          return null;
        }
      },

      restoreProjectVersion(snapshot) {
        const state = get();
        const current = state.project;
        if (!current || snapshot.id !== current.id) return false;
        cancelScheduledSave();
        const restored = normalizeProject({
          ...snapshot,
          id: current.id,
          version: current.version,
          createdAt: current.createdAt,
          updatedAt: current.updatedAt,
        });
        const page =
          restored.pages.find((candidate) => candidate.id === state.activePageId) ??
          restored.pages[0] ??
          null;
        const breakpoint =
          restored.breakpoints.find(
            (candidate) => candidate.id === state.activeBreakpointId,
          ) ??
          restored.breakpoints[0] ??
          null;
        set({
          project: restored,
          snapshotPreview: null,
          history: newHistory(restored),
          activePageId: page?.id ?? "",
          activeBreakpointId: breakpoint?.id ?? "",
          editingComponent: null,
          selection: [],
          hoveredNodeId: null,
          dirty: true,
          saving: false,
          lastSavedAt: now(),
          error: null,
          conflict: null,
        });
        get().scheduleSave();
        return true;
      },

      async openProject(id) {
        const token = ++loadToken;
        set({ loadState: "loading", error: null });
        try {
          const project = await api.getProject(id);
          if (token !== loadToken) return;
          activateProject(project);
        } catch (error) {
          if (token !== loadToken) return;
          set({ loadState: "error", error: errorMessage(error) });
        }
      },

      async createProject(name) {
        const token = ++loadToken;
        set({ loadState: "loading", error: null });
        try {
          const project = await api.createProject(name);
          if (token !== loadToken) return;
          activateProject(project);
        } catch (error) {
          if (token !== loadToken) return;
          set({ loadState: "error", error: errorMessage(error) });
        }
      },

      closeProject() {
        loadToken += 1;
        cancelScheduledSave();
        set({
          project: null,
          activePageId: "",
          activeBreakpointId: "",
          editingComponent: null,
          selection: [],
          hoveredNodeId: null,
          zoom: 1,
          pan: { x: 0, y: 0 },
          history: null,
          saving: false,
          dirty: false,
          lastSavedAt: null,
          loadState: "idle",
          error: null,
          conflict: null,
          snapshotPreview: null,
        });
      },

      openSnapshotPreview(snapshot) {
        set({ snapshotPreview: snapshot });
      },

      closeSnapshotPreview() {
        if (get().snapshotPreview !== null) set({ snapshotPreview: null });
      },

      setActivePage(pageId) {
        const state = get();
        const page = state.project ? getPage(state.project, pageId) : undefined;
        if (!page) return;
        set({
          activePageId: page.id,
          editingComponent: null,
          selection: [],
          hoveredNodeId: null,
        });
      },

      duplicatePage(pageId) {
        const copyId = applyRecipeWithResult("Duplicate page", (draft) =>
          duplicatePageOperation(draft, pageId),
        );
        if (copyId === null) return null;
        set({
          activePageId: copyId,
          editingComponent: null,
          selection: [],
          hoveredNodeId: null,
        });
        return copyId;
      },

      removePage(pageId) {
        const state = get();
        const project = state.project;
        if (!project) return;
        const index = project.pages.findIndex((page) => page.id === pageId);
        if (index === -1) return;
        const page = project.pages[index]!;
        if (project.pages.length <= 1) return;
        if (
          page.kind !== "design" &&
          project.pages.filter((candidate) => candidate.kind !== "design").length <= 1
        ) {
          return;
        }
        const fallback = project.pages[index + 1] ?? project.pages[index - 1];
        applyRecipe("Delete page", (draft) => {
          removePageOperation(draft, pageId);
        });
        if (state.activePageId === pageId && fallback) {
          set({
            activePageId: fallback.id,
            editingComponent: null,
            selection: [],
            hoveredNodeId: null,
          });
        }
      },

      createPageTemplate(pageId, name) {
        return applyRecipeWithResult("Save page template", (draft) =>
          createPageTemplateOperation(draft, pageId, { name }),
        );
      },

      addPageFromTemplate(templateId, name) {
        const pageId = applyRecipeWithResult("Add page from template", (draft) =>
          addPageFromTemplateOperation(draft, templateId, { name }),
        );
        if (pageId === null) return null;
        set({
          activePageId: pageId,
          editingComponent: null,
          selection: [],
          hoveredNodeId: null,
        });
        return pageId;
      },

      renamePageTemplate(templateId, name) {
        return runRecipe("Rename page template", (draft) => {
          renamePageTemplateOperation(draft, templateId, name);
        });
      },

      removePageTemplate(templateId) {
        applyRecipe("Remove page template", (draft) => {
          removePageTemplateOperation(draft, templateId);
        });
      },

      setActiveBreakpoint(breakpointId) {
        const state = get();
        if (!state.project?.breakpoints.some((breakpoint) => breakpoint.id === breakpointId)) {
          return;
        }
        set({ activeBreakpointId: breakpointId });
      },

      addBreakpoint(name, width) {
        const breakpointId = applyRecipeWithResult("Add breakpoint", (draft) =>
          addBreakpointOperation(draft, { name, width }),
        );
        if (breakpointId === null) return null;
        set({ activeBreakpointId: breakpointId });
        return breakpointId;
      },

      removeBreakpoint(breakpointId) {
        applyRecipe("Remove breakpoint", (draft) => {
          removeBreakpointOperation(draft, breakpointId);
        });
        const state = get();
        if (!state.project) return;
        // A failed removal (primary, missing) leaves the active breakpoint valid;
        // a successful removal of the active one falls back to the primary.
        const activeStillExists = state.project.breakpoints.some(
          (breakpoint) => breakpoint.id === state.activeBreakpointId,
        );
        if (!activeStillExists) {
          set({ activeBreakpointId: state.project.breakpoints[0]?.id ?? "" });
        }
      },

      addGuide(axis, position) {
        const page = currentPage();
        if (!page) return null;
        const guideId = applyRecipeWithResult("Add guide", (draft) =>
          addGuideOperation(draft, { pageId: page.id, axis, position }),
        );
        return guideId;
      },

      updateGuide(guideId, position) {
        const page = currentPage();
        if (!page) return;
        applyRecipe("Update guide", (draft) => {
          updateGuideOperation(draft, { pageId: page.id, guideId, position });
        });
      },

      removeGuide(guideId) {
        const page = currentPage();
        if (!page) return;
        applyRecipe("Remove guide", (draft) => {
          removeGuideOperation(draft, { pageId: page.id, guideId });
        });
      },

      select(nodeId, additive = false) {
        const scene = currentScene();
        if (scene && !findNode(scene.root, nodeId)) return;
        const selection = get().selection;
        if (!additive) {
          set({ selection: [nodeId] });
          return;
        }
        set({
          selection: selection.includes(nodeId)
            ? selection.filter((id) => id !== nodeId)
            : [...selection, nodeId],
        });
      },

      selectMany(nodeIds) {
        const scene = currentScene();
        if (!scene) return;
        set({ selection: nodeIds.filter((id) => findNode(scene.root, id) !== null) });
      },

      clearSelection() {
        set({ selection: [] });
      },

      selectAll() {
        const scene = currentScene();
        if (!scene || scene.root.type !== "frame") return;
        set({
          selection: scene.root.children
            .filter((child) => child.visible && !child.locked)
            .map((child) => child.id),
        });
      },

      toggleLock(nodeId) {
        const scene = currentScene();
        if (!scene) return;
        const topLevel = topLevelSelection(scene.root, get().selection);
        const ids = topLevel.includes(nodeId) ? topLevel : [nodeId];
        applyRecipe("Lock layer", (draft) => {
          for (const id of ids) {
            const node = findNode(scene.root, id);
            if (node) {
              setNodeLocked(draft, withTarget(scene.target, { nodeId: id }), !node.locked);
            }
          }
        });
      },

      setNodeOverlay(nodeId, settings) {
        const scene = currentScene();
        if (!scene) return;
        applyRecipe(settings ? "Set overlay" : "Remove overlay", (draft) => {
          setNodeOverlayOperation(draft, withTarget(scene.target, { nodeId }), settings);
        });
      },

      setNodeCmsList(nodeId, settings) {
        const scene = currentScene();
        if (!scene) return;
        applyRecipe(settings ? "Set collection list" : "Remove collection list", (draft) => {
          setNodeCmsListOperation(draft, withTarget(scene.target, { nodeId }), settings);
        });
      },

      makeSlot(nodeId) {
        const scene = currentScene();
        if (!scene || scene.kind !== "component" || !scene.component) return null;
        const node = findNode(scene.root, nodeId);
        if (!node || node.type !== "frame") return null;
        if (findSlotContentHost(scene.root, nodeId)) return null;

        const names = new Set<string>();
        const visit = (candidate: SceneNode): void => {
          if (candidate.type !== "frame") return;
          if (candidate.slotName) names.add(candidate.slotName);
          for (const child of candidate.children) visit(child);
        };
        visit(scene.root);
        let name = "Slot";
        let suffix = 2;
        while (names.has(name)) {
          name = `Slot ${suffix}`;
          suffix += 1;
        }

        return applyRecipeWithResult("Make slot", (draft) => {
          setNodeSlotOperation(draft, withTarget(scene.target, { nodeId }), name);
          return name;
        });
      },

      renameSlot(nodeId, name) {
        const scene = currentScene();
        if (!scene || scene.kind !== "component" || !scene.component) return false;
        const componentId = scene.component.id;
        return (
          applyRecipeWithResult("Rename slot", (draft) => {
            renameComponentSlotOperation(draft, { componentId, nodeId, name });
            return true;
          }) === true
        );
      },

      removeSlot(nodeId) {
        const scene = currentScene();
        if (!scene || scene.kind !== "component") return;
        const node = findNode(scene.root, nodeId);
        if (!node || node.type !== "frame" || !node.slotName) return;
        applyRecipe("Remove slot", (draft) => {
          setNodeSlotOperation(draft, withTarget(scene.target, { nodeId }), null);
        });
      },

      addSlotContent(instanceId, slotName, kind) {
        const scene = currentScene();
        const project = get().project;
        if (!scene || !project) return null;
        const instance = findNode(scene.root, instanceId);
        if (!instance || instance.type !== "componentInstance") return null;
        const component = project.components.find(
          (candidate) => candidate.id === instance.componentId,
        );
        if (!component || !componentSlotNames(component).includes(slotName)) return null;

        const node =
          kind === "text"
            ? createText({ content: "" })
            : createFrame({
                name: "Frame",
                props: {
                  size: {
                    width: { mode: "fixed", value: 200 },
                    height: { mode: "fixed", value: 120 },
                  },
                },
              });
        applyRecipe("Add slot content", (draft) => {
          appendInstanceSlotContentOperation(
            draft,
            withTarget(scene.target, { nodeId: instanceId }),
            slotName,
            node,
          );
        });
        set({ selection: [node.id], hoveredNodeId: null });
        return node.id;
      },

      removeSlotContent(instanceId, slotName, nodeId) {
        const scene = currentScene();
        if (!scene) return;
        applyRecipe("Remove slot content", (draft) => {
          removeInstanceSlotContentOperation(
            draft,
            withTarget(scene.target, { nodeId: instanceId }),
            slotName,
            nodeId,
          );
        });
        const selection = get().selection;
        set({
          selection: selection.includes(nodeId) ? [instanceId] : selection,
          hoveredNodeId: null,
        });
      },

      clearSlotContent(instanceId, slotName) {
        const scene = currentScene();
        if (!scene) return;
        applyRecipe("Reset slot content", (draft) => {
          setInstanceSlotContentOperation(
            draft,
            withTarget(scene.target, { nodeId: instanceId }),
            slotName,
            null,
          );
        });
      },

      moveNodesToSlot(nodeIds, instanceId, slotName) {
        const scene = currentScene();
        if (!scene || nodeIds.length === 0) return false;
        const moved =
          applyRecipeWithResult("Move to slot", (draft) => {
            moveNodesToInstanceSlotOperation(
              draft,
              withTarget(scene.target, { nodeId: instanceId }),
              slotName,
              nodeIds,
            );
            return true;
          }) === true;
        if (moved) {
          set({ selection: [...new Set(nodeIds)], hoveredNodeId: null });
        }
        return moved;
      },

      toggleVisibility(nodeId) {
        const scene = currentScene();
        if (!scene) return;
        const topLevel = topLevelSelection(scene.root, get().selection);
        const ids = topLevel.includes(nodeId) ? topLevel : [nodeId];
        applyRecipe("Hide layer", (draft) => {
          for (const id of ids) {
            const node = findNode(scene.root, id);
            if (node) {
              setNodeVisible(draft, withTarget(scene.target, { nodeId: id }), !node.visible);
            }
          }
        });
      },

      hasClipboardNodes() {
        return (clipboardNodes?.length ?? 0) > 0;
      },

      copySelection() {
        const state = get();
        const scene = currentScene();
        if (!scene) return 0;
        const topLevel = topLevelSelection(scene.root, state.selection);
        if (topLevel.length === 0) return 0;
        const nodes: SceneNode[] = [];
        for (const nodeId of topLevel) {
          const node = findNode(scene.root, nodeId);
          if (node) nodes.push(structuredClone(node));
        }
        clipboardNodes = nodes.length > 0 ? nodes : null;
        return nodes.length;
      },

      pasteClipboard() {
        const scene = currentScene();
        if (!scene || scene.root.type !== "frame" || !clipboardNodes) return [];
        // Framer pastes into the selected container, or beside a selected
        // layer; with nothing selected it lands on the scene root.
        let parentId: NodeId = scene.root.id;
        const state = get();
        const selectedId = state.selection.length === 1 ? state.selection[0] : undefined;
        const selected = selectedId ? findNode(scene.root, selectedId) : null;
        const slotHost =
          selected && selected.id !== scene.root.id
            ? findSlotContentHost(scene.root, selected.id)
            : null;
        if (selected && selected.id !== scene.root.id && !slotHost) {
          parentId =
            selected.type === "frame"
              ? selected.id
              : (findParent(scene.root, selected.id)?.id ?? scene.root.id);
        }
        const clones = cloneNodesForPaste(clipboardNodes);
        applyRecipe("Paste", (draft) => {
          for (const node of clones) {
            if (slotHost) {
              appendInstanceSlotContentOperation(
                draft,
                withTarget(scene.target, { nodeId: slotHost.instance.id }),
                slotHost.slotName,
                node,
              );
              continue;
            }
            insertNodeOperation(draft, withTarget(scene.target, { parentId, node }));
          }
        });
        const ids = clones.map((node) => node.id);
        set({ selection: ids });
        return ids;
      },

      setHovered(nodeId) {
        if (nodeId !== null) {
          const scene = currentScene();
          if (scene && !findNode(scene.root, nodeId)) return;
        }
        set({ hoveredNodeId: nodeId });
      },

      setZoom(zoom) {
        if (!Number.isFinite(zoom)) return;
        set({ zoom: Math.min(4, Math.max(0.1, zoom)) });
      },

      setPan(pan) {
        set({ pan: { x: pan.x, y: pan.y } });
      },

      applyRecipe,

      updateBox,

      updateInstanceStyle,

      resetInstanceStyle,
      resetInstanceStyleProperty,

      setNodePositions,

      updateText(nodeId, patch) {
        const state = get();
        const scene = activeSceneOf(state.project, state.activePageId, state.editingComponent);
        const project = state.project;
        if (!scene || !project) return;
        const breakpointId = state.activeBreakpointId;

        // Manual typography edits detach the text style; manual color edits
        // detach both links. Style-application callers set the id explicitly.
        let nextPatch = patch;
        const typographyEdit =
          patch.text !== undefined &&
          TEXT_STYLE_VALUE_KEYS.some((key) => patch.text?.[key] !== undefined);
        if (
          typographyEdit &&
          patch.textStyleId === undefined &&
          patch.colorStyleId === undefined
        ) {
          nextPatch = { ...patch, textStyleId: null };
          if (patch.text?.color !== undefined) {
            nextPatch = { ...nextPatch, colorStyleId: null };
          }
        }

        // Detaching at a smaller breakpoint must freeze the resolved
        // typography, not just drop the id: otherwise later style edits still
        // flow through the linked base values beneath the sparse override.
        const detachNode = findNode(scene.root, nodeId);
        if (detachNode?.type === "text" && nextPatch.textStyleId === null) {
          const resolved = resolveNodeProps<BoxProps & TextProps>(
            detachNode,
            breakpointId,
            project.breakpoints,
          );
          if (resolved.textStyleId != null) {
            nextPatch = {
              ...nextPatch,
              text: {
                ...textStyleValuesFromText(resolved.text),
                ...(nextPatch.text ?? {}),
              },
            };
          }
        }

        // Content edits auto-rename a node whose name still mirrors its text.
        let autoName: string | null = null;
        const nextContent = patch.text?.content;
        if (nextContent !== undefined) {
          const node = findNode(scene.root, nodeId);
          if (node?.type === "text") {
            const currentContent = resolveNodeProps(node, breakpointId, project.breakpoints).text
              .content;
            if (nextContent !== currentContent && isAutoTextName(node.name, currentContent)) {
              autoName = autoTextName(nextContent);
            }
          }
        }

        applyRecipe("Update text", (draft) => {
          updateTextProps(draft, withTarget(scene.target, { nodeId, breakpointId, patch: nextPatch }));
          if (autoName !== null) {
            renameNode(draft, withTarget(scene.target, { nodeId }), autoName);
          }
        });
      },

      updateImage(nodeId, patch) {
        const scene = currentScene();
        if (!scene) return;
        const breakpointId = get().activeBreakpointId;
        applyRecipe("Update image", (draft) => {
          updateImageProps(draft, withTarget(scene.target, { nodeId, breakpointId, patch }));
        });
      },

      insertNode(node, options = {}) {
        const scene = currentScene();
        if (!scene) return null;
        if (options.parentId === undefined) {
          // Drawing while top-level slot content is selected appends to that
          // slot; the content has no frame parent for defaultInsertParent.
          const selectedId = get().selection[0];
          const host = selectedId ? findSlotContentHost(scene.root, selectedId) : null;
          if (host) {
            applyRecipe("Insert node", (draft) => {
              appendInstanceSlotContentOperation(
                draft,
                withTarget(scene.target, { nodeId: host.instance.id }),
                host.slotName,
                node,
              );
            });
            set({ selection: [node.id] });
            return node.id;
          }
        }
        const parentId = options.parentId ?? defaultInsertParent(scene.root, get().selection);
        applyRecipe("Insert node", (draft) => {
          insertNodeOperation(
            draft,
            withTarget(scene.target, { parentId, node, index: options.index }),
          );
        });
        set({ selection: [node.id] });
        return node.id;
      },

      removeNodeById(nodeId) {
        const scene = currentScene();
        if (!scene) return;
        const node = findNode(scene.root, nodeId);
        if (!node || node.id === scene.root.id) return;
        const parent = findParent(scene.root, nodeId);
        const slotHost = parent ? null : findSlotContentHost(scene.root, nodeId);
        applyRecipe("Remove node", (draft) => {
          removeNode(draft, withTarget(scene.target, { nodeId }));
        });
        set({
          selection: parent ? [parent.id] : slotHost ? [slotHost.instance.id] : [],
          hoveredNodeId: null,
        });
      },

      deleteSelection,

      duplicateSelection() {
        const state = get();
        const scene = currentScene();
        if (!scene) return [];
        const topLevel = topLevelSelection(scene.root, state.selection);
        const newIds: NodeId[] = [];
        if (topLevel.length === 0) return newIds;
        applyRecipe("Duplicate selection", (draft) => {
          for (const nodeId of topLevel) {
            newIds.push(duplicateNode(draft, withTarget(scene.target, { nodeId })));
          }
        });
        set({ selection: newIds });
        return newIds;
      },

      wrapSelection(kind, bounds, positions) {
        const state = get();
        const scene = currentScene();
        if (!scene) return null;
        const nodeIds = topLevelSelection(scene.root, state.selection);
        if (nodeIds.length === 0) return null;

        const frameId = applyRecipeWithResult(
          kind === "stack" ? "Wrap in stack" : "Wrap in frame",
          (draft) =>
            wrapNodes(draft, withTarget(scene.target, { nodeIds, kind, bounds, positions })),
        );
        if (frameId === null) return null;
        set({ selection: [frameId] });
        return frameId;
      },

      unwrapSelection(nodeId, childPositions) {
        const scene = currentScene();
        if (!scene) return [];
        const parent = findParent(scene.root, nodeId);

        const moved = applyRecipeWithResult("Remove frame", (draft) =>
          unwrapNode(draft, withTarget(scene.target, { nodeId, childPositions })),
        );
        if (moved === null) return [];
        set({ selection: moved.length > 0 ? moved : parent ? [parent.id] : [] });
        return moved;
      },

      enterComponent(componentId, variantId, instanceId) {
        const state = get();
        const project = state.project;
        if (!project) return;
        const component = project.components.find((candidate) => candidate.id === componentId);
        if (!component || component.variants.length === 0) return;
        const variant =
          variantId !== undefined
            ? component.variants.find((candidate) => candidate.id === variantId)
            : (component.variants.find(
                (candidate) => candidate.id === component.defaultVariantId,
              ) ?? component.variants[0]);
        if (!variant) return;
        const editing: EditingComponent = { componentId: component.id, variantId: variant.id };
        if (instanceId !== undefined) editing.instanceId = instanceId;
        set({ editingComponent: editing, selection: [], hoveredNodeId: null });
      },

      exitComponent() {
        const state = get();
        const editing = state.editingComponent;
        if (!editing) return;
        let selection: NodeId[] = [];
        if (editing.instanceId !== undefined) {
          const pageScene = activeSceneOf(state.project, state.activePageId, null);
          if (pageScene && findNode(pageScene.root, editing.instanceId) !== null) {
            selection = [editing.instanceId];
          }
        }
        set({ editingComponent: null, selection, hoveredNodeId: null });
      },

      createComponentFromSelection(name) {
        const state = get();
        const scene = currentScene();
        if (!scene) return null;
        if (state.selection.length !== 1) return null;
        const nodeId = state.selection[0];
        if (nodeId === undefined || nodeId === scene.root.id) return null;

        const result = applyRecipeWithResult("Create component", (draft) =>
          createComponentFromNode(draft, withTarget(scene.target, { nodeId, name })),
        );
        if (!result) return null;
        set({
          editingComponent: {
            componentId: result.componentId,
            variantId: result.variantId,
            instanceId: result.instanceId,
          },
          selection: [],
          hoveredNodeId: null,
        });
        return result;
      },

      insertComponentInstance(componentId, variantId) {
        const state = get();
        const scene = currentScene();
        if (!scene) return null;
        const parentId = insertComponentParent(scene.root, state.selection);
        const instanceId = applyRecipeWithResult("Insert component instance", (draft) =>
          insertComponentInstanceOperation(draft, {
            target: scene.target,
            parentId,
            componentId,
            variantId,
          }),
        );
        if (instanceId === null) return null;
        set({ selection: [instanceId] });
        return instanceId;
      },

      saveCodeComponent(id, input) {
        const state = get();
        if (!state.project) return null;
        if (id === null) {
          const name = input.name.trim() || "Code Component";
          return applyRecipeWithResult("Create code component", (draft) => {
            const created = addCodeComponentOperation(draft, { name });
            updateCodeComponentOperation(draft, created, {
              name,
              source: input.source,
              controls: input.controls ?? [],
              defaultProps: input.defaultProps ?? {},
            });
            return created;
          });
        }
        return applyRecipeWithResult("Save code component", (draft) => {
          updateCodeComponentOperation(draft, id, {
            name: input.name,
            source: input.source,
            controls: input.controls ?? [],
            defaultProps: input.defaultProps ?? {},
          });
          return id;
        });
      },

      insertCodeComponent(codeComponentId) {
        const state = get();
        const scene = currentScene();
        if (!scene || scene.kind !== "page") return null;
        const parentId = insertComponentParent(scene.root, state.selection);
        const nodeId = applyRecipeWithResult("Insert code component", (draft) =>
          insertCodeComponentNodeOperation(draft, {
            pageId: state.activePageId,
            parentId,
            codeComponentId,
          }),
        );
        if (nodeId === null) return null;
        set({ selection: [nodeId] });
        return nodeId;
      },

      deleteCodeComponent(id) {
        return runRecipe("Delete code component", (draft) => {
          removeCodeComponentOperation(draft, id);
        });
      },

      setCodeComponentProperty(nodeId, name, value) {
        const scene = currentScene();
        if (!scene) return;
        applyRecipe("Set code component property", (draft) => {
          setCodeComponentPropertyValueOperation(
            draft,
            withTarget(scene.target, { nodeId }),
            name,
            value,
          );
        });
      },

      clearCodeComponentProperty(nodeId, name) {
        const scene = currentScene();
        if (!scene) return;
        applyRecipe("Clear code component property", (draft) => {
          removeCodeComponentPropertyValueOperation(
            draft,
            withTarget(scene.target, { nodeId }),
            name,
          );
        });
      },

      addCollection(name) {
        return applyRecipeWithResult("Add collection", (draft) =>
          addCollectionOperation(draft, { name }),
        );
      },

      renameCollection(id, name) {
        applyRecipe("Rename collection", (draft) => {
          renameCollectionOperation(draft, { collectionId: id, name });
        });
      },

      removeCollection(id) {
        return runRecipe("Remove collection", (draft) => {
          removeCollectionOperation(draft, id);
        });
      },

      addCollectionField(collectionId, input) {
        return applyRecipeWithResult("Add field", (draft) =>
          addCollectionFieldOperation(draft, {
            collectionId,
            name: input.name,
            type: input.type,
            ...(input.options === undefined ? {} : { options: input.options }),
            ...(input.referenceCollectionId === undefined
              ? {}
              : { referenceCollectionId: input.referenceCollectionId }),
            ...(input.multiple === undefined ? {} : { multiple: input.multiple }),
          }),
        );
      },

      updateCollectionField(collectionId, fieldId, patch) {
        return runRecipe("Update field", (draft) => {
          updateCollectionFieldOperation(draft, { collectionId, fieldId, ...patch });
        });
      },

      removeCollectionField(collectionId, fieldId) {
        applyRecipe("Remove field", (draft) => {
          removeCollectionFieldOperation(draft, { collectionId, fieldId });
        });
      },

      addCollectionItem(collectionId) {
        return applyRecipeWithResult("Add item", (draft) =>
          addCollectionItemOperation(draft, { collectionId }),
        );
      },

      setCollectionItemValue(collectionId, itemId, fieldId, value) {
        applyRecipe(
          "Set CMS value",
          (draft) => {
            setCollectionItemValueOperation(draft, {
              collectionId,
              itemId,
              fieldId,
              value,
            });
          },
          `cms:${itemId}:${fieldId}`,
        );
      },

      removeCollectionItem(collectionId, itemId) {
        applyRecipe("Remove item", (draft) => {
          removeCollectionItemOperation(draft, { collectionId, itemId });
        });
      },

      addCollectionPage(collectionId) {
        const pageId = applyRecipeWithResult("Add collection page", (draft) =>
          addCollectionPageOperation(draft, { collectionId }),
        );
        if (pageId !== null) {
          set({ activePageId: pageId, selection: [], editingComponent: null, hoveredNodeId: null });
        }
        return pageId;
      },

      setNodeCmsBinding(nodeId, binding) {
        const scene = currentScene();
        if (!scene) return;
        applyRecipe("Set CMS binding", (draft) => {
          setNodeCmsBindingOperation(draft, withTarget(scene.target, { nodeId }), binding);
        });
      },

      addFontAsset(input) {
        return applyRecipeWithResult("Add font", (draft) =>
          addFontAssetOperation(draft, input),
        );
      },

      updateFontAsset(id, patch) {
        return runRecipe("Update font", (draft) => {
          updateFontAssetOperation(draft, id, patch);
        });
      },

      removeFontAsset(id) {
        applyRecipe("Remove font", (draft) => {
          removeFontAssetOperation(draft, id);
        });
      },

      addAssetFolder(name) {
        return applyRecipeWithResult("Add asset folder", (draft) =>
          addAssetFolderOperation(draft, { name }),
        );
      },

      renameAssetFolder(folderId, name) {
        return runRecipe("Rename asset folder", (draft) => {
          renameAssetFolderOperation(draft, folderId, name);
        });
      },

      removeAssetFolder(folderId) {
        applyRecipe("Remove asset folder", (draft) => {
          removeAssetFolderOperation(draft, folderId);
        });
      },

      setAssetFolder(assetId, folderId) {
        applyRecipe("Move asset", (draft) => {
          setAssetFolderOperation(draft, assetId, folderId);
        });
      },

      updateSiteSettings(patch) {
        return runRecipe("Update site settings", (draft) => {
          updateSiteSettingsOperation(draft, patch);
        });
      },

      addComponentVariant() {
        const state = get();
        const editing = state.editingComponent;
        if (!editing) return null;
        const variantId = applyRecipeWithResult("Add variant", (draft) =>
          addComponentVariantOperation(draft, {
            componentId: editing.componentId,
            fromVariantId: editing.variantId,
          }),
        );
        if (variantId === null) return null;
        set({
          editingComponent: { ...editing, variantId },
          selection: [],
          hoveredNodeId: null,
        });
        return variantId;
      },

      setEditingVariant(variantId) {
        const state = get();
        const editing = state.editingComponent;
        if (!editing) return;
        const component = state.project?.components.find(
          (candidate) => candidate.id === editing.componentId,
        );
        if (!component?.variants.some((variant) => variant.id === variantId)) return;
        set({
          editingComponent: { ...editing, variantId },
          selection: [],
          hoveredNodeId: null,
        });
      },

      setInstanceVariant(nodeId, variantId) {
        const scene = currentScene();
        if (!scene) return;
        applyRecipe("Set instance variant", (draft) => {
          setInstanceVariantOperation(draft, withTarget(scene.target, { nodeId }), variantId);
        });
      },

      replaceComponentInstance(nodeId, componentId, variantId) {
        const scene = currentScene();
        if (!scene) return;
        applyRecipe("Replace component", (draft) => {
          replaceComponentInstanceOperation(
            draft,
            withTarget(scene.target, { nodeId }),
            componentId,
            variantId,
          );
        });
      },

      syncComponentInstance(nodeId) {
        const scene = currentScene();
        if (!scene) return;
        applyRecipe("Update component instance", (draft) => {
          syncComponentInstanceOperation(draft, withTarget(scene.target, { nodeId }));
        });
      },

      unlinkComponentInstance(nodeId) {
        const state = get();
        const project = state.project;
        const scene = currentScene();
        if (!project || !scene) return false;
        const instance = findNode(scene.root, nodeId);
        if (!instance || instance.type !== "componentInstance") return false;
        const resolved = resolveComponentInstance(project, instance);
        if (!resolved) return false;
        applySlotContents(resolved.root, instance.slotContents);
        const cloned = cloneNodesForPaste([resolved.root])[0];
        if (!cloned || cloned.type !== "frame") return false;
        const frame = cloned;
        frame.id = instance.id;
        frame.name = instance.name;
        frame.visible = instance.visible;
        frame.locked = instance.locked;
        if (instance.interactions !== undefined) {
          frame.interactions = structuredClone(instance.interactions);
        }
        if (instance.cmsBinding !== undefined) {
          frame.cmsBinding = structuredClone(instance.cmsBinding);
        }
        for (const [index, breakpoint] of project.breakpoints.entries()) {
          const box = resolveInstanceBox(project, instance, breakpoint.id, resolved.root);
          if (!box) continue;
          if (index === 0) frame.responsive.base = box;
          else frame.responsive.overrides[breakpoint.id] = box;
        }
        return runRecipe("Detach component", (draft) => {
          replaceNodeOperation(draft, withTarget(scene.target, { nodeId }), frame);
        });
      },

      renameComponentVariant(variantId, name) {
        const state = get();
        const project = state.project;
        if (!project) return;
        const editing = state.editingComponent;
        const editingComponent = editing
          ? project.components.find((candidate) => candidate.id === editing.componentId)
          : undefined;
        const owner =
          editingComponent?.variants.some((variant) => variant.id === variantId) === true
            ? editingComponent
            : project.components.find((component) =>
                component.variants.some((variant) => variant.id === variantId),
              );
        if (!owner) return;
        applyRecipe("Rename variant", (draft) => {
          renameComponentVariantOperation(draft, {
            componentId: owner.id,
            variantId,
            name,
          });
        });
      },

      renameComponent(componentId, name) {
        applyRecipe("Rename component", (draft) => {
          renameComponentOperation(draft, { componentId, name });
        });
      },

      createColorStyle(fromSelection = true) {
        const state = get();
        const project = state.project;
        const scene = currentScene();
        if (!project) return null;

        let seed: { color: string; opacity: number } = { ...DEFAULT_COLOR_STYLE };
        // Creating a style from a layer links that layer to the new style, the
        // way Framer does when a style is saved from the color picker.
        let seedTarget: { nodeId: NodeId; type: "frame" | "text" | "instance" } | null = null;
        if (fromSelection && scene) {
          const selectedId = state.selection[0];
          const node = selectedId ? findNode(scene.root, selectedId) : null;
          if (node?.type === "text") {
            const props = resolveNodeProps<BoxProps & TextProps>(
              node,
              state.activeBreakpointId,
              project.breakpoints,
            );
            seed = { color: props.text.color, opacity: 1 };
            seedTarget = { nodeId: node.id, type: "text" };
          } else if (node?.type === "frame") {
            const props = resolveNodeProps<BoxProps>(
              node,
              state.activeBreakpointId,
              project.breakpoints,
            );
            if (props.style.fill?.type === "solid") {
              seed = { color: props.style.fill.color, opacity: props.style.fill.opacity };
              seedTarget = { nodeId: node.id, type: "frame" };
            }
          } else if (node?.type === "componentInstance") {
            const box = resolveInstanceBox(project, node, state.activeBreakpointId);
            if (box?.style.fill?.type === "solid") {
              seed = { color: box.style.fill.color, opacity: box.style.fill.opacity };
              seedTarget = { nodeId: node.id, type: "instance" };
            }
          }
        }

        const name = uniqueColorStyleName(project.colorStyles);
        const breakpointId = state.activeBreakpointId;
        return applyRecipeWithResult("Create color style", (draft) => {
          const id = addColorStyleOperation(draft, { name, ...seed });
          if (seedTarget && scene) {
            if (seedTarget.type === "text") {
              updateTextProps(
                draft,
                withTarget(scene.target, {
                  nodeId: seedTarget.nodeId,
                  breakpointId,
                  patch: {
                    text: { color: seed.color },
                    colorStyleId: id,
                  },
                }),
              );
            } else if (seedTarget.type === "instance") {
              updateInstanceStyleOperation(
                draft,
                withTarget(scene.target, {
                  nodeId: seedTarget.nodeId,
                  breakpointId,
                  patch: {
                    fill: {
                      type: "solid",
                      color: seed.color,
                      opacity: seed.opacity,
                      styleId: id,
                    },
                  },
                }),
              );
            } else {
              updateBoxProps(
                draft,
                withTarget(scene.target, {
                  nodeId: seedTarget.nodeId,
                  breakpointId,
                  patch: {
                    style: {
                      fill: {
                        type: "solid",
                        color: seed.color,
                        opacity: seed.opacity,
                        styleId: id,
                      },
                    },
                  },
                }),
              );
            }
          }
          return id;
        });
      },

      updateColorStyle(id, patch) {
        const style = get().project?.colorStyles.find((candidate) => candidate.id === id);
        if (style) {
          const nextName = patch.name === undefined ? style.name : patch.name.trim();
          const nextColor = patch.color === undefined ? style.color : patch.color.trim();
          const nextOpacity = patch.opacity === undefined ? style.opacity : patch.opacity;
          // Saving an unchanged inline editor must not create an undo step.
          if (
            nextName === style.name &&
            nextColor === style.color &&
            nextOpacity === style.opacity
          ) {
            return true;
          }
        }
        return runRecipe("Update color style", (draft) => {
          updateColorStyleOperation(draft, id, patch);
        });
      },

      removeColorStyle(id) {
        applyRecipe("Remove color style", (draft) => {
          removeColorStyleOperation(draft, id);
        });
      },

      applyColorStyle(id) {
        const state = get();
        const scene = currentScene();
        const project = state.project;
        if (!scene || !project) {
          set({ error: "Open a page before applying a color style." });
          return false;
        }
        const style = project.colorStyles.find((candidate) => candidate.id === id);
        if (!style) {
          set({ error: `Color style "${id}" was not found.` });
          return false;
        }

        const targets = state.selection.flatMap((nodeId) => {
          const node = findNode(scene.root, nodeId);
          if (!node) return [];
          if (node.type !== "frame" && node.type !== "text" && node.type !== "componentInstance") {
            return [];
          }
          return [{ nodeId, type: node.type }];
        });
        if (targets.length === 0) {
          set({ error: "Select a frame or text layer to apply a color style." });
          return false;
        }

        const breakpointId = state.activeBreakpointId;
        const alreadyApplied = targets.every((target) => {
          const node = findNode(scene.root, target.nodeId);
          if (node?.type === "text") {
            const props = resolveNodeProps<BoxProps & TextProps>(
              node,
              breakpointId,
              project.breakpoints,
            );
            return props.colorStyleId === style.id && props.text.color === style.color;
          }
          if (node?.type !== "frame" && node?.type !== "componentInstance") return false;
          const fill =
            node.type === "componentInstance"
              ? resolveInstanceBox(project, node, breakpointId)?.style.fill
              : resolveNodeProps<BoxProps>(node, breakpointId, project.breakpoints).style.fill;
          return (
            fill?.type === "solid" &&
            fill.styleId === style.id &&
            fill.color === style.color &&
            fill.opacity === style.opacity
          );
        });
        // Clicking an already-applied swatch should not add an undo step.
        if (alreadyApplied) return true;

        return runRecipe("Apply color style", (draft) => {
          for (const target of targets) {
            if (target.type === "text") {
              updateTextProps(
                draft,
                withTarget(scene.target, {
                  nodeId: target.nodeId,
                  breakpointId,
                  patch: {
                    text: { color: style.color },
                    colorStyleId: style.id,
                  },
                }),
              );
            } else if (target.type === "componentInstance") {
              updateInstanceStyleOperation(
                draft,
                withTarget(scene.target, {
                  nodeId: target.nodeId,
                  breakpointId,
                  patch: {
                    fill: {
                      type: "solid",
                      color: style.color,
                      opacity: style.opacity,
                      styleId: style.id,
                    },
                  },
                }),
              );
            } else {
              updateBoxProps(
                draft,
                withTarget(scene.target, {
                  nodeId: target.nodeId,
                  breakpointId,
                  patch: {
                    style: {
                      fill: {
                        type: "solid",
                        color: style.color,
                        opacity: style.opacity,
                        styleId: style.id,
                      },
                    },
                  },
                }),
              );
            }
          }
        });
      },

      createTextStyle(fromSelection = true) {
        const state = get();
        const project = state.project;
        const scene = currentScene();
        if (!project) return null;

        let values: TextStyleValues = textStyleValuesFromText(defaultTextProps().text);
        // Creating a style from a text layer links that layer to the new style,
        // the way Framer does when a text style is saved from the selection.
        let seedNodeId: NodeId | null = null;
        if (fromSelection && scene) {
          for (const nodeId of state.selection) {
            const node = findNode(scene.root, nodeId);
            if (node?.type !== "text") continue;
            const props = resolveNodeProps<BoxProps & TextProps>(
              node,
              state.activeBreakpointId,
              project.breakpoints,
            );
            values = textStyleValuesFromText(props.text);
            seedNodeId = nodeId;
            break;
          }
        }

        const name = uniqueTextStyleName(project.textStyles);
        const breakpointId = state.activeBreakpointId;
        return applyRecipeWithResult("Create text style", (draft) => {
          const id = addTextStyleOperation(draft, { name, values });
          if (seedNodeId && scene) {
            updateTextProps(
              draft,
              withTarget(scene.target, {
                nodeId: seedNodeId,
                breakpointId,
                patch: {
                  text: values,
                  textStyleId: id,
                  colorStyleId: null,
                },
              }),
            );
          }
          return id;
        });
      },

      updateTextStyle(id, patch) {
        const style = get().project?.textStyles.find((candidate) => candidate.id === id);
        if (style && isTextStylePatchNoop(style, patch)) return true;
        return runRecipe("Update text style", (draft) => {
          updateTextStyleOperation(draft, id, patch);
        });
      },

      removeTextStyle(id) {
        applyRecipe("Remove text style", (draft) => {
          removeTextStyleOperation(draft, id);
        });
      },

      applyTextStyle(id) {
        const state = get();
        const scene = currentScene();
        const project = state.project;
        if (!scene || !project) {
          set({ error: "Open a page before applying a text style." });
          return false;
        }
        const style = project.textStyles.find((candidate) => candidate.id === id);
        if (!style) {
          set({ error: `Text style "${id}" was not found.` });
          return false;
        }

        const targetNodes: TextNode[] = [];
        for (const nodeId of state.selection) {
          const node = findNode(scene.root, nodeId);
          if (node?.type !== "text") {
            set({ error: "Select text layers to apply a text style." });
            return false;
          }
          targetNodes.push(node);
        }
        if (targetNodes.length === 0) {
          set({ error: "Select a text layer to apply a text style." });
          return false;
        }

        const breakpointId = state.activeBreakpointId;
        const alreadyApplied = targetNodes.every((node) =>
          textLayerMatchesStyle(
            resolveNodeProps<BoxProps & TextProps>(node, breakpointId, project.breakpoints),
            style,
          ),
        );
        // Re-applying the same style must not add an undo step.
        if (alreadyApplied) return true;

        return runRecipe("Apply text style", (draft) => {
          for (const node of targetNodes) {
            updateTextProps(
              draft,
              withTarget(scene.target, {
                nodeId: node.id,
                breakpointId,
                patch: {
                  text: { ...style.values },
                  textStyleId: style.id,
                  colorStyleId: null,
                },
              }),
            );
          }
        });
      },

      undo() {
        const state = get();
        if (!state.history || !canUndo(state.history)) return;
        const history = undoHistory(state.history);
        const scene = activeSceneOf(history.project, state.activePageId, state.editingComponent);
        set({
          project: history.project,
          history,
          dirty: true,
          editingComponent: scene ? state.editingComponent : null,
          selection: scene
            ? state.selection.filter((nodeId) => findNode(scene.root, nodeId) !== null)
            : [],
        });
        get().scheduleSave();
      },

      redo() {
        const state = get();
        if (!state.history || !canRedo(state.history)) return;
        const history = redoHistory(state.history);
        const scene = activeSceneOf(history.project, state.activePageId, state.editingComponent);
        set({
          project: history.project,
          history,
          dirty: true,
          editingComponent: scene ? state.editingComponent : null,
          selection: scene
            ? state.selection.filter((nodeId) => findNode(scene.root, nodeId) !== null)
            : [],
        });
        get().scheduleSave();
      },

      saveNow,

      scheduleSave,

      async uploadAsset(file) {
        const project = get().project;
        if (!project) return null;
        // Flush local edits first: the server versions the project when it
        // stores the asset, so the editor must not save over that revision.
        await saveNow();
        const synced = get().project;
        if (!synced) return null;
        if (get().conflict) {
          set({ error: "Resolve the save conflict before uploading assets." });
          return null;
        }
        try {
          const result = await api.uploadAsset(synced.id, file);
          const current = get();
          if (current.project?.id !== synced.id) return result.asset;
          if (result.project) {
            const editedDuringUpload = current.project !== synced;
            const merged: Project = current.project
              ? {
                  ...current.project,
                  version: result.project.version,
                  updatedAt: result.project.updatedAt,
                  assets: result.project.assets,
                }
              : result.project;
            set({
              project: merged,
              history: current.history
                ? { ...current.history, project: merged }
                : newHistory(merged),
              dirty: editedDuringUpload,
              lastSavedAt: now(),
            });
            if (editedDuringUpload) get().scheduleSave();
          } else {
            get().applyRecipe("Add asset", (draft) => {
              draft.assets.push(result.asset);
            });
          }
          return result.asset;
        } catch (error) {
          set({ error: errorMessage(error) });
          return null;
        }
      },

      async publish(adapterId, options = {}) {
        const project = get().project;
        if (!project) return null;
        await saveNow();
        if (get().conflict) {
          set({ error: "Resolve the save conflict before publishing." });
          return null;
        }
        try {
          return await api.publish(project.id, adapterId, options);
        } catch (error) {
          set({ error: errorMessage(error) });
          return null;
        }
      },
    };
  });
}

export const useProjectStore = createProjectStore();
