/**
 * WebFM document model.
 *
 * The model is plain JSON so a project can be stored, versioned, diffed and
 * published without a runtime dependency on the editor. Every visual property
 * that can change per breakpoint lives inside `Responsive<T>`.
 */

export type NodeId = string;
export type PageId = string;
export type PageTemplateId = string;
export type BreakpointId = string;
export type ComponentId = string;
export type VariantId = string;
export type AssetId = string;
export type PropertyId = string;
export type CollectionId = string;
export type CollectionFieldId = string;
export type CollectionItemId = string;
export type ColorStyleId = string;
export type TextStyleId = string;
export type CodeComponentId = string;

export type ISODateString = string;

export const SCHEMA_VERSION = 1 as const;

/* ------------------------------------------------------------------ project */

export interface Project {
  schemaVersion: typeof SCHEMA_VERSION;
  id: string;
  name: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
  /** Monotonic server-side revision, used for optimistic concurrency. */
  version: number;
  /** Ordered widest to narrowest. The first breakpoint is the primary one. */
  breakpoints: Breakpoint[];
  pages: Page[];
  /** Saved page layouts; they never render or publish by themselves. */
  templates: PageTemplate[];
  components: ComponentDefinition[];
  assets: Asset[];
  /** Flat asset folders; assets reference one by folderId. */
  assetFolders: AssetFolder[];
  /**
   * Project-wide saved colors. Solid fills and text colors may reference one
   * through `styleId` / `colorStyleId`, but keep their own color and opacity so
   * rendering and publishing never need a project lookup.
   */
  colorStyles: ColorStyle[];
  /**
   * Project-wide saved typography. Text nodes may reference one through
   * `textStyleId`, while every typography value stays denormalized on the node
   * so rendering and publishing never need a project lookup.
   */
  textStyles: TextStyle[];
  /** Project-wide React components authored in the built-in code editor. */
  codeComponents: CodeComponent[];
  /** Project-wide CMS collections. */
  collections: Collection[];
  /** Uploaded font files registered as project font families. */
  fonts: FontAsset[];
  /** Site-wide options used by Preview and publishing. */
  siteSettings: SiteSettings;
  publish?: PublishConfig;
}

export interface ColorStyle {
  id: ColorStyleId;
  name: string;
  /** Hex color, e.g. "#0099ff". */
  color: string;
  /** 0..1 */
  opacity: number;
}

/** The typography fields a text style owns. */
export interface TextStyleValues {
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  /** Pixels, or "auto" for the font's natural line height. */
  lineHeight: number | "auto";
  letterSpacing: number;
  /** Extra space between blank-line paragraphs, in pixels. */
  paragraphSpacing?: number;
  color: string;
  align: TextAlign;
  textTransform: TextTransform;
  textDecoration: TextDecoration;
  italic: boolean;
}

/** A named, project-wide typography style. */
export interface TextStyle {
  id: TextStyleId;
  name: string;
  values: TextStyleValues;
}

export interface Breakpoint {
  id: BreakpointId;
  name: string;
  /** Canvas width in CSS pixels. */
  width: number;
}

/**
 * A horizontal or vertical editor guide. Positions are page coordinates:
 * `axis: "x"` is a vertical line at `position`, `axis: "y"` a horizontal line.
 * Guides are editor metadata only; the renderer and publish ignore them.
 */
export interface Guide {
  id: string;
  axis: "x" | "y";
  position: number;
}

export type PageTransitionEffect = "fade" | "slide";

export interface PageTransition {
  effect: PageTransitionEffect;
  direction: InteractionDirection;
  duration: number;
  easing: InteractionEasing;
  customEasing?: [number, number, number, number] | null;
}

export type PageKind = "page" | "design";

