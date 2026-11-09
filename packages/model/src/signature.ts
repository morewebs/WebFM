import type { ComponentDefinition } from "./types";

/**
 * Stable short hash of a component's master, variants, properties and bindings.
 * Instances store the signature they were last synced to.
 */
export function componentSignature(component: ComponentDefinition): string {
  const json = JSON.stringify(component);
  let hash = 2166136261;
  for (let index = 0; index < json.length; index += 1) {
    hash ^= json.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}
