import type {
  BoxProps,
  CodeComponentNode,
  CollectionItemId,
  Interaction,
  ComponentInstanceNode,
  ImageContent,
  ImageNode,
  Page,
  Project,
  SceneNode,
  TextNode,
} from "@webfm/model";
import { resolveNodeProps } from "@webfm/model";
import { type CSSProperties, Fragment, type ReactElement, type ReactNode } from "react";
import { createAssetUrlResolver } from "./assets";
import { resolveCmsImage, resolveCmsListItems, resolveCmsText } from "./cms";
import {
  applySlotContents,
  collectSetVariantTargets,
  resolveComponentInstance,
  resolveInstanceBox,
} from "./components";
import { conditionsByTrigger, hasConditionedTriggers } from "./conditions";
import { firstInteraction } from "./interactions";
import { overlayTriggerAttributes, overlayWrapperAttributes } from "./overlays";
import { setVariantAttributes } from "./set-variant";
import {
  type AssetUrlResolver,
  imageClassName,
  nodeClassName,
  resolveBoxStyles,
  resolveFillStyles,
  resolveImageStyles,
  resolveTextContainerStyles,
  resolveTextStyles,
  textClassName,
} from "./styles";
import type { PageViewProps, RenderMode, RenderOptions, StyleContext } from "./types";

const IMAGE_PLACEHOLDER: CSSProperties = {
  width: "100%",
  height: "100%",
  backgroundColor: "#e5e7eb",
  border: "1px dashed #9ca3af",
};

/** Publish scopes a variant child's class under its instance path. */
function classNameFor(prefix: string, node: SceneNode): string {
  return nodeClassName(prefix.length > 0 ? `${prefix}${node.id}` : node.id);
}

function textClassFor(prefix: string, node: SceneNode): string {
  return textClassName(prefix.length > 0 ? `${prefix}${node.id}` : node.id);
}

function imageClassFor(prefix: string, node: SceneNode): string {
  return imageClassName(prefix.length > 0 ? `${prefix}${node.id}` : node.id);
}

/** The prefix instance children use in publish CSS, including nested ones. */
function childClassPrefix(prefix: string, node: SceneNode): string {
  return `${prefix.length > 0 ? `${prefix}${node.id}` : node.id}--`;
}

/** One rendered variant of a Set variant target. */
function variantClassFor(prefix: string, node: SceneNode, variantId: string): string {
  return nodeClassName(
    `${prefix.length > 0 ? `${prefix}${node.id}` : node.id}--${variantId}`,
  );
}

/** Children of one variant keep separate classes so variants cannot collide. */
function variantChildPrefix(prefix: string, node: SceneNode, variantId: string): string {
  return `${prefix.length > 0 ? `${prefix}${node.id}` : node.id}--${variantId}--`;
}

/** Editor attributes; Preview inspect mode opts publish markup into them. */
function nodeDataAttributes(
  node: SceneNode,
  options: RenderOptions,
  cmsItemId?: string | null,
): Record<string, string> {
  if (options.mode !== "editor" && !options.inspect) return {};
  return {
    "data-node-id": node.id,
    "data-node-type": node.type,
    "data-node-name": node.name,
    "data-node-locked": node.locked ? "true" : "false",
    ...(cmsItemId ? { "data-wfm-cms-item": cmsItemId } : {}),
  };
}

/**
 * The active scroll effect, in both editor and publish markup. The editor does
 * not hide or animate the layer; the attribute is the hook the published
 * runtime and the Preview observer use.
 */
function scrollHookAttributes(scroll: Interaction | undefined): Record<string, string> {
  if (!scroll) return {};
  return {
    "data-wfm-scroll": scroll.id,
    ...(scroll.scrollSpeed
      ? { "data-wfm-scroll-speed": String(scroll.scrollSpeed) }
      : {}),
  };
}

function scrollDataAttributes(node: SceneNode): Record<string, string> {
  return scrollHookAttributes(firstInteraction(node.interactions, "scroll"));
}

/**
 * Press and Drag hooks. The editor canvas stays static; the published pointer
 * runtime and the Preview overlay toggle `.wfm-pressed` / `.wfm-dragging`.
 */
function pointerDataAttributes(
  interactions: readonly Interaction[] | undefined,
): Record<string, string> {
  const press = firstInteraction(interactions, "press");
  const drag = firstInteraction(interactions, "drag");
  return {
    ...(press ? { "data-wfm-press": press.id } : {}),
    ...(drag ? { "data-wfm-drag": drag.id } : {}),
  };
}

