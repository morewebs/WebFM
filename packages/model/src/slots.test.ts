import { produce } from "immer";
import { describe, expect, it } from "vitest";
import {
  createComponentDefinition,
  createComponentInstance,
  createFrame,
  createProject,
  createText,
} from "./defaults";
import {
  cloneNodesForPaste,
  duplicateNode,
  moveNodesToInstanceSlot,
  removeNode,
  renameComponentSlot,
  replaceComponentInstance,
  setInstanceSlotContent,
  setNodeSlot,
} from "./operations";

function fixture() {
  const project = createProject({ name: "Slots", now: "2026-01-01T00:00:00.000Z" });
  const page = project.pages[0]!;
  const defaultSlot = createFrame({
    id: "node_slot_default",
    name: "Slot",
    children: [createText({ id: "node_default_label", content: "Default" })],
  });
  const otherSlot = createFrame({ id: "node_slot_other", name: "Other" });
  const altSlot = createFrame({ id: "node_slot_alt", name: "Slot" });
  const component = createComponentDefinition({
    id: "component_card",
    name: "Card",
    root: createFrame({
      id: "node_default_root",
      name: "Default",
      children: [defaultSlot, otherSlot],
    }),
  });
  component.variants[0]!.id = "variant_default";
  component.defaultVariantId = "variant_default";
  component.variants.push({
    id: "variant_alt",
    name: "Alt",
    root: createFrame({
      id: "node_alt_root",
      name: "Alt",
      children: [altSlot],
    }),
  });
  project.components = [component];
  const instance = createComponentInstance({
    id: "node_instance",
    componentId: "component_card",
  });
  page.root.children.push(instance);
  return { project, page, component, instance, defaultSlot, otherSlot, altSlot };
}

function defaultTarget(nodeId: string) {
  return { componentId: "component_card", variantId: "variant_default", nodeId };
}

