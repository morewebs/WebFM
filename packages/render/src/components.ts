import type {
  BoxProps,
  BreakpointId,
  ComponentDefinition,
  ComponentId,
  ComponentInstanceNode,
  ComponentPropertyValue,
  ComponentVariant,
  DeepPartial,
  FrameNode,
  NodeId,
  Page,
  Project,
  PropertyId,
  SceneNode,
  StyleProps,
  VariantId,
} from "@webfm/model";
import {
  findNode,
  mergeDeep,
  resolveNodeProps,
  resolveResponsive,
  walkNode,
} from "@webfm/model";

export interface ResolvedComponentInstance {
  component: ComponentDefinition;
  variantId: VariantId;
  /** Clone of the variant root with property bindings applied. */
  root: FrameNode;
}

/** The master scene the editor renders while editing a component. */
export interface ResolvedComponentScene {
  component: ComponentDefinition;
  variant: ComponentVariant;
  /** The variant's own root. Not cloned: editor edits must reach the master. */
  root: FrameNode;
}

/** Picks the requested variant, then the default, then the first one. */
function pickVariant(
  component: ComponentDefinition,
  variantId: VariantId | null | undefined,
): ComponentVariant | undefined {
  const requestedId = variantId ?? component.defaultVariantId;
  return (
    component.variants.find((entry) => entry.id === requestedId) ??
    component.variants.find((entry) => entry.id === component.defaultVariantId) ??
    component.variants[0]
  );
}

/**
 * The value a binding should use: the instance's own value, then the active
 * variant's sparse default, then the component-wide property default.
 */
function propertyValueFor(
  component: ComponentDefinition,
  variant: ComponentVariant,
  instance: ComponentInstanceNode,
  propertyId: PropertyId,
): ComponentPropertyValue | undefined {
  const instanceValue = instance.propertyValues[propertyId];
  if (instanceValue !== undefined) return instanceValue;

  const variantValue = variant.propertyDefaults?.[propertyId];
  if (variantValue !== undefined) return variantValue;

  const property = component.properties.find((entry) => entry.id === propertyId);
  return property?.defaultValue;
}

function setPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const segments = path.split(".").filter(Boolean);
  if (segments.length === 0) return;

  let cursor = target;
  for (let index = 0; index < segments.length - 1; index += 1) {
    const key = segments[index]!;
    const next = cursor[key];
    if (typeof next !== "object" || next === null || Array.isArray(next)) {
      cursor[key] = {};
    }
    cursor = cursor[key] as Record<string, unknown>;
  }
  cursor[segments[segments.length - 1]!] = value;
}

/**
 * Resolves a component instance to a cloned variant root. Instance property
 * values are written through the component's bindings into the node's base
 * props, so the result is a normal frame tree the renderer already understands.
 * Missing instance values fall back to each property's declared default.
 */
export function resolveComponentInstance(
  project: Project,
  instance: ComponentInstanceNode,
  variantIdOverride?: VariantId | null,
): ResolvedComponentInstance | null {
  const component = project.components.find((entry) => entry.id === instance.componentId);
  if (!component) return null;

  const variant = pickVariant(
    component,
    variantIdOverride !== undefined ? variantIdOverride : instance.variantId,
  );
  if (!variant) return null;

  const root = structuredClone(variant.root);

  for (const binding of component.bindings) {
    const value = propertyValueFor(component, variant, instance, binding.propertyId);
    if (value === undefined) continue;

    const node = findNode(root, binding.nodeId);
    if (!node) continue;

    // Top-level node fields are not inside responsive.base.
    if (binding.path === "visible") {
      node.visible = Boolean(value);
      continue;
    }
    if (binding.path === "locked") {
      node.locked = Boolean(value);
      continue;
    }
    if (binding.path === "name") {
      node.name = String(value);
      continue;
    }

    // Bindings address resolved props, which live on the base responsive value.
    const props = node.responsive.base as unknown as Record<string, unknown>;
    setPath(props, binding.path, value);
  }

  return { component, variantId: variant.id, root };
}