/** Trigger conditions for the published runtime, when the node has any. */
function conditionDataAttributes(
  interactions: readonly Interaction[] | undefined,
): Record<string, string> {
  if (!hasConditionedTriggers(interactions)) return {};
  return { "data-wfm-conditions": JSON.stringify(conditionsByTrigger(interactions)) };
}

function resolveImageSource(image: ImageContent, resolveAssetUrl: AssetUrlResolver): string | null {
  if (image.assetId) {
    const url = resolveAssetUrl(image.assetId);
    if (url) return url;
  }
  return image.src.trim() ? image.src : null;
}

function childContext(
  props: BoxProps,
  renderMode: RenderMode,
  cmsItemId?: CollectionItemId | null,
): StyleContext {
  return {
    parentLayout: props.layout.mode,
    parentDirection: props.layout.direction,
    renderMode,
    ...(cmsItemId ? { cmsItemId } : {}),
  };
}

/** Fixed overlay wrapper and optional backdrop around a page-root overlay layer. */
function renderOverlayLayer(
  node: SceneNode,
  project: Project,
  page: Page | null,
  options: RenderOptions,
  resolveAssetUrl: AssetUrlResolver,
  prefix: string,
  depth: number,
): ReactElement {
  const settings = node.overlay;
  if (!settings) throw new Error("renderOverlayLayer needs an overlay node.");
  return (
    <div
      key={node.id}
      className={`wfm-overlay wfm-overlay--${settings.position}`}
      tabIndex={-1}
      {...overlayWrapperAttributes(node.id, settings)}
      aria-hidden="true"
    >
      {settings.backdrop ? (
        <div className="wfm-overlay__backdrop" data-wfm-overlay-dismiss="true" />
      ) : null}
      <div className="wfm-overlay__content">
        {renderNodeInternal(
          node,
          project,
          page,
          options,
          { parentLayout: "none", renderMode: options.mode },
          resolveAssetUrl,
          prefix,
          depth,
        )}
      </div>
    </div>
  );
}

function renderFrame(
  node: Extract<SceneNode, { type: "frame" }>,
  props: BoxProps,
  project: Project,
  page: Page | null,
  options: RenderOptions,
  context: StyleContext,
  prefix: string,
  resolveAssetUrl: AssetUrlResolver,
  depth: number,
): ReactElement {
  const editor = options.mode === "editor";
  const overlayChildren =
    !editor && context.parentLayout === "root"
      ? node.children.filter((child) => child.overlay)
      : [];
  const flowChildren =
    overlayChildren.length > 0
      ? node.children.filter((child) => !child.overlay)
      : node.children;
  const listItems = node.cmsList ? resolveCmsListItems(project, node.cmsList) : null;
  const inheritedItem = context.cmsItemId ?? null;
  const childEntries = listItems
    ? flowChildren.flatMap((child) =>
        listItems.map((item) => ({ child, itemId: item.id })),
      )
    : flowChildren.map((child) => ({ child, itemId: inheritedItem }));
  return (
    <div
      className={classNameFor(prefix, node)}
      style={editor ? resolveBoxStyles(props, context, resolveAssetUrl) : undefined}
      {...nodeDataAttributes(node, options, context.cmsItemId)}
      {...scrollDataAttributes(node)}
      {...pointerDataAttributes(node.interactions)}
      {...conditionDataAttributes(node.interactions)}
      {...overlayTriggerAttributes(node.interactions)}
      {...setVariantAttributes(node.interactions)}
    >
      {childEntries.map(({ child, itemId }) => (
        <Fragment key={`${child.id}:${itemId ?? ""}`}>
          {renderNodeInternal(
            child,
            project,
            page,
            options,
            childContext(props, options.mode, itemId),
            resolveAssetUrl,
            prefix,
            depth,
          )}
        </Fragment>
      ))}
      {overlayChildren.map((child) => (
        <Fragment key={child.id}>
          {renderOverlayLayer(child, project, page, options, resolveAssetUrl, prefix, depth)}
        </Fragment>
      ))}
    </div>
  );
}

