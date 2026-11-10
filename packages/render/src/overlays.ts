import type { Interaction, OverlaySettings, Page, SceneNode } from "@webfm/model";

/** Overlay layers on a page, in child order. */
export function pageOverlays(page: Page): SceneNode[] {
  return page.root.children.filter((child) => child.overlay);
}

/** True when a page has at least one overlay layer. */
export function pageHasOverlays(page: Page): boolean {
  return page.root.children.some((child) => child.overlay);
}

/** The first Show overlay effect on a node, if any. */
export function showOverlayInteraction(
  interactions: readonly Interaction[] | undefined,
): Interaction | undefined {
  return interactions?.find((interaction) => interaction.effect === "show-overlay");
}

/** The first Close overlay effect on a node, if any. */
export function closeOverlayInteraction(
  interactions: readonly Interaction[] | undefined,
): Interaction | undefined {
  return interactions?.find((interaction) => interaction.effect === "close-overlay");
}

/**
 * Runtime hooks for Show/Close overlay effects. The trigger ships with the
 * target so the shared runtime knows which event opens or closes the layer.
 */
export function overlayTriggerAttributes(
  interactions: readonly Interaction[] | undefined,
): Record<string, string> {
  const attributes: Record<string, string> = {};
  const show = showOverlayInteraction(interactions);
  if (show?.targetNodeId) {
    attributes["data-wfm-show-overlay"] = JSON.stringify({
      target: show.targetNodeId,
      trigger: show.trigger,
    });
  }
  const close = closeOverlayInteraction(interactions);
  if (close) {
    attributes["data-wfm-close-overlay"] = JSON.stringify({
      target: close.targetNodeId ?? null,
      trigger: close.trigger,
    });
  }
  return attributes;
}

/** Overlay markup attributes for the fixed layer wrapper. */
export function overlayWrapperAttributes(
  nodeId: string,
  settings: OverlaySettings,
): Record<string, string> {
  return {
    "data-wfm-overlay": nodeId,
    "data-wfm-overlay-escape": settings.closeOnEscape ? "true" : "false",
  };
}