/**
 * Resolves an instance's effective box for a breakpoint. The variant root owns
 * layout and appearance; the instance owns position and size; its sparse style
 * overrides are merged over the root's resolved style at the same breakpoint.
 *
 * Editor and publish both call this so their cascade cannot drift. Pass an
 * already-resolved root when the caller already has one.
 */
/**
 * Replaces named slot children in a resolved instance tree with the instance's
 * own slot content. `root` is the fresh clone from `resolveComponentInstance`,
 * so mutation is safe; absent keys keep the master's default children.
 */
export function applySlotContents(
  root: FrameNode,
  contents: Record<string, SceneNode[]> | undefined,
): FrameNode {
  if (!contents || Object.keys(contents).length === 0) return root;
  const visit = (node: SceneNode): void => {
    if (node.type !== "frame") return;
    if (node.slotName && Object.hasOwn(contents, node.slotName)) {
      node.children = contents[node.slotName] ?? [];
      return;
    }
    for (const child of node.children) visit(child);
  };
  visit(root);
  return root;
}

export interface SetVariantTargetInfo {
  /** Variants that must be rendered so a trigger can switch to them. */
  variantIds: VariantId[];
  /** Variant shown before any trigger fires. */
  initialVariantId: VariantId;
  /** Crossfade time in milliseconds, from the first effect. */
  duration: number;
}

/**
 * Component instances on a page that some Set variant effect switches, with
 * every variant the page can show. Sources must live in the page tree; actions
 * authored inside a component master are not scanned.
 */
export function collectSetVariantTargets(
  project: Project,
  page: Page,
): Map<NodeId, SetVariantTargetInfo> {
  const targets = new Map<NodeId, SetVariantTargetInfo>();
  walkNode(page.root, (node: SceneNode) => {
    if (!node.interactions) return;
    for (const interaction of node.interactions) {
      if (interaction.effect !== "set-variant") continue;
      if (!interaction.targetNodeId || !interaction.targetVariantId) continue;
      const target = findNode(page.root, interaction.targetNodeId);
      if (!target || target.type !== "componentInstance") continue;
      const component = project.components.find(
        (entry) => entry.id === target.componentId,
      );
      if (!component) continue;
      if (!component.variants.some((variant) => variant.id === interaction.targetVariantId)) {
        continue;
      }
      const initialResolved = resolveComponentInstance(project, target);
      if (!initialResolved) continue;
      const existing = targets.get(target.id);
      const variantIds = new Set<VariantId>(
        existing?.variantIds ?? [initialResolved.variantId],
      );
      variantIds.add(interaction.targetVariantId);
      targets.set(target.id, {
        variantIds: [...variantIds],
        initialVariantId: existing?.initialVariantId ?? initialResolved.variantId,
        duration: existing?.duration ?? Math.max(0, interaction.duration),
      });
    }
  });
  return targets;
}

export function resolveInstanceBox(
  project: Project,
  instance: ComponentInstanceNode,
  breakpointId: BreakpointId,
  resolvedRoot?: FrameNode,
): BoxProps | null {
  const root = resolvedRoot ?? resolveComponentInstance(project, instance)?.root;
  if (!root) return null;

  const rootProps = resolveNodeProps<BoxProps>(root, breakpointId, project.breakpoints);
  const instanceProps = resolveNodeProps<BoxProps>(instance, breakpointId, project.breakpoints);
  const overrides: DeepPartial<StyleProps> | undefined = instance.styleOverrides
    ? resolveResponsive<DeepPartial<StyleProps>>(
        instance.styleOverrides,
        breakpointId,
        project.breakpoints,
      )
    : undefined;

  return {
    ...rootProps,
    position: instanceProps.position,
    size: instanceProps.size,
    style: overrides ? mergeDeep(rootProps.style, overrides) : rootProps.style,
  };
}

/**
 * Resolves the master scene for component edit mode. Unlike an instance, this
 * exposes the variant root itself so the editor renders (and edits) the master.
 */
export function resolveComponentScene(
  project: Project,
  componentId: ComponentId,
  variantId?: VariantId,
): ResolvedComponentScene | null {
  const component = project.components.find((entry) => entry.id === componentId);
  if (!component) return null;

  const variant = pickVariant(component, variantId);
  if (!variant) return null;

  return { component, variant, root: variant.root };
}
