import type {
  BoxProps,
  Interaction,
  InteractionDirection,
  OverlaySettings,
  Page,
  Project,
  SceneNode,
  StyleProps,
} from "@webfm/model";
import { resolveNodeProps } from "@webfm/model";
import type { CSSProperties } from "react";
import { createAssetUrlResolver } from "./assets";
import {
  applySlotContents,
  collectSetVariantTargets,
  resolveComponentInstance,
  resolveInstanceBox,
  type SetVariantTargetInfo,
} from "./components";
import { conditionsFor } from "./conditions";
import { pageOverlays } from "./overlays";
import { interactionsFor } from "./interactions";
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
import type { RenderOptions, StyleContext } from "./types";

const RESET_CSS = `*,
*::before,
*::after {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
}

body {
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
}

img {
  display: block;
  max-width: 100%;
}`;

interface ChildRule {
  className: string;
  styles: CSSProperties;
}

interface StyleEntry {
  className: string;
  styles: CSSProperties;
  interactions: Interaction[];
  text?: ChildRule;
  image?: ChildRule;
}

function kebabCase(key: string): string {
  return key.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`);
}

/** Serialises a style object into CSS declarations. */
export function styleToCss(style: CSSProperties): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(style)) {
    if (value === undefined || value === null || value === "" || value === false) continue;
    parts.push(`${kebabCase(key)}: ${String(value)};`);
  }
  return parts.join(" ");
}

/** One CSS rule, or an empty string when the style has no declarations. */
export function rule(selector: string, style: CSSProperties): string {
  const declarations = styleToCss(style);
  return declarations ? `${selector} { ${declarations} }` : "";
}

function childContext(props: BoxProps): StyleContext {
  return {
    parentLayout: props.layout.mode,
    parentDirection: props.layout.direction,
    renderMode: "publish",
  };
}

/* --------------------------------------------------------------- interactions */

/** CSS-safe keyframes name for an interaction animation. */
function animationName(
  interactionId: string,
  kind: "appear" | "scroll" | "loop",
  breakpointId?: string,
): string {
  const safe = interactionId.trim().replace(/[^a-zA-Z0-9_-]+/g, "-");
  const suffix = breakpointId
    ? `-${breakpointId.trim().replace(/[^a-zA-Z0-9_-]+/g, "-")}`
    : "";
  return `wfm-${safe}-${kind}${suffix}`;
}

/** Escapes an interaction id for use inside a double-quoted attribute selector. */
function cssAttributeValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/** Offset from the direction the element slides in from or towards. */
function slideTransform(direction: InteractionDirection, distance: number): string {
  switch (direction) {
    case "up":
      return `translate3d(0, ${distance}px, 0)`;
    case "down":
      return `translate3d(0, -${distance}px, 0)`;
    case "left":
      return `translate3d(${distance}px, 0, 0)`;
    case "right":
      return `translate3d(-${distance}px, 0, 0)`;
  }
}

function baseOpacity(styles: CSSProperties): number {
  return typeof styles.opacity === "number" ? styles.opacity : 1;
}

function baseTransform(styles: CSSProperties): string | undefined {
  return typeof styles.transform === "string" ? styles.transform : undefined;
}

function composeTransform(
  base: string | undefined,
  additions: readonly string[],
): string | undefined {
  const values = [...additions, ...(base ? [base] : [])];
  return values.length > 0 ? values.join(" ") : undefined;
}

function easingCss(interaction: Interaction): string {
  if (interaction.easing !== "cubic-bezier") return interaction.easing;
  const [x1, y1, x2, y2] = interaction.customEasing ?? [0.4, 0, 0.2, 1];
  return `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`;
}

function interactionTiming(interaction: Interaction): string {
  return `${interaction.duration}ms ${easingCss(interaction)} ${interaction.delay}ms`;
}

function interactionTransition(interactions: readonly Interaction[]): string {
  const opacityEffect =
    interactions.find((interaction) => interaction.effect === "fade") ?? interactions[0]!;
  const transformEffect =
    interactions.find((interaction) => interaction.effect !== "fade") ?? interactions[0]!;
  return `opacity ${interactionTiming(opacityEffect)}, transform ${interactionTiming(transformEffect)}`;
}

function appearAnimation(interaction: Interaction, breakpointId?: string): string {
  return `${animationName(interaction.id, "appear", breakpointId)} ${interaction.duration}ms ${easingCss(interaction)} ${interaction.delay}ms both`;
}

function loopAnimation(interaction: Interaction, breakpointId?: string): string {
  return `${animationName(interaction.id, "loop", breakpointId)} ${interaction.duration}ms ${easingCss(interaction)} ${interaction.delay}ms infinite alternate`;
}

function scrollAnimation(interaction: Interaction, breakpointId?: string): string {
  // `backwards` covers the delay without leaving the finished animation
  // filling opacity/transform forever, which would pin :hover/:active.
  return `${animationName(interaction.id, "scroll", breakpointId)} ${interaction.duration}ms ${easingCss(interaction)} ${interaction.delay}ms backwards`;
}

/** Base styles plus the node's appear animation and hover/tap transition. */
function stylesWithInteractions(entry: StyleEntry, breakpointId?: string): CSSProperties {
  const styles: CSSProperties = { ...entry.styles };

  const appear = interactionsFor(entry.interactions, "appear");
  // Scroll has its own reveal animation, and loop pulses forever; one animation
  // owns the slot. Scroll wins, then loop, then appear.
  const scroll = interactionsFor(entry.interactions, "scroll");
  const loop = interactionsFor(entry.interactions, "loop");
  const loopGated = conditionsFor(entry.interactions, "loop").length > 0;
  const appearGated = conditionsFor(entry.interactions, "appear").length > 0;
  if (scroll.length === 0 && loop.length > 0) {
    // A conditioned trigger cannot live in the base rule; its animation is
    // emitted under `.wfm-loop-met` instead.
    if (!loopGated) styles.animation = loopAnimation(loop[0]!, breakpointId);
  } else if (appear.length > 0 && scroll.length === 0) {
    if (!appearGated) styles.animation = appearAnimation(appear[0]!, breakpointId);
  }
  if (scroll.some((interaction) => (interaction.scrollSpeed ?? 0) !== 0)) {
    styles.translate = "0 var(--wfm-parallax, 0px)";
  }

  // One transition covers both properties; hover wins when both are present.
  const hover = interactionsFor(entry.interactions, "hover");
  const tap = interactionsFor(entry.interactions, "tap");
  const press = interactionsFor(entry.interactions, "press");
  const drag = interactionsFor(entry.interactions, "drag");
  const transitionGroup =
    hover.length > 0 ? hover : tap.length > 0 ? tap : press.length > 0 ? press : drag;
  if (transitionGroup.length > 0) {
    styles.transition = interactionTransition(transitionGroup);
  }

  return styles;
}

/** Target state for a hover or tap rule, composing every effect of a trigger. */
function interactionStateStyles(
  interactions: readonly Interaction[],
  base: CSSProperties,
  tap: boolean,
): CSSProperties {
  const styles: CSSProperties = {};
  const fade = interactions.find((interaction) => interaction.effect === "fade");
  if (fade) {
    const opacity = tap ? 0.5 : baseOpacity(base) < 1 ? baseOpacity(base) * 0.6 : 0.6;
    styles.opacity = Number(opacity.toFixed(3));
  }

  const additions: string[] = [];
  for (const interaction of interactions) {
    if (interaction.effect === "slide") {
      additions.push(slideTransform(interaction.direction, tap ? 2 : 4));
    } else if (interaction.effect === "scale") {
      additions.push(`scale(${tap ? 0.97 : 1.03})`);
    }
  }
  const transform = composeTransform(baseTransform(base), additions);
  if (transform) styles.transform = transform;
  return styles;
}

/**
 * One appear @keyframes block, preserving the base transform and combining
 * every appear effect on the node.
 */
function appearKeyframes(
  interactions: readonly Interaction[],
  base: CSSProperties,
  breakpointId?: string,
): string {
  const first = interactions[0]!;
  const from: CSSProperties = { opacity: 0 };
  const to: CSSProperties = { opacity: baseOpacity(base) };
  const additions: string[] = [];
  for (const interaction of interactions) {
    if (interaction.effect === "slide") {
      additions.push(slideTransform(interaction.direction, 16));
    } else if (interaction.effect === "scale") {
      additions.push("scale(0.95)");
    }
  }
  const transform = baseTransform(base);
  const fromTransform = composeTransform(transform, additions);
  if (fromTransform) from.transform = fromTransform;
  if (transform ?? fromTransform) to.transform = transform ?? "none";

  return `@keyframes ${animationName(first.id, "appear", breakpointId)} {\n  from { ${styleToCss(from)} }\n  to { ${styleToCss(to)} }\n}`;
}

/**
 * One loop @keyframes block pulsing from the base state to the combined loop
 * target.
 */
function loopKeyframes(
  interactions: readonly Interaction[],
  base: CSSProperties,
  breakpointId?: string,
): string {
  const first = interactions[0]!;
  const transform = baseTransform(base);
  const from: CSSProperties = { opacity: baseOpacity(base) };
  if (transform) from.transform = transform;

  const to: CSSProperties = { opacity: baseOpacity(base) };
  const additions: string[] = [];
  for (const interaction of interactions) {
    if (interaction.effect === "slide") {
      additions.push(slideTransform(interaction.direction, 8));
    } else if (interaction.effect === "scale") {
      additions.push("scale(1.03)");
    }
  }
  if (interactions.some((interaction) => interaction.effect === "fade")) {
    to.opacity =
      baseOpacity(base) < 1 ? Number((baseOpacity(base) * 0.6).toFixed(3)) : 0.6;
  }
  const toTransform = composeTransform(transform, additions);
  if (toTransform) to.transform = toTransform;

  return `@keyframes ${animationName(first.id, "loop", breakpointId)} {\n  from { ${styleToCss(from)} }\n  to { ${styleToCss(to)} }\n}`;
}

/**
 * The state a scroll layer starts in before it enters the viewport, composing
 * every scroll effect on the node.
 */
function scrollInitialStyles(
  interactions: readonly Interaction[],
  base: CSSProperties,
): CSSProperties {
  const additions: string[] = [];
  for (const interaction of interactions) {
    if (interaction.effect === "slide") {
      additions.push(slideTransform(interaction.direction, 16));
    } else if (interaction.effect === "scale") {
      additions.push("scale(0.95)");
    }
  }
  const transform = composeTransform(baseTransform(base), additions);
  return transform ? { opacity: 0, transform } : { opacity: 0 };
}

/** The resolved final state a scroll layer settles in at one breakpoint. */
function scrollFinalStyles(base: CSSProperties): CSSProperties {
  return { opacity: baseOpacity(base), transform: baseTransform(base) ?? "none" };
}

/** One scroll @keyframes block; mirrors the appear end-state rules. */
function scrollKeyframes(
  interactions: readonly Interaction[],
  base: CSSProperties,
  breakpointId?: string,
): string {
  const first = interactions[0]!;
  return `@keyframes ${animationName(first.id, "scroll", breakpointId)} {\n  from { ${styleToCss(scrollInitialStyles(interactions, base))} }\n  to { ${styleToCss(scrollFinalStyles(base))} }\n}`;
}

/**
 * Hidden start state and reveal animation for a scroll layer. The hidden rule
 * is scoped to `.wfm-js`, so a visitor without JavaScript always sees the
 * resolved final styles from the node rule.
 */
function scrollRules(entry: StyleEntry, breakpointId?: string): string[] {
  const scroll = interactionsFor(entry.interactions, "scroll");
  const first = scroll[0];
  if (!first) return [];
  const gate =
    conditionsFor(entry.interactions, "scroll").length > 0 ? ".wfm-scroll-met" : "";
  const selector = `.wfm-js ${gate}[data-wfm-scroll="${cssAttributeValue(first.id)}"]`;
  const revealed = `${selector}.wfm-revealed`;
  const finalStyles = scrollFinalStyles(entry.styles);
  return [
    // The hidden state stops applying the moment the runtime reveals the layer,
    // so the node's base styles and :hover/:active rules win again.
    rule(`${selector}:not(.wfm-revealed)`, scrollInitialStyles(scroll, entry.styles)),
    rule(revealed, { animation: scrollAnimation(first, breakpointId) }),
    // Reduced motion: reveal instantly when in view, with no animation fill.
    `@media (prefers-reduced-motion: reduce) {\n  ${rule(revealed, { animation: "none" })}\n}`,
    // Printing has no scrolling: show every scroll layer in its final state.
    `@media print {\n  ${rule(selector, { animation: "none", ...finalStyles })}\n}`,
  ];
}

/**
 * Collects the styles of every rendered element at one breakpoint. The tree
 * walk mirrors the renderer, including component variant expansion.
 */
/** A box whose visual style is owned by the rendered variant wrappers. */
const NEUTRAL_STYLE: StyleProps = {
  fill: null,
  border: null,
  radius: { topLeft: 0, topRight: 0, bottomRight: 0, bottomLeft: 0 },
  shadows: [],
  opacity: 1,
  overflow: "visible",
  overflowX: null,
  overflowY: null,
  blendMode: "normal",
  rotate: 0,
  clip: null,
};

function collectEntries(
  project: Project,
  page: Page,
  breakpointId: string,
  resolveAssetUrl: AssetUrlResolver,
  setVariantTargets: ReadonlyMap<string, SetVariantTargetInfo>,
): StyleEntry[] {
  const entries = new Map<string, StyleEntry>();

  const visit = (
    node: SceneNode,
    context: StyleContext,
    depth: number,
    prefix: string,
  ): void => {
    if (!node.visible) return;
    const classId = prefix.length > 0 ? `${prefix}${node.id}` : node.id;
    const className = nodeClassName(classId);

    switch (node.type) {
      case "frame": {
        const props = resolveNodeProps(node, breakpointId, project.breakpoints);
        entries.set(className, {
          className,
          styles: resolveBoxStyles(props, context, resolveAssetUrl),
          interactions: node.interactions ?? [],
        });
        for (const child of node.children) visit(child, childContext(props), depth, prefix);
        break;
      }
      case "text": {
        const props = resolveNodeProps(node, breakpointId, project.breakpoints);
        entries.set(className, {
          className,
          styles: resolveTextContainerStyles(props, props.text, context, resolveAssetUrl),
          interactions: node.interactions ?? [],
          text: { className: textClassName(classId), styles: resolveTextStyles(props.text) },
        });
        break;
      }
      case "image": {
        const props = resolveNodeProps(node, breakpointId, project.breakpoints);
        entries.set(className, {
          className,
          styles: resolveBoxStyles(props, context, resolveAssetUrl),
          interactions: node.interactions ?? [],
          image: { className: imageClassName(classId), styles: resolveImageStyles(props.image) },
        });
        break;
      }
      case "codeComponent": {
        const props = resolveNodeProps(node, breakpointId, project.breakpoints);
        entries.set(className, {
          className,
          styles: resolveBoxStyles(props, context, resolveAssetUrl),
          interactions: node.interactions ?? [],
        });
        break;
      }
      case "componentInstance": {
        if (depth > 8) break;
        const variantTarget = setVariantTargets.get(node.id);
        if (variantTarget) {
          const initialResolved = resolveComponentInstance(
            project,
            node,
            variantTarget.initialVariantId,
          );
          const initialProps = initialResolved
            ? resolveInstanceBox(project, node, breakpointId, initialResolved.root)
            : null;
          if (!initialResolved || !initialProps) break;
          const positioningProps: BoxProps = {
            ...initialProps,
            layout: { ...initialProps.layout, mode: "none" },
            style: NEUTRAL_STYLE,
          };
          entries.set(className, {
            className,
            styles: resolveBoxStyles(positioningProps, context, resolveAssetUrl),
            interactions: node.interactions ?? [],
          });
          for (const variantId of variantTarget.variantIds) {
            const resolved = resolveComponentInstance(project, node, variantId);
            if (!resolved || !resolved.root.visible) continue;
            const mergedProps = resolveInstanceBox(
              project,
              node,
              breakpointId,
              resolved.root,
            );
            if (!mergedProps) continue;
            applySlotContents(resolved.root, node.slotContents);
            const variantClassName = nodeClassName(`${classId}--${variantId}`);
            entries.set(variantClassName, {
              className: variantClassName,
              styles: {
                ...resolveBoxStyles(mergedProps, context, resolveAssetUrl),
                position: "absolute",
                left: "0px",
                top: "0px",
                width: "100%",
                height: "100%",
                margin: "0",
              },
              interactions: resolved.root.interactions ?? [],
            });
            for (const child of resolved.root.children) {
              visit(child, childContext(mergedProps), depth + 1, `${classId}--${variantId}--`);
            }
          }
          break;
        }
        const resolved = resolveComponentInstance(project, node);
        if (!resolved || !resolved.root.visible) break;

        const mergedProps = resolveInstanceBox(project, node, breakpointId, resolved.root);
        if (!mergedProps) break;
        applySlotContents(resolved.root, node.slotContents);
        entries.set(className, {
          className,
          styles: resolveBoxStyles(mergedProps, context, resolveAssetUrl),
          // The variant root is not rendered as its own element; its effects
          // belong to the instance wrapper. Instance effects win on conflicts.
          interactions: [
            ...(node.interactions ?? []),
            ...(resolved.root.interactions ?? []),
          ],
        });
        for (const child of resolved.root.children) {
          visit(child, childContext(mergedProps), depth + 1, `${classId}--`);
        }
        break;
      }
      default:
        break;
    }
  };

  visit(page.root, { parentLayout: "root", renderMode: "publish" }, 0, "");
  return [...entries.values()];
}

function rulesForEntries(entries: StyleEntry[], breakpointId?: string): string {
  const rules: string[] = [];
  for (const entry of entries) {
    rules.push(rule(`.${entry.className}`, stylesWithInteractions(entry, breakpointId)));
    if (entry.text) rules.push(rule(`.${entry.text.className}`, entry.text.styles));
    if (entry.image) rules.push(rule(`.${entry.image.className}`, entry.image.styles));

    // Conditioned appear/loop animations move from the base rule to a gate so
    // an unmet condition leaves the layer in its resolved state.
    const gateFor = (trigger: "appear" | "loop"): string =>
      conditionsFor(entry.interactions, trigger).length > 0 ? `.wfm-${trigger}-met` : "";
    const gatedAppear = interactionsFor(entry.interactions, "appear");
    if (gatedAppear.length > 0 && gateFor("appear")) {
      rules.push(
        rule(`.wfm-js ${gateFor("appear")}.${entry.className}`, {
          animation: appearAnimation(gatedAppear[0]!, breakpointId),
        }),
      );
    }
    const gatedLoop = interactionsFor(entry.interactions, "loop");
    if (gatedLoop.length > 0 && gateFor("loop")) {
      rules.push(
        rule(`.wfm-js ${gateFor("loop")}.${entry.className}`, {
          animation: loopAnimation(gatedLoop[0]!, breakpointId),
        }),
      );
    }

    const hover = interactionsFor(entry.interactions, "hover");
    if (hover.length > 0) {
      const gate =
        conditionsFor(entry.interactions, "hover").length > 0 ? ".wfm-hover-met" : "";
      rules.push(
        rule(
          `${gate}.${entry.className}:hover`,
          interactionStateStyles(hover, entry.styles, false),
        ),
      );
    }
    const tap = interactionsFor(entry.interactions, "tap");
    if (tap.length > 0) {
      const gate =
        conditionsFor(entry.interactions, "tap").length > 0 ? ".wfm-tap-met" : "";
      rules.push(
        rule(
          `${gate}.${entry.className}:active`,
          interactionStateStyles(tap, entry.styles, true),
        ),
      );
    }
    const press = interactionsFor(entry.interactions, "press");
    if (press.length > 0) {
      const gate =
        conditionsFor(entry.interactions, "press").length > 0 ? ".wfm-press-met" : "";
      rules.push(
        rule(
          `${gate}.${entry.className}.wfm-pressed`,
          interactionStateStyles(press, entry.styles, true),
        ),
      );
    }
    const drag = interactionsFor(entry.interactions, "drag");
    if (drag.length > 0) {
      const gate =
        conditionsFor(entry.interactions, "drag").length > 0 ? ".wfm-drag-met" : "";
      rules.push(
        rule(
          `${gate}.${entry.className}.wfm-dragging`,
          interactionStateStyles(drag, entry.styles, false),
        ),
      );
    }
    const loop = interactionsFor(entry.interactions, "loop");
    if (loop.length > 0) {
      rules.push(
        `@media (prefers-reduced-motion: reduce) {\n  ${rule(`${gateFor("loop")}.${entry.className}`, { animation: "none" })}\n}`,
      );
    }
    rules.push(...scrollRules(entry, breakpointId));
  }
  return rules.filter(Boolean).join("\n");
}

/** Interaction keyframes are page-wide; emit each interaction once. */
function keyframesForEntries(entries: StyleEntry[], breakpointId?: string): string[] {
  const seen = new Set<string>();
  const blocks: string[] = [];
  for (const entry of entries) {
    const appear = interactionsFor(entry.interactions, "appear");
    const appearId = appear[0]?.id;
    if (appearId && !seen.has(`appear:${appearId}`)) {
      seen.add(`appear:${appearId}`);
      blocks.push(appearKeyframes(appear, entry.styles, breakpointId));
    }
    const scroll = interactionsFor(entry.interactions, "scroll");
    const scrollId = scroll[0]?.id;
    if (scrollId && !seen.has(`scroll:${scrollId}`)) {
      seen.add(`scroll:${scrollId}`);
      blocks.push(scrollKeyframes(scroll, entry.styles, breakpointId));
    }
    const loop = interactionsFor(entry.interactions, "loop");
    const loopId = loop[0]?.id;
    if (loopId && scroll.length === 0 && !seen.has(`loop:${loopId}`)) {
      seen.add(`loop:${loopId}`);
      blocks.push(loopKeyframes(loop, entry.styles, breakpointId));
    }
  }
  return blocks;
}

function overlayEasingCss(settings: OverlaySettings): string {
  if (settings.easing !== "cubic-bezier") return settings.easing;
  const [x1, y1, x2, y2] = settings.customEasing ?? [0.4, 0, 0.2, 1];
  return `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`;
}

/**
 * Page overlay chrome and per-overlay enter animations. Emitted after the
 * breakpoint blocks so position overrides win over resolved layer rules.
 */
function overlayCss(page: Page): string {
  const overlays = pageOverlays(page);
  if (overlays.length === 0) return "";
  const rules: string[] = [
    rule(".wfm-overlay", {
      position: "fixed",
      inset: "0",
      display: "none",
      zIndex: "1000",
      alignItems: "center",
      justifyContent: "center",
    }),
    rule(".wfm-overlay.wfm-overlay-open", { display: "flex" }),
    rule(".wfm-overlay--center", {
      alignItems: "center",
      justifyContent: "center",
    }),
    rule(".wfm-overlay__backdrop", {
      position: "absolute",
      inset: "0",
      background: "rgba(0, 0, 0, 0.5)",
    }),
    rule(".wfm-overlay__content", {
      position: "relative",
      zIndex: "1",
      maxWidth: "100%",
      maxHeight: "100%",
      display: "flex",
    }),
    rule(".wfm-overlay--top", {
      alignItems: "flex-start",
      justifyContent: "center",
      padding: "24px",
    }),
    rule(".wfm-overlay--bottom", {
      alignItems: "flex-end",
      justifyContent: "center",
      padding: "24px",
    }),
    rule(".wfm-overlay--left", {
      alignItems: "center",
      justifyContent: "flex-start",
      padding: "24px",
    }),
    rule(".wfm-overlay--right", {
      alignItems: "center",
      justifyContent: "flex-end",
      padding: "24px",
    }),
    rule("html.wfm-overlay-locked", { overflow: "hidden" }),
  ];

  for (const node of overlays) {
    const settings = node.overlay;
    if (!settings) continue;
    const className = nodeClassName(node.id);
    const selector = `.wfm-overlay[data-wfm-overlay="${cssAttributeValue(node.id)}"]`;
    rules.push(
      rule(`.wfm-overlay .${className}`, {
        position: "relative",
        left: "0px",
        top: "0px",
        margin: "0",
      }),
    );
    const offsetX = settings.offsetX ?? 0;
    const offsetY = settings.offsetY ?? 0;
    if (offsetX !== 0 || offsetY !== 0) {
      rules.push(
        rule(`${selector} .wfm-overlay__content`, {
          translate: `${offsetX}px ${offsetY}px`,
        }),
      );
    }
    const animation = `wfm-overlay-enter-${node.id.replace(/[^a-zA-Z0-9_-]+/g, "-")}`;
    const exitAnimation = `wfm-overlay-exit-${node.id.replace(/[^a-zA-Z0-9_-]+/g, "-")}`;
    const from =
      settings.effect === "fade" ? "opacity: 0;" : "opacity: 0; transform: scale(0.96);";
    rules.push(
      `@keyframes ${animation} {\n  from { ${from} }\n  to { opacity: 1; transform: none; }\n}`,
    );
    rules.push(
      `@keyframes ${exitAnimation} {\n  from { opacity: 1; transform: none; }\n  to { ${from} }\n}`,
    );
    rules.push(
      rule(`${selector}.wfm-overlay-open .wfm-overlay__content`, {
        animation: `${animation} ${settings.duration}ms ${overlayEasingCss(settings)} 0ms both`,
      }),
    );
    rules.push(
      rule(`${selector}.wfm-overlay-closing .wfm-overlay__content`, {
        animation: `${exitAnimation} ${settings.duration}ms ${overlayEasingCss(settings)} 0ms both`,
      }),
    );
    rules.push(
      rule(`${selector}.wfm-overlay-closing`, { pointerEvents: "none" }),
    );
    rules.push(
      `@media (prefers-reduced-motion: reduce) {\n  ${rule(`${selector}.wfm-overlay-open .wfm-overlay__content`, { animation: "none" })}\n  ${rule(`${selector}.wfm-overlay-closing .wfm-overlay__content`, { animation: "none" })}\n}`,
    );
  }
  return rules.join("\n");
}

function indent(text: string): string {
  return text
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");
}

/**
 * Builds the publish stylesheet for a page.
 *
 * Breakpoint media blocks are DISJOINT, and each block contains fully resolved
 * styles for its breakpoint. That matters when a narrower breakpoint removes a
 * declaration present in a wider one (e.g. a gradient fill replaced by a solid
 * fill): if the wider rule also matched, its background-image would still paint
 * over the solid color. The primary block therefore starts at its width, the
 * middle blocks are bounded on both sides, and the narrowest block is
 * `max-width` only so it also covers viewports below its width.
 *
 * Appear and scroll keyframes bake the resolved opacity/transform into their
 * end state, so each breakpoint gets its own keyframes block and animation
 * name. Scroll layers are hidden only under the `.wfm-js` root class, which the
 * runtime script adds, so a no-JS visitor sees the final content.
 */
export function buildPageCss(project: Project, page: Page, options: RenderOptions): string {
  const resolveAssetUrl = createAssetUrlResolver(project, options);
  const chunks: string[] = [RESET_CSS];

  chunks.push(
    rule(".wfm-page", {
      position: "relative",
      ...resolveFillStyles(page.background, resolveAssetUrl),
    }),
  );

  const setVariantTargets = collectSetVariantTargets(project, page);
  const breakpoints = project.breakpoints;
  const primary = breakpoints[0];
  if (primary) {
    const entries = collectEntries(
      project,
      page,
      primary.id,
      resolveAssetUrl,
      setVariantTargets,
    );
    const keyframes = keyframesForEntries(entries);
    if (keyframes.length > 0) chunks.push(keyframes.join("\n\n"));
    const body = rulesForEntries(entries);
    if (breakpoints.length > 1) {
      chunks.push(`@media (min-width: ${primary.width}px) {\n${indent(body)}\n}`);
    } else {
      chunks.push(body);
    }
  }

  for (let index = 1; index < breakpoints.length; index += 1) {
    const breakpoint = breakpoints[index]!;
    const previous = breakpoints[index - 1]!;
    const maxWidth = Math.max(0, previous.width - 1);
    const isNarrowest = index === breakpoints.length - 1;
    const query = isNarrowest
      ? `(max-width: ${maxWidth}px)`
      : `(max-width: ${maxWidth}px) and (min-width: ${breakpoint.width}px)`;
    const entries = collectEntries(
      project,
      page,
      breakpoint.id,
      resolveAssetUrl,
      setVariantTargets,
    );
    const keyframes = keyframesForEntries(entries, breakpoint.id);
    if (keyframes.length > 0) chunks.push(keyframes.join("\n\n"));
    chunks.push(`@media ${query} {\n${indent(rulesForEntries(entries, breakpoint.id))}\n}`);
  }

  const overlays = overlayCss(page);
  if (overlays) chunks.push(overlays);
  if (setVariantTargets.size > 0) {
    chunks.push(
      [
        rule(".wfm-variant", {
          position: "absolute",
          left: "0px",
          top: "0px",
          width: "100%",
          height: "100%",
          opacity: "0",
          visibility: "hidden",
          pointerEvents: "none",
          transition:
            "opacity var(--wfm-variant-duration, 300ms) ease, visibility 0s var(--wfm-variant-duration, 300ms)",
        }),
        rule('.wfm-variant[data-wfm-variant-active="true"]', {
          opacity: "1",
          visibility: "visible",
          pointerEvents: "auto",
          transition: "opacity var(--wfm-variant-duration, 300ms) ease, visibility 0s",
        }),
      ].join("\n"),
    );
  }
  return chunks.filter(Boolean).join("\n\n");
}