export interface Page {
  id: PageId;
  name: string;
  /** Route path, always starting with "/". */
  path: string;
  background: Fill | null;
  root: FrameNode;
  /** Optional so projects authored before guides existed keep loading. */
  guides?: Guide[];
  /** Design pages are editor-only and never published. */
  kind?: PageKind;
  /**
   * Set when this page is a dynamic template for a collection. Its path uses
   * `:slug`; publishing renders one route per collection item.
   */
  collectionId?: CollectionId | null;
  /** Raw HTML appended to this page's head when published. */
  customHeadCode?: string;
  /** Raw HTML appended before this page's body closes when published. */
  customBodyCode?: string;
  /** Enter animation played when Preview or a published page loads. */
  transition?: PageTransition | null;
}

/**
 * A saved page layout. Applying one creates a page with fresh node ids, so a
 * template can be used many times without sharing layers.
 */
export interface PageTemplate {
  id: PageTemplateId;
  name: string;
  root: FrameNode;
  background: Fill | null;
}

/** One published redirect from a path to another path. */
export interface RedirectRule {
  id: string;
  from: string;
  to: string;
}

/** Site-wide settings used by the publish adapter. */
export interface SiteSettings {
  /** Document title; falls back to the project name. */
  title: string;
  description: string;
  faviconAssetId: AssetId | null;
  ogImageAssetId: AssetId | null;
  /** Canonical site URL, used for absolute social image URLs. */
  siteUrl: string;
  /** Raw HTML appended to every published head. */
  customHeadCode?: string;
  /** Raw HTML appended before every published body closes. */
  customBodyCode?: string;
  /** Contents of published robots.txt; empty means no file. */
  robotsTxt?: string;
  /** Static redirect rules emitted by the publish adapter. */
  redirects?: RedirectRule[];
}

export interface PublishConfig {
  adapterId: string;
  options: Record<string, unknown>;
}

/* ---------------------------------------------------------------- responsive */

export type DeepPartial<T> = T extends (infer U)[]
  ? DeepPartial<U>[]
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

export interface Responsive<T> {
  base: T;
  /** Sparse per-breakpoint overrides. The primary breakpoint writes to base. */
  overrides: Record<BreakpointId, DeepPartial<T>>;
}

/* --------------------------------------------------------------------- nodes */

export type SceneNode =
  | FrameNode
  | TextNode
  | ImageNode
  | ComponentInstanceNode
  | CodeComponentNode;
export type NodeType = SceneNode["type"];

export type InteractionTrigger =
  | "appear"
  | "scroll"
  | "hover"
  | "tap"
  | "press"
  | "drag"
  | "loop";
export type InteractionEffect =
  | "fade"
  | "slide"
  | "scale"
  | "show-overlay"
  | "close-overlay"
  | "set-variant";
export type InteractionDirection = "up" | "down" | "left" | "right";
export type InteractionConditionType =
  | "cookie"
  | "url-param"
  | "visited-page"
  | "form-submitted"
  | "link-clicked";

/**
 * One rule that must pass before a trigger's effects may fire. A trigger reads
 * the conditions of its first effect, matching Framer's trigger-level
 * conditions; an empty list always passes.
 */
export interface InteractionCondition {
  id: string;
  type: InteractionConditionType;
  /** Cookie or URL parameter name, for cookie and url-param rules. */
  name?: string;
  /** Expected value; empty means the name only has to exist. */
  value?: string;
  /** Route path for a visited-page rule. */
  path?: string;
}
export type InteractionEasing =
  | "ease"
  | "linear"
  | "ease-in"
  | "ease-out"
  | "ease-in-out"
  | "cubic-bezier";

