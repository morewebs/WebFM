import type { Interaction, InteractionTrigger } from "@webfm/model";

/** Every interaction for a trigger, in authored order. */
export function interactionsFor(
  interactions: readonly Interaction[] | undefined,
  trigger: InteractionTrigger,
): Interaction[] {
  return interactions?.filter((interaction) => interaction.trigger === trigger) ?? [];
}

/**
 * First interaction for a trigger. Its id names the composite animation and
 * supplies timing; every interaction of that trigger contributes visuals.
 */
export function firstInteraction(
  interactions: readonly Interaction[] | undefined,
  trigger: InteractionTrigger,
): Interaction | undefined {
  return interactions?.find((interaction) => interaction.trigger === trigger);
}
