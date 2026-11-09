import { describe, expect, it } from "vitest";
import { componentSignature, createComponentDefinition, createFrame } from "./index";

describe("componentSignature", () => {
  it("is stable for identical components", () => {
    const component = createComponentDefinition({
      name: "Card",
      root: createFrame({}),
    });
    expect(componentSignature(component)).toBe(componentSignature(structuredClone(component)));
  });

  it("changes when the master changes", () => {
    const component = createComponentDefinition({
      name: "Card",
      root: createFrame({}),
    });
    const before = componentSignature(component);
    component.name = "Updated card";
    expect(componentSignature(component)).not.toBe(before);
  });
});
