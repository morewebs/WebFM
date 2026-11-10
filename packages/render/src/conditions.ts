import type {
  Interaction,
  InteractionCondition,
  InteractionTrigger,
} from "@webfm/model";

/** Every trigger, in the order the editor lists them. */
export const INTERACTION_TRIGGERS: readonly InteractionTrigger[] = [
  "appear",
  "scroll",
  "hover",
  "tap",
  "press",
  "drag",
  "loop",
];

/**
 * Conditions belong to a trigger, not to one effect. The first effect of a
 * trigger carries the group's rules, matching how it already supplies timing.
 */
export function conditionsFor(
  interactions: readonly Interaction[] | undefined,
  trigger: InteractionTrigger,
): InteractionCondition[] {
  const first = interactions?.find((interaction) => interaction.trigger === trigger);
  return first?.conditions ?? [];
}

/** True when any trigger on the node is gated by conditions. */
export function hasConditionedTriggers(
  interactions: readonly Interaction[] | undefined,
): boolean {
  return (
    interactions?.some(
      (interaction) => (interaction.conditions?.length ?? 0) > 0,
    ) ?? false
  );
}

/** Conditions grouped by trigger, for the published runtime attribute. */
export function conditionsByTrigger(
  interactions: readonly Interaction[] | undefined,
): Partial<Record<InteractionTrigger, InteractionCondition[]>> {
  const map: Partial<Record<InteractionTrigger, InteractionCondition[]>> = {};
  for (const trigger of INTERACTION_TRIGGERS) {
    const conditions = conditionsFor(interactions, trigger);
    if (conditions.length > 0) map[trigger] = conditions;
  }
  return map;
}

export interface InteractionConditionContext {
  /** URL query string without the leading "?", e.g. "promo=1". */
  search: string;
  /** Raw `document.cookie` text. */
  cookie: string;
  /** Normalized paths already visited in this browser session. */
  visitedPaths: readonly string[];
  /** Whether a form was submitted earlier in this session. */
  formSubmitted: boolean;
  /** Whether a link was clicked earlier in this session. */
  linkClicked: boolean;
}

/** Normalizes a route path for comparison: leading slash, no trailing slash. */
export function normalizeConditionPath(path: string): string {
  const trimmed = path.trim();
  if (trimmed.length === 0) return "/";
  const withSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, "") : withSlash;
}

function cookieValue(cookie: string, name: string): string | null {
  for (const part of cookie.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim();
    if (key !== name) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return part.slice(separator + 1).trim();
    }
  }
  return null;
}

/** All rules must pass; an empty list always passes. */
export function evaluateInteractionConditions(
  conditions: readonly InteractionCondition[],
  context: InteractionConditionContext,
): boolean {
  for (const condition of conditions) {
    switch (condition.type) {
      case "cookie": {
        const name = condition.name?.trim();
        if (!name) return false;
        const value = cookieValue(context.cookie, name);
        if (value === null) return false;
        if ((condition.value ?? "").length > 0 && value !== condition.value) return false;
        break;
      }
      case "url-param": {
        const name = condition.name?.trim();
        if (!name) return false;
        const params = new URLSearchParams(context.search);
        if (!params.has(name)) return false;
        if ((condition.value ?? "").length > 0 && params.get(name) !== condition.value) {
          return false;
        }
        break;
      }
      case "visited-page": {
        const path = normalizeConditionPath(condition.path ?? "");
        if (!context.visitedPaths.includes(path)) return false;
        break;
      }
      case "form-submitted":
        if (!context.formSubmitted) return false;
        break;
      case "link-clicked":
        if (!context.linkClicked) return false;
        break;
    }
  }
  return true;
}