/** One Appear, Scroll, Hover, Tap, Press, Drag or Loop effect on a node. */
export interface Interaction {
  id: string;
  trigger: InteractionTrigger;
  effect: InteractionEffect;
  /** Slide direction; ignored for fade and scale. */
  direction: InteractionDirection;
  /** Milliseconds. */
  duration: number;
  /** Milliseconds. */
  delay: number;
  easing: InteractionEasing;
  /** Extra translation per scroll pixel for the Scroll trigger. */
  scrollSpeed?: number | null;
  /** Cubic-bezier control points when easing is "cubic-bezier". */
  customEasing?: [number, number, number, number] | null;
  /**
   * Rules that must all pass before this trigger fires. The first effect of a
   * trigger supplies the group's conditions.
   */
  conditions?: InteractionCondition[];
  /** Overlay layer or component instance the effect targets. */
  targetNodeId?: NodeId | null;
  /** Variant to switch the target component instance to. */
  targetVariantId?: VariantId | null;
}

export type OverlayPosition = "center" | "top" | "bottom" | "left" | "right";

/**
 * Makes a page-root layer a modal overlay: hidden until a Show overlay effect
 * targets it, then fixed above the page with an optional dimmed backdrop.
 */
export interface OverlaySettings {
  position: OverlayPosition;
  /** Pixel offset applied to the content inside the placement preset. */
  offsetX?: number;
  /** Pixel offset applied to the content inside the placement preset. */
  offsetY?: number;
  /** Dim the page and close when the backdrop is clicked. */
  backdrop: boolean;
  /** Close on Escape. */
  closeOnEscape: boolean;
  /** Enter animation. */
  effect: "fade" | "scale";
  /** Milliseconds. */
  duration: number;
  easing: InteractionEasing;
  /** Cubic-bezier control points when easing is "cubic-bezier". */
  customEasing?: [number, number, number, number] | null;
}

export interface NodeBase<P> {
  id: NodeId;
  name: string;
  visible: boolean;
  locked: boolean;
  /** Page-root overlay behavior; absent for ordinary layers. */
  overlay?: OverlaySettings | null;
  responsive: Responsive<P>;
  /**
   * Ordered effects. Optional so projects authored before interactions existed
   * keep loading unchanged.
   */
  interactions?: Interaction[];
  /**
   * Links a text or image layer to a collection field on a dynamic page.
   * Optional so documents authored before the CMS keep loading.
   */
  cmsBinding?: CmsBinding | null;
}

/**
 * Repeats a frame's children once per item of a collection. CMS bindings in
 * the repeated subtree resolve against each item instead of the page item.
 */
export interface CmsListSettings {
  collectionId: CollectionId;
  /** Maximum items rendered; null/absent means every item. */
  limit?: number | null;
}

export interface FrameNode extends NodeBase<BoxProps> {
  type: "frame";
  children: SceneNode[];
  /** Marks this frame as a collection list/repeater. */
  cmsList?: CmsListSettings | null;
  /**
   * Marks this frame as a named slot inside a component. Instances replace the
   * slot's children with their own content keyed by this name. Names are unique
   * within a component across variants.
   */
  slotName?: string | null;
}

export interface TextNode extends NodeBase<BoxProps & TextProps> {
  type: "text";
}

export interface ImageNode extends NodeBase<BoxProps & ImageProps> {
  type: "image";
}

export interface ComponentInstanceNode extends NodeBase<BoxProps> {
  type: "componentInstance";
  componentId: ComponentId;
  variantId: VariantId | null;
  /** Signature of the master this instance was last synced to. */
  componentSignature?: string | null;
  propertyValues: Record<PropertyId, ComponentPropertyValue>;
  /**
   * Sparse style overrides layered over the variant root's resolved style.
   * Optional so projects authored before instance overrides keep loading.
   * The instance's own `responsive` owns position and size only.
   */
  styleOverrides?: Responsive<DeepPartial<StyleProps>>;
  /**
   * Per-instance content for named slots, keyed by slot name. A present key
   * (even an empty array) replaces the master slot's default children in this
   * instance; an absent key keeps the defaults.
   */
  slotContents?: Record<string, SceneNode[]>;
}

/**
 * A code component layer. The React instance renders inside the wrapper box;
 * its own props are stored as plain JSON so the document stays serializable.
 */
