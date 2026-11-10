import type { CodeComponentId, CollectionId, NodeId, PageId } from "@webfm/model";
import { create } from "zustand";

export type EditorTool =
  | "select"
  | "hand"
  | "frame"
  | "stack"
  | "text"
  | "image"
  | "oval"
  | "rectangle"
  | "rounded"
  | "polygon"
  | "star";
export type LeftTab = "pages" | "layers" | "assets";
export type MainView = "canvas" | "cms" | "settings";
export type RightTab = "agent" | "style";

/** An open context menu, anchored at viewport coordinates. */
export interface ContextMenuState {
  x: number;
  y: number;
  /** The node the menu was opened on; absent for page and empty-canvas menus. */
  nodeId?: NodeId;
  /** The page the menu was opened on; absent for node and empty-canvas menus. */
  pageId?: PageId;
}

interface UIState {
  tool: EditorTool;
  leftTab: LeftTab;
  rightTab: RightTab;
  insertOpen: boolean;
  mainMenuOpen: boolean;
  layoutMenuOpen: boolean;
  projectMenuOpen: boolean;
  publishOpen: boolean;
  previewOpen: boolean;
  zoomMenuOpen: boolean;
  contextMenu: ContextMenuState | null;
  /** Page whose inline rename should open; consumed by the Pages panel. */
  pageRenameId: PageId | null;
  /** Page open in the page settings modal. */
  pageSettingsId: PageId | null;
  /** Version history modal. */
  historyOpen: boolean;
  /** Editor rulers around the canvas. Off by default, like Framer. */
  rulersVisible: boolean;
  /** Page guides drawn on the canvas. On by default, like Framer. */
  guidesVisible: boolean;
  /** 12-column layout grid overlay on the canvas. */
  gridOverlayVisible: boolean;
  /** Rendered size (page px) of the single selected layer, for the inspector. */
  selectedSize: { width: number; height: number } | null;
  /** Open code-file editor; the id selects a file, null shows the file list. */
  codeEditor: { codeComponentId: CodeComponentId | null } | null;
  /** The workspace view: the visual canvas or the CMS. */
  mainView: MainView;
  /** Collection selected in the CMS workspace. */
  activeCollectionId: CollectionId | null;
  /** Collection item previewed on a dynamic page. */
  cmsItemId: string | null;
  setTool(tool: EditorTool): void;
  setLeftTab(tab: LeftTab): void;
  setRightTab(tab: RightTab): void;
  setInsertOpen(open: boolean): void;
  setMainMenuOpen(open: boolean): void;
  setLayoutMenuOpen(open: boolean): void;
  setProjectMenuOpen(open: boolean): void;
  setPublishOpen(open: boolean): void;
  setHistoryOpen(open: boolean): void;
  setPreviewOpen(open: boolean): void;
  setZoomMenuOpen(open: boolean): void;
  setRulersVisible(visible: boolean): void;
  setGuidesVisible(visible: boolean): void;
  setSelectedSize(size: { width: number; height: number } | null): void;
  openCodeEditor(codeComponentId?: CodeComponentId | null): void;
  closeCodeEditor(): void;
  setMainView(view: MainView): void;
  setActiveCollection(collectionId: CollectionId | null): void;
  setCmsItemId(itemId: string | null): void;
  toggleRulers(): void;
  toggleGuides(): void;
  toggleGridOverlay(): void;
  openContextMenu(menu: ContextMenuState): void;
  closeContextMenu(): void;
  requestPageRename(pageId: PageId): void;
  clearPageRename(): void;
  openPageSettings(pageId: PageId): void;
  closePageSettings(): void;
  closeMenus(): void;
}

export const useUIStore = create<UIState>()((set) => ({
  tool: "select",
  leftTab: "layers",
  rightTab: "style",
  insertOpen: false,
  mainMenuOpen: false,
  layoutMenuOpen: false,
  projectMenuOpen: false,
  publishOpen: false,
  previewOpen: false,
  zoomMenuOpen: false,
  contextMenu: null,
  pageRenameId: null,
  pageSettingsId: null,
  historyOpen: false,
  rulersVisible: false,
  guidesVisible: true,
  gridOverlayVisible: false,
  selectedSize: null,
  codeEditor: null,
  mainView: "canvas",
  activeCollectionId: null,
  cmsItemId: null,
  setTool: (tool) => set({ tool }),
  setLeftTab: (leftTab) => set({ leftTab, insertOpen: false }),
  setRightTab: (rightTab) => set({ rightTab }),
  setInsertOpen: (insertOpen) => set({ insertOpen }),
  setMainMenuOpen: (mainMenuOpen) => set({ mainMenuOpen }),
  setLayoutMenuOpen: (layoutMenuOpen) => set({ layoutMenuOpen }),
  setProjectMenuOpen: (projectMenuOpen) => set({ projectMenuOpen }),
  setPublishOpen: (publishOpen) => set({ publishOpen }),
  setHistoryOpen: (historyOpen) => set({ historyOpen }),
  setPreviewOpen: (previewOpen) => set({ previewOpen }),
  setZoomMenuOpen: (zoomMenuOpen) => set({ zoomMenuOpen }),
  setRulersVisible: (rulersVisible) => set({ rulersVisible }),
  setGuidesVisible: (guidesVisible) => set({ guidesVisible }),
  toggleRulers: () => set((state) => ({ rulersVisible: !state.rulersVisible })),
  toggleGuides: () => set((state) => ({ guidesVisible: !state.guidesVisible })),
  toggleGridOverlay: () => set((state) => ({ gridOverlayVisible: !state.gridOverlayVisible })),
  setSelectedSize: (selectedSize) => set({ selectedSize }),
  openCodeEditor: (codeComponentId = null) => set({ codeEditor: { codeComponentId } }),
  closeCodeEditor: () => set({ codeEditor: null }),
  setMainView: (mainView) => set({ mainView, contextMenu: null, pageSettingsId: null }),
  setActiveCollection: (activeCollectionId) => set({ activeCollectionId }),
  setCmsItemId: (cmsItemId) => set({ cmsItemId }),
  openContextMenu: (contextMenu) => set({ contextMenu }),
  closeContextMenu: () => set({ contextMenu: null }),
  requestPageRename: (pageRenameId) => set({ pageRenameId }),
  clearPageRename: () => set({ pageRenameId: null }),
  openPageSettings: (pageSettingsId) => set({ pageSettingsId }),
  closePageSettings: () => set({ pageSettingsId: null }),
  closeMenus: () =>
    set({
      mainMenuOpen: false,
      layoutMenuOpen: false,
      projectMenuOpen: false,
      zoomMenuOpen: false,
      insertOpen: false,
    }),
}));