describe("slots", () => {
  it("marks frames inside a component and rejects duplicates and page frames", () => {
    const { project, page, defaultSlot, otherSlot } = fixture();
    const marked = produce(project, (draft) => {
      setNodeSlot(draft, defaultTarget(defaultSlot.id), "Content");
    });
    const markedSlot = marked.components[0]!.variants[0]!.root.children[0]!;
    expect(markedSlot.type === "frame" ? markedSlot.slotName : null).toBe("Content");

    expect(() =>
      produce(marked, (draft) => {
        setNodeSlot(
          draft,
          { componentId: "component_card", variantId: "variant_default", nodeId: otherSlot.id },
          "Content",
        );
      }),
    ).toThrow(/already exists in this variant/);

    expect(() =>
      produce(project, (draft) => {
        setNodeSlot(draft, { pageId: page.id, nodeId: page.root.id }, "Content");
      }),
    ).toThrow(/Slots live inside components/);
  });

  it("stores per-instance content and restores defaults when cleared", () => {
    const { project, page, instance } = fixture();
    const stored = produce(project, (draft) => {
      setNodeSlot(draft, defaultTarget("node_slot_default"), "Content");
      setInstanceSlotContent(
        draft,
        { pageId: page.id, nodeId: instance.id },
        "Content",
        [createText({ id: "node_own_label", content: "Own" })],
      );
    });
    const storedInstance = stored.pages[0]!.root.children.find(
      (node) => node.id === instance.id,
    );
    if (!storedInstance || storedInstance.type !== "componentInstance") {
      throw new Error("instance missing");
    }
    expect(storedInstance.slotContents?.Content?.map((node) => node.id)).toEqual([
      "node_own_label",
    ]);

    const cleared = produce(stored, (draft) => {
      setInstanceSlotContent(
        draft,
        { pageId: page.id, nodeId: instance.id },
        "Content",
        null,
      );
    });
    const clearedInstance = cleared.pages[0]!.root.children.find(
      (node) => node.id === instance.id,
    );
    if (!clearedInstance || clearedInstance.type !== "componentInstance") return;
    expect(clearedInstance.slotContents).toBeUndefined();
  });

  it("drops content only when the last variant stops declaring the slot", () => {
    const { project, page, instance } = fixture();
    const withContent = produce(project, (draft) => {
      setNodeSlot(draft, defaultTarget("node_slot_default"), "Content");
      setNodeSlot(
        draft,
        { componentId: "component_card", variantId: "variant_alt", nodeId: "node_slot_alt" },
        "Content",
      );
      setInstanceSlotContent(
        draft,
        { pageId: page.id, nodeId: instance.id },
        "Content",
        [createText({ id: "node_own_label", content: "Own" })],
      );
    });

    const oneLeft = produce(withContent, (draft) => {
      setNodeSlot(draft, defaultTarget("node_slot_default"), null);
    });
    const stillThere = oneLeft.pages[0]!.root.children.find((node) => node.id === instance.id);
    if (!stillThere || stillThere.type !== "componentInstance") return;
    expect(stillThere.slotContents?.Content).toHaveLength(1);

    const noneLeft = produce(oneLeft, (draft) => {
      setNodeSlot(
        draft,
        { componentId: "component_card", variantId: "variant_alt", nodeId: "node_slot_alt" },
        null,
      );
    });
    const gone = noneLeft.pages[0]!.root.children.find((node) => node.id === instance.id);
    if (!gone || gone.type !== "componentInstance") return;
    expect(gone.slotContents?.Content).toBeUndefined();
  });

  it("renames the slot across variants and migrates instance content", () => {
    const { project, page, instance } = fixture();
    const renamed = produce(project, (draft) => {
      setNodeSlot(draft, defaultTarget("node_slot_default"), "Content");
      setNodeSlot(
        draft,
        { componentId: "component_card", variantId: "variant_alt", nodeId: "node_slot_alt" },
        "Content",
      );
      setInstanceSlotContent(
        draft,
        { pageId: page.id, nodeId: instance.id },
        "Content",
        [createText({ id: "node_own_label", content: "Own" })],
      );
      renameComponentSlot(draft, {
        componentId: "component_card",
        nodeId: "node_slot_default",
        name: "Body",
      });
    });

    const component = renamed.components[0]!;
    const renamedDefault = component.variants[0]!.root.children[0]!;
    const renamedAlt = component.variants[1]!.root.children[0]!;
    expect(renamedDefault.type === "frame" ? renamedDefault.slotName : null).toBe("Body");
    expect(renamedAlt.type === "frame" ? renamedAlt.slotName : null).toBe("Body");
    const nextInstance = renamed.pages[0]!.root.children.find(
      (node) => node.id === instance.id,
    );
    if (!nextInstance || nextInstance.type !== "componentInstance") return;
    expect(nextInstance.slotContents?.Content).toBeUndefined();
    expect(nextInstance.slotContents?.Body?.[0]?.id).toBe("node_own_label");
  });

  it("removes and duplicates slot content", () => {
    const { project, page, instance } = fixture();
    const withContent = produce(project, (draft) => {
      setNodeSlot(draft, defaultTarget("node_slot_default"), "Content");
      setInstanceSlotContent(
        draft,
        { pageId: page.id, nodeId: instance.id },
        "Content",
        [
          createFrame({
            id: "node_content_frame",
            name: "Content",
            children: [createText({ id: "node_content_text", content: "Hello" })],
          }),
        ],
      );
    });

    const duplicated = produce(withContent, (draft) => {
      duplicateNode(draft, { pageId: page.id, nodeId: "node_content_text" });
    });
    const dupInstance = duplicated.pages[0]!.root.children.find(
      (node) => node.id === instance.id,
    );
    if (!dupInstance || dupInstance.type !== "componentInstance") return;
    const frame = dupInstance.slotContents?.Content?.[0];
    if (!frame || frame.type !== "frame") return;
    expect(frame.children).toHaveLength(2);
    expect(frame.children[1]!.id).not.toBe("node_content_text");

    const removed = produce(withContent, (draft) => {
      removeNode(draft, { pageId: page.id, nodeId: "node_content_frame" });
    });
    const none = removed.pages[0]!.root.children.find((node) => node.id === instance.id);
    if (!none || none.type !== "componentInstance") return;
    expect(none.slotContents?.Content).toEqual([]);
  });

  it("clears slot content when the instance switches to another component", () => {
    const { project, page, instance } = fixture();
    const other = createComponentDefinition({
      id: "component_other",
      name: "Other",
      root: createFrame({ id: "node_other_root", name: "Other" }),
    });
    const prepared = produce(project, (draft) => {
      draft.components.push(other);
      setNodeSlot(draft, defaultTarget("node_slot_default"), "Content");
      setInstanceSlotContent(
        draft,
        { pageId: page.id, nodeId: instance.id },
        "Content",
        [createText({ id: "node_own_label", content: "Own" })],
      );
    });
    const replaced = produce(prepared, (draft) => {
      replaceComponentInstance(
        draft,
        { pageId: page.id, nodeId: instance.id },
        "component_other",
      );
    });
    const next = replaced.pages[0]!.root.children.find((node) => node.id === instance.id);
    if (!next || next.type !== "componentInstance") return;
    expect(next.componentId).toBe("component_other");
    expect(next.slotContents).toBeUndefined();
  });

  it("moves existing layers into a slot and refuses instance ancestors", () => {
    const { project, page, instance } = fixture();
    const donor = createFrame({
      id: "node_donor",
      name: "Donor",
      children: [createText({ id: "node_donor_text", content: "Moved" })],
    });
    page.root.children.push(donor);
    const prepared = produce(project, (draft) => {
      setNodeSlot(draft, defaultTarget("node_slot_default"), "Content");
      moveNodesToInstanceSlot(
        draft,
        { pageId: page.id, nodeId: instance.id },
        "Content",
        ["node_donor"],
      );
    });
    const nextInstance = prepared.pages[0]!.root.children.find(
      (node) => node.id === instance.id,
    );
    if (!nextInstance || nextInstance.type !== "componentInstance") return;
    expect(nextInstance.slotContents?.Content?.map((node) => node.id)).toEqual([
      "node_donor",
    ]);
    expect(prepared.pages[0]!.root.children.some((node) => node.id === "node_donor")).toBe(
      false,
    );

    expect(() =>
      produce(prepared, (draft) => {
        moveNodesToInstanceSlot(
          draft,
          { pageId: page.id, nodeId: instance.id },
          "Content",
          [instance.id],
        );
      }),
    ).toThrow(/its own slot/);

    expect(() =>
      produce(prepared, (draft) => {
        moveNodesToInstanceSlot(
          draft,
          { pageId: page.id, nodeId: instance.id },
          "Content",
          [prepared.pages[0]!.root.id],
        );
      }),
    ).toThrow(/page root/);
  });

  it("clones slot content with fresh ids and remapped targets", () => {
    const { project, page, instance } = fixture();
    const withContent = produce(project, (draft) => {
      setNodeSlot(draft, defaultTarget("node_slot_default"), "Content");
      const text = createText({ id: "node_a", content: "A" });
      text.interactions = [
        {
          id: "i_one",
          trigger: "tap",
          effect: "show-overlay",
          direction: "down",
          duration: 200,
          delay: 0,
          easing: "ease",
          targetNodeId: "node_b",
        },
      ];
      setInstanceSlotContent(
        draft,
        { pageId: page.id, nodeId: instance.id },
        "Content",
        [text, createFrame({ id: "node_b", name: "B" })],
      );
    });
    const original = withContent.pages[0]!.root.children.find(
      (node) => node.id === instance.id,
    );
    if (!original || original.type !== "componentInstance") return;

    const [clone] = cloneNodesForPaste([original]);
    if (!clone || clone.type !== "componentInstance") return;
    const clonedContent = clone.slotContents?.Content ?? [];
    expect(clonedContent).toHaveLength(2);
    const clonedText = clonedContent[0]!;
    const clonedB = clonedContent[1]!;
    expect(clonedText.id).not.toBe("node_a");
    expect(clonedB.id).not.toBe("node_b");
    expect(clonedText.interactions?.[0]?.id).not.toBe("i_one");
    expect(clonedText.interactions?.[0]?.targetNodeId).toBe(clonedB.id);
  });
});