export interface CodeComponentNode extends NodeBase<BoxProps> {
  type: "codeComponent";
  codeComponentId: CodeComponentId;
  propertyValues: Record<string, CodeComponentPropValue>;
}

/* --------------------------------------------------------------------- props */

export type HorizontalConstraint = "left" | "right" | "left-right" | "center" | "scale";
export type VerticalConstraint = "top" | "bottom" | "top-bottom" | "center" | "scale";

export interface NodeConstraints {
  horizontal: HorizontalConstraint;
  vertical: VerticalConstraint;
}

export interface BoxProps {
  layout: LayoutProps;
  size: SizeProps;
  position: PositionProps;
  style: StyleProps;
  /** How this layer follows a free-layout parent when it resizes. */
  constraints?: NodeConstraints;
}

export type LayoutMode = "none" | "stack" | "grid";
export type LayoutAxis = "horizontal" | "vertical";
export type LayoutAlignment = "start" | "center" | "end" | "stretch";
export type LayoutDistribution =
  | "start"
  | "center"
  | "end"
  | "space-between"
  | "space-around"
  | "space-evenly";

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface GridLayout {
  columns: number;
  rows: number;
  columnGap: number;
  rowGap: number;
}

export interface LayoutProps {
  mode: LayoutMode;
  direction: LayoutAxis;
  gap: number;
  padding: Padding;
  align: LayoutAlignment;
  justify: LayoutDistribution;
  wrap: boolean;
  grid: GridLayout;
}

export type SizeMode = "fixed" | "fill" | "hug" | "relative" | "viewport";

export interface SizeValue {
  mode: SizeMode;
  /** Pixels for fixed, percentage 0-100 for relative. */
  value?: number;
}

export interface SizeProps {
  width: SizeValue;
  height: SizeValue;
  minWidth?: number | null;
  maxWidth?: number | null;
  minHeight?: number | null;
  maxHeight?: number | null;
  aspectRatio?: number | null;
}

export type PositionMode = "relative" | "absolute" | "fixed" | "sticky";

export interface PositionProps {
  x: number;
  y: number;
  zIndex?: number;
  /**
   * How the node participates in its parent's layout. Optional so projects
   * authored before positioning modes existed keep their current behavior.
   */
  mode?: PositionMode;
}

export type ImageFit = "fill" | "fit" | "crop";
export type BorderStyle = "solid" | "dashed" | "dotted";
export type Overflow = "visible" | "hidden" | "clip" | "scroll" | "auto";
export type TextAlign = "left" | "center" | "right" | "justify";
export type VerticalAlign = "top" | "center" | "bottom";
export type TextTransform = "none" | "uppercase" | "lowercase" | "capitalize";
export type TextDecoration = "none" | "underline" | "line-through";
export type WhiteSpace = "normal" | "nowrap" | "pre-wrap";

export interface GradientStop {
  color: string;
  /** 0-100 */
  position: number;
}

export type Fill =
  | {
      type: "solid";
      color: string;
      opacity: number;
      /** Linked color style; null/absent means unlinked. */
      styleId?: ColorStyleId | null;
    }
  | { type: "linear-gradient"; angle: number; stops: GradientStop[] }
  | { type: "radial-gradient"; stops: GradientStop[] }
  | {
      type: "image";
      assetId: AssetId | null;
      src: string;
      fit: ImageFit;
      positionX: number;
      positionY: number;
    };

export type BorderSide = "top" | "right" | "bottom" | "left";

export interface BorderSideValues {
  width: number;
  color: string;
  style: BorderStyle;
}

export interface Border extends BorderSideValues {
  /** Sparse per-side overrides; unset fields inherit the base border. */
  sides?: Partial<Record<BorderSide, Partial<BorderSideValues>>>;
}

export interface CornerRadius {
  topLeft: number;
  topRight: number;
  bottomRight: number;
  bottomLeft: number;
}

