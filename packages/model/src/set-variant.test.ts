import { produce } from "immer";
import { describe, expect, it } from "vitest";
import {
  createComponentDefinition,
  createComponentInstance,
  createFrame,
  createProject,
} from "./defaults";
import { addInteraction, updateInteraction } from "./operations";

function fixture() {
  const project = createProject({ name: "Variants", now: "2026-01-01T00:00:00.000Z" });
  const page = project.pages[0]!;
  const component = createComponentDefinition({
    id: "component_card",
    name: "Card",
    root: createFrame({ id: "node_default_root", name: "Default" }),
  });
  component.variants.push({
    id: "variant_alt",
    name: "Alt",
    root: createFrame({ id: "node_alt_root", name: "Alt" }),
  });
  project.components = [component];
  const instance = createComponentInstance({
    id: "node_instance",
    componentId: "component_card",
  });
  const source = createFrame({ id: "node_source", name: "Open" });
  page.root.children.push(instance, source);
  return { project, page, instance, source, component };
}

describe("Set variant effects", () => {
  it("requires a component-instance target and an existing variant", () => {
    const { project, page, source, instance } = fixture();

    expect(() =>
      produce(project, (draft) => {
        addInteraction(
          draft,
          { pageId: page.id, nodeId: source.id },
          {
            trigger: "tap",
            effect: "set-variant",
            direction: "down",
            duration: 300,
            delay: 0,
            easing: "ease",
            targetNodeId: source.id,
            targetVariantId: "variant_alt",
          },
        );
      }),
    ).toThrow(/not a component instance/);

    expect(() =>
      produce(project, (draft) => {
        addInteraction(
          draft,
          { pageId: page.id, nodeId: source.id },
          {
            trigger: "tap",
            effect: "set-variant",
            direction: "down",
            duration: 300,
            delay: 0,
            easing: "ease",
            targetNodeId: instance.id,
            targetVariantId: "variant_missing",
          },
        );
      }),
    ).toThrow(/was not found on component/);
  });

  it("stores and updates the target and variant", () => {
    const { project, page, source, instance } = fixture();
    const built = produce(project, (draft) => {
      addInteraction(
        draft,
        { pageId: page.id, nodeId: source.id },
        {
          trigger: "tap",
          effect: "set-variant",
          direction: "down",
          duration: 300,
          delay: 0,
          easing: "ease",
          targetNodeId: instance.id,
          targetVariantId: "variant_alt",
        },
      );
    });
    const stored = built.pages[0]!.root.children[1]!.interactions![0]!;
    expect(stored.targetNodeId).toBe(instance.id);
    expect(stored.targetVariantId).toBe("variant_alt");

    const interactionId = stored.id;
    expect(() =>
      produce(built, (draft) => {
        updateInteraction(
          draft,
          { pageId: page.id, nodeId: source.id },
          interactionId,
          { targetVariantId: null },
        );
      }),
    ).toThrow(/needs a variant target/);
  });
});