/** Hard line breaks stay visible in both editor and publish markup. */
function renderTextContent(content: string, paragraphSpacing = 0): ReactNode {
  if (!content.includes("\n")) return content;
  const paragraphs = content.split(/\n{2,}/);
  if (paragraphSpacing > 0 && paragraphs.length > 1) {
    return paragraphs.map((paragraph, index) => (
      <Fragment key={index}>
        {index > 0 ? (
          <span
            aria-hidden="true"
            style={{ display: "block", height: `${paragraphSpacing}px` }}
          />
        ) : null}
        {renderTextContent(paragraph, 0)}
      </Fragment>
    ));
  }
  return content.split("\n").map((line, index) => (
    <Fragment key={index}>
      {index > 0 ? <br /> : null}
      {line}
    </Fragment>
  ));
}

function renderText(
  node: TextNode,
  props: TextNode["responsive"]["base"],
  project: Project,
  page: Page | null,
  options: RenderOptions,
  context: StyleContext,
  prefix: string,
  resolveAssetUrl: AssetUrlResolver,
): ReactElement {
  const editor = options.mode === "editor";
  const editing = editor && options.editingNodeId === node.id;
  const bound = page
    ? resolveCmsText(project, page, node, context.cmsItemId ?? options.cmsItemId)
    : null;
  const content = bound ?? props.text.content;
  return (
    <div
      className={classNameFor(prefix, node)}
      style={
        editor
          ? {
              ...resolveTextContainerStyles(props, props.text, context, resolveAssetUrl),
              // The inline editor draws the live text; the layer beneath it
              // stays in the layout but must not show a stale copy.
              ...(editing ? { visibility: "hidden" as const } : {}),
            }
          : undefined
      }
      {...nodeDataAttributes(node, options, context.cmsItemId)}
      {...scrollDataAttributes(node)}
      {...pointerDataAttributes(node.interactions)}
      {...conditionDataAttributes(node.interactions)}
      {...overlayTriggerAttributes(node.interactions)}
      {...setVariantAttributes(node.interactions)}
    >
      <div
        className={textClassFor(prefix, node)}
        style={editor ? resolveTextStyles(props.text) : undefined}
      >
        {renderTextContent(content, props.text.paragraphSpacing ?? 0)}
      </div>
    </div>
  );
}