export interface Shadow {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  inset: boolean;
}

/**
 * A CSS clip-path shape. Polygon and star layers are ordinary frames whose
 * box is clipped; rectangles and ovals keep using corner radius instead.
 */
export type ShapeClip =
  | { type: "polygon"; sides: number; rotation?: number }
  | { type: "star"; points: number; innerRadius: number; rotation?: number };

export interface StyleProps {
  fill: Fill | null;
  border: Border | null;
  radius: CornerRadius;
  shadows: Shadow[];
  opacity: number;
  overflow: Overflow;
  /** Per-axis overrides; null or absent falls back to `overflow`. */
  overflowX?: Overflow | null;
  overflowY?: Overflow | null;
  blendMode: string;
  /** Degrees. */
  rotate: number;
  /** Polygon/star clip path; null or absent means a plain box. */
  clip?: ShapeClip | null;
  /** Blur radius in pixels applied to the layer. */
  blur?: number;
  /** Blur radius in pixels applied to the layer's backdrop. */
  backdropBlur?: number;
  /** CSS cursor keyword. */
  cursor?: string;
  /** CSS user-select behavior. */
  userSelect?: "auto" | "none" | "text" | "all";
}

export interface TextProps {
  text: TextContent;
  /** Linked color style for the text color; null/absent means unlinked. */
  colorStyleId?: ColorStyleId | null;
  /** Linked text style for the typography; null/absent means unlinked. */
  textStyleId?: TextStyleId | null;
}

export interface TextContent {
  content: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  /** Pixels, or "auto" for the font's natural line height. */
  lineHeight: number | "auto";
  letterSpacing: number;
  /** Extra space between blank-line paragraphs, in pixels. */
  paragraphSpacing?: number;
  color: string;
  align: TextAlign;
  verticalAlign: VerticalAlign;
  textTransform: TextTransform;
  textDecoration: TextDecoration;
  italic: boolean;
  whiteSpace: WhiteSpace;
  truncate: boolean;
}

export interface ImageProps {
  image: ImageContent;
}

export interface ImageContent {
  assetId: AssetId | null;
  /** External URL, used when assetId is null. */
  src: string;
  alt: string;
  fit: ImageFit;
  positionX: number;
  positionY: number;
}

/* ---------------------------------------------------------------- components */

export interface ComponentDefinition {
  id: ComponentId;
  name: string;
  variants: ComponentVariant[];
  properties: ComponentProperty[];
  bindings: PropertyBinding[];
  defaultVariantId: VariantId;
}

export interface ComponentVariant {
  id: VariantId;
  name: string;
  root: FrameNode;
  /**
   * Sparse property defaults for this variant. Instances use their own value,
   * then this layer, then the component-wide property default.
   */
  propertyDefaults?: Record<PropertyId, ComponentPropertyValue>;
}

export type ComponentProperty =
  | { id: PropertyId; name: string; type: "boolean"; defaultValue: boolean }
  | {
      id: PropertyId;
      name: string;
      type: "text";
      defaultValue: string;
      control: "text" | "textarea";
    }
  | {
      id: PropertyId;
      name: string;
      type: "number";
      defaultValue: number;
      min?: number;
      max?: number;
      step?: number;
    }
  | { id: PropertyId; name: string; type: "color"; defaultValue: string }
  | {
      id: PropertyId;
      name: string;
      type: "enum";
      defaultValue: string;
      options: string[];
    }
  | { id: PropertyId; name: string; type: "variant"; defaultValue: VariantId };

export type ComponentPropertyValue = boolean | string | number;

/** Connects a component property to a path inside one of the variant's nodes. */
export interface PropertyBinding {
  propertyId: PropertyId;
  nodeId: NodeId;
  /** Dot path inside the node's resolved props, e.g. "text.content". */
  path: string;
}

/* --------------------------------------------------------- code components */

export type CodeComponentPropValue = boolean | number | string;

