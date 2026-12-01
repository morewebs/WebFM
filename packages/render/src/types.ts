import type {
  Asset,
  BreakpointId,
  CodeComponentNode,
  CollectionItemId,
  LayoutAxis,
  Page,
  Project,
  SceneNode,
} from "@webfm/model";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import type { SetVariantTargetInfo } from "./components";

export type RenderMode = "editor" | "publish";

export interface RenderOptions {
  breakpointId: BreakpointId;
  mode: RenderMode;
  /** Preview inspect mode: emit editor node hooks in publish markup. */
  inspect?: boolean;
  /** Maps an asset record to a URL usable in the current environment. */
  assetUrl?: (asset: Asset) => string;
  /**
   * Editor only: the text layer currently open in the inline editor. The
   * renderer hides it so the editor overlay is the only visible copy.
   */
  editingNodeId?: string;
  /**
   * The CMS item a dynamic page renders. Publish sets it for every expanded
   * route; the editor omits it and shows the collection's first item.
   */
  cmsItemId?: CollectionItemId | null;
  /**
   * Editor/Preview only: renders the live React instance of a code component.
   * The shared renderer supplies the wrapper and its styles; this callback only
   * returns the component's inner content. Static publish omits it and emits the
   * data attributes consumed by the published runtime.
   */
  renderCodeComponent?: (
    node: CodeComponentNode,
    project: Project,
    breakpointId: BreakpointId,
  ) => ReactNode;
  /**
   * Publish/Preview: component instances that Set variant effects can switch,
   * with every variant that must be rendered. PageView computes it when absent.
   */
  setVariantTargets?: ReadonlyMap<string, SetVariantTargetInfo>;
}

export interface PageViewProps {
  project: Project;
  page: Page;
  options: RenderOptions;
}

export interface StyleContext {
  /** Layout mode of the parent, or "root" for a page root. */
  parentLayout: "none" | "stack" | "grid" | "root";
  /** Main-axis direction of the parent when it is a stack. */
  parentDirection?: LayoutAxis;
  /**
   * Environment the styles are resolved for. Fixed positioning renders as
   * absolute in the editor so the canvas keeps page coordinates. Defaults to
   * editor behavior when omitted.
   */
  renderMode?: RenderMode;
  /** Collection item a repeated list subtree resolves bindings against. */
  cmsItemId?: CollectionItemId | null;
}

export interface StyleResolver {
  box(props: import("@webfm/model").BoxProps, context: StyleContext): CSSProperties;
  text(text: import("@webfm/model").TextContent): CSSProperties;
  image(image: import("@webfm/model").ImageContent): CSSProperties;
}

export interface RenderTreeProps {
  project: Project;
  node: SceneNode;
  options: RenderOptions;
}