function renderImage(
  node: ImageNode,
  props: ImageNode["responsive"]["base"],
  project: Project,
  page: Page | null,
  options: RenderOptions,
  context: StyleContext,
  prefix: string,
  resolveAssetUrl: AssetUrlResolver,
): ReactElement {
  const editor = options.mode === "editor";
  // A CMS image replaces the asset source but keeps the authored fit and alt.
  const cmsImage = page
    ? resolveCmsImage(project, page, node, context.cmsItemId ?? options.cmsItemId)
    : null;
  const image = cmsImage ? { ...props.image, assetId: cmsImage.assetId, src: "" } : props.image;
  const src = resolveImageSource(image, resolveAssetUrl);
  return (
    <div
      className={classNameFor(prefix, node)}
      style={editor ? resolveBoxStyles(props, context, resolveAssetUrl) : undefined}
      {...nodeDataAttributes(node, options, context.cmsItemId)}
      {...scrollDataAttributes(node)}
      {...pointerDataAttributes(node.interactions)}
      {...conditionDataAttributes(node.interactions)}
      {...overlayTriggerAttributes(node.interactions)}
      {...setVariantAttributes(node.interactions)}
    >
      {src ? (
        <img
          className={imageClassFor(prefix, node)}
          style={editor ? resolveImageStyles(props.image) : undefined}
          src={src}
          alt={props.image.alt}
        />
      ) : (
        <div
          className={imageClassFor(prefix, node)}
          style={editor ? IMAGE_PLACEHOLDER : undefined}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

function renderCodeComponent(
  node: CodeComponentNode,
  props: CodeComponentNode["responsive"]["base"],
  project: Project,
  options: RenderOptions,
  context: StyleContext,
  prefix: string,
  resolveAssetUrl: AssetUrlResolver,
): ReactElement {
  const editor = options.mode === "editor";
  const publish = options.mode === "publish";
  // A missing definition still renders its wrapper: the editor callback decides
  // what to show, and publish emits whatever props are available.
  const definition = project.codeComponents.find((entry) => entry.id === node.codeComponentId);

  return (
    <div
      className={classNameFor(prefix, node)}
      style={editor ? resolveBoxStyles(props, context, resolveAssetUrl) : undefined}
      {...nodeDataAttributes(node, options, context.cmsItemId)}
      {...scrollDataAttributes(node)}
      {...pointerDataAttributes(node.interactions)}
      {...conditionDataAttributes(node.interactions)}
      {...overlayTriggerAttributes(node.interactions)}
      {...setVariantAttributes(node.interactions)}
      {...(publish
        ? {
            "data-wfm-code": node.codeComponentId,
            "data-wfm-code-props": JSON.stringify({
              ...(definition?.defaultProps ?? {}),
              ...node.propertyValues,
            }),
          }
        : {})}
    >
      {options.renderCodeComponent?.(node, project, options.breakpointId) ?? null}
    </div>
  );
}

function renderComponentInstance(
  node: ComponentInstanceNode,
  props: ComponentInstanceNode["responsive"]["base"],
  project: Project,
  page: Page | null,
  options: RenderOptions,
  context: StyleContext,
  prefix: string,
  resolveAssetUrl: AssetUrlResolver,
  depth: number,
): ReactNode {
  const editor = options.mode === "editor";
  const resolved = depth <= 8 ? resolveComponentInstance(project, node) : null;

  if (!resolved || !resolved.root.visible) {
    if (!editor) return null;
    const placeholder: CSSProperties = {
      ...resolveBoxStyles(props, context, resolveAssetUrl),
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      border: "1px dashed #9ca3af",
      color: "#6b7280",
      fontSize: "12px",
      padding: "8px",
      overflow: "hidden",
    };
    const scroll =
      firstInteraction(node.interactions, "scroll") ??
      (resolved ? firstInteraction(resolved.root.interactions, "scroll") : undefined);
    return (
      <div
        className={classNameFor(prefix, node)}
        style={placeholder}
        {...nodeDataAttributes(node, options, context.cmsItemId)}
        {...scrollHookAttributes(scroll)}
        {...pointerDataAttributes([
          ...(node.interactions ?? []),
          ...(resolved?.root.interactions ?? []),
        ])}
        {...conditionDataAttributes([
          ...(node.interactions ?? []),
          ...(resolved?.root.interactions ?? []),
        ])}
        {...overlayTriggerAttributes([
          ...(node.interactions ?? []),
          ...(resolved?.root.interactions ?? []),
        ])}
        {...setVariantAttributes([
          ...(node.interactions ?? []),
          ...(resolved?.root.interactions ?? []),
        ])}
      >
        {node.name}
      </div>
    );
  }

  const mergedProps = resolveInstanceBox(project, node, options.breakpointId, resolved.root);
  if (!mergedProps) return null;
  applySlotContents(resolved.root, node.slotContents);

  const variantTarget = editor ? undefined : options.setVariantTargets?.get(node.id);
  if (variantTarget) {
    const variants = variantTarget.variantIds.flatMap((variantId) => {
      const variantResolved = resolveComponentInstance(project, node, variantId);
      if (!variantResolved || !variantResolved.root.visible) return [];
      const variantProps = resolveInstanceBox(
        project,
        node,
        options.breakpointId,
        variantResolved.root,
      );
      if (!variantProps) return [];
      applySlotContents(variantResolved.root, node.slotContents);
      return [{ variantId, resolved: variantResolved, props: variantProps }];
    });
    if (variants.length === 0) return null;
    return (
      <div
        className={classNameFor(prefix, node)}
        data-wfm-variant-target={node.id}
        {...nodeDataAttributes(node, options, context.cmsItemId)}
        {...scrollDataAttributes(node)}
        {...pointerDataAttributes(node.interactions)}
        {...conditionDataAttributes(node.interactions)}
        {...overlayTriggerAttributes(node.interactions)}
      {...setVariantAttributes(node.interactions)}
      >
        {variants.map((variant) => (
          <div
            key={variant.variantId}
            className={variantClassFor(prefix, node, variant.variantId)}
            data-wfm-variant={variant.variantId}
            data-wfm-variant-active={
              variant.variantId === variantTarget.initialVariantId ? "true" : "false"
            }
          >
            {variant.resolved.root.children.map((child) => (
              <Fragment key={child.id}>
                {renderNodeInternal(
                  child,
                  project,
                  page,
                  options,
                  childContext(variant.props, options.mode, context.cmsItemId),
                  resolveAssetUrl,
                  variantChildPrefix(prefix, node, variant.variantId),
                  depth + 1,
                )}
              </Fragment>
            ))}
          </div>
        ))}
      </div>
    );
  }

  const scroll =
    firstInteraction(node.interactions, "scroll") ??
    firstInteraction(resolved.root.interactions, "scroll");
  const childPrefix = editor ? "" : childClassPrefix(prefix, node);

  return (
    <div
      className={classNameFor(prefix, node)}
      style={editor ? resolveBoxStyles(mergedProps, context, resolveAssetUrl) : undefined}
      {...nodeDataAttributes(node, options, context.cmsItemId)}
      {...scrollHookAttributes(scroll)}
      {...pointerDataAttributes([
        ...(node.interactions ?? []),
        ...(resolved.root.interactions ?? []),
      ])}
      {...conditionDataAttributes([
        ...(node.interactions ?? []),
        ...(resolved.root.interactions ?? []),
      ])}
      {...overlayTriggerAttributes([
        ...(node.interactions ?? []),
        ...(resolved.root.interactions ?? []),
      ])}
      {...setVariantAttributes([
        ...(node.interactions ?? []),
        ...(resolved.root.interactions ?? []),
      ])}
    >
      {resolved.root.children.map((child) => (
        <Fragment key={child.id}>
          {renderNodeInternal(
            child,
            project,
            page,
            options,
            childContext(mergedProps, options.mode, context.cmsItemId),
            resolveAssetUrl,
            childPrefix,
            depth + 1,
          )}
        </Fragment>
      ))}
    </div>
  );
}

function renderNodeInternal(
  node: SceneNode,
  project: Project,
  page: Page | null,
  options: RenderOptions,
  context: StyleContext,
  resolveAssetUrl: AssetUrlResolver,
  prefix: string,
  depth: number,
): ReactNode {
  if (!node.visible) return null;

  switch (node.type) {
    case "frame": {
      const props = resolveNodeProps(node, options.breakpointId, project.breakpoints);
      return renderFrame(
        node,
        props,
        project,
        page,
        options,
        context,
        prefix,
        resolveAssetUrl,
        depth,
      );
    }
    case "text": {
      const props = resolveNodeProps(node, options.breakpointId, project.breakpoints);
      return renderText(
        node,
        props,
        project,
        page,
        options,
        context,
        prefix,
        resolveAssetUrl,
      );
    }
    case "image": {
      const props = resolveNodeProps(node, options.breakpointId, project.breakpoints);
      return renderImage(
        node,
        props,
        project,
        page,
        options,
        context,
        prefix,
        resolveAssetUrl,
      );
    }
    case "codeComponent": {
      const props = resolveNodeProps(node, options.breakpointId, project.breakpoints);
      return renderCodeComponent(
        node,
        props,
        project,
        options,
        context,
        prefix,
        resolveAssetUrl,
      );
    }
    case "componentInstance": {
      const props = resolveNodeProps(node, options.breakpointId, project.breakpoints);
      return renderComponentInstance(
        node,
        props,
        project,
        page,
        options,
        context,
        prefix,
        resolveAssetUrl,
        depth,
      );
    }
    default:
      return null;
  }
}

/** Renders a single node subtree. Exposed for tests and editor tooling. */
export function renderNode(node: SceneNode, project: Project, options: RenderOptions): ReactNode {
  return renderNodeInternal(
    node,
    project,
    null,
    options,
    { parentLayout: "root", renderMode: options.mode },
    createAssetUrlResolver(project, options),
    "",
    0,
  );
}

/**
 * The shared page renderer. In editor mode every element carries inline styles
 * and `data-node-*` attributes; in publish mode it carries only stable classes,
 * leaving node styling to `buildPageCss`. The page fill is inlined in both
 * modes so a per-page background survives the shared publish stylesheet.
 */
export function PageView({ project, page, options }: PageViewProps): ReactElement {
  const resolveAssetUrl = createAssetUrlResolver(project, options);
  const setVariantTargets =
    options.mode === "editor" || options.setVariantTargets
      ? options.setVariantTargets
      : collectSetVariantTargets(project, page);
  const renderOptions =
    setVariantTargets && setVariantTargets.size > 0
      ? { ...options, setVariantTargets }
      : options;
  const fillStyles = resolveFillStyles(page.background, resolveAssetUrl);
  const pageStyle: CSSProperties | undefined =
    options.mode === "editor"
      ? { position: "relative", ...fillStyles }
      : page.background
        ? { backgroundColor: "transparent", ...fillStyles }
        : { background: "none" };

  return (
    <div className="wfm-page" style={pageStyle}>
      {renderNodeInternal(
        page.root,
        project,
        page,
        renderOptions,
        { parentLayout: "root", renderMode: options.mode },
        resolveAssetUrl,
        "",
        0,
      )}
    </div>
  );
}