/** Supported subset of Framer's ControlType, parsed from addPropertyControls. */
export type CodeControlType =
  | "boolean"
  | "string"
  | "number"
  | "color"
  | "enum"
  | "image"
  | "link";

export interface CodePropertyControl {
  /** Prop name the control writes. */
  name: string;
  type: CodeControlType;
  /** Framer's `title`, falling back to the prop name. */
  title?: string;
  defaultValue?: CodeComponentPropValue;
  options?: Array<string | number>;
  optionTitles?: string[];
  min?: number;
  max?: number;
  step?: number;
  /** Framer's displayTextArea. */
  textarea?: boolean;
}

/**
 * A React component authored in the editor. The source is a TSX module that
 * exports one component and may call `addPropertyControls`. `controls` and
 * `defaultProps` are parsed after a successful compile and persisted so the
 * inspector and the static publisher never need to evaluate the module.
 */
export interface CodeComponent {
  id: CodeComponentId;
  name: string;
  source: string;
  controls?: CodePropertyControl[];
  defaultProps?: Record<string, CodeComponentPropValue>;
}

/* -------------------------------------------------------------------- assets */

export interface AssetFolder {
  id: string;
  name: string;
}

export interface Asset {
  id: AssetId;
  name: string;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  /** Server-relative URL used by the editor and by published output. */
  url: string;
  createdAt: ISODateString;
  /** Asset folder id; null/absent means unfiled. */
  folderId?: string | null;
}

/* ---------------------------------------------------------------------- cms */

export type CollectionFieldType =
  | "text"
  | "richText"
  | "image"
  | "number"
  | "boolean"
  | "date"
  | "link"
  | "color"
  | "option"
  | "reference";

export interface CollectionField {
  id: CollectionFieldId;
  name: string;
  type: CollectionFieldType;
  /** Allowed values for an `option` field. */
  options?: string[];
  /** Target collection for a `reference` field. */
  collectionId?: CollectionId;
  /** Allow several referenced items in a reference field. */
  multiple?: boolean;
}

/** A cell value. Image fields store an asset id; dates store ISO strings. */
export type CollectionValue = string | number | boolean | null;

export interface CollectionItem {
  id: CollectionItemId;
  values: Record<CollectionFieldId, CollectionValue>;
  status?: "draft" | "live";
}

export interface Collection {
  id: CollectionId;
  name: string;
  /** Text field whose value becomes the `:slug` route segment. */
  slugFieldId?: CollectionFieldId | null;
  fields: CollectionField[];
  items: CollectionItem[];
}

/** Links a text or image layer to a collection field on a dynamic page. */
export interface CmsBinding {
  collectionId: CollectionId;
  fieldId: CollectionFieldId;
}

/* -------------------------------------------------------------------- fonts */

export type FontFormat = "woff2" | "woff" | "truetype" | "opentype";

/** An uploaded font file registered as a project font family. */
export interface FontAsset {
  id: string;
  /** Display name, usually the uploaded filename. */
  name: string;
  /** CSS font-family used by text layers and @font-face. */
  family: string;
  assetId: AssetId;
  weight: number;
  style: "normal" | "italic";
  format: FontFormat;
}

/* ------------------------------------------------------------------ summaries */

/** Lightweight project record for the project browser. */
export interface ProjectSummary {
  id: string;
  name: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
  version: number;
  pageCount: number;
  thumbnailUrl?: string;
}

/* ------------------------------------------------------------------- targets */

/**
 * Addresses either a page or one variant of a component. The two shapes are
 * mutually exclusive so callers cannot accidentally mix page and component ids.
 */
export type SceneTarget =
  | { pageId: PageId; componentId?: never; variantId?: never }
  | { componentId: ComponentId; variantId?: VariantId; pageId?: never };

/** A node together with the page or component variant that contains it. */
export type NodeLocation = SceneTarget & { nodeId: NodeId };
