import type { Interaction } from "@webfm/model";

/** The first Set variant effect on a node, if any. */
export function setVariantInteraction(
  interactions: readonly Interaction[] | undefined,
): Interaction | undefined {
  return interactions?.find((interaction) => interaction.effect === "set-variant");
}

/** Runtime hook for a Set variant effect on the source element. */
export function setVariantAttributes(
  interactions: readonly Interaction[] | undefined,
): Record<string, string> {
  const effect = setVariantInteraction(interactions);
  if (!effect?.targetNodeId || !effect.targetVariantId) return {};
  return {
    "data-wfm-set-variant": JSON.stringify({
      target: effect.targetNodeId,
      variant: effect.targetVariantId,
      trigger: effect.trigger,
      duration: effect.duration,
    }),
  };
}
