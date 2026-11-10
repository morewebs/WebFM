import { produce } from "immer";
import { describe, expect, it } from "vitest";
import { createFrame, createProject } from "./defaults";
import {
  addInteraction,
  duplicatePage,
  setNodeOverlay,
  updateInteraction,
} from "./operations";
import type { OverlaySettings } from "./types";

const SETTINGS: OverlaySettings = {
  position: "center",
  backdrop: true,
  closeOnEscape: true,
  effect: "fade",
  duration: 300,
  easing: "ease",
};

function fixture() {
  const project = createProject({ name: "Overlays", now: "2026-01-01T00:00:00.000Z" });
  const page = project.pages[0]!;
  const overlay = createFrame({ id: "node_overlay", name: "Modal" });
  const source = createFrame({ id: "node_source", name: "Open" });
  page.root.children.push(overlay, source);
  return { project, page, overlay, source };
}

describe("page overlays", () => {
  it("marks a page-root child and clears the flag", () => {
    const { project, page, overlay } = fixture();
    const marked = produce(project, (draft) => {
      setNodeOverlay(draft, { pageId: page.id, nodeId: overlay.id }, SETTINGS);
    });
    expect(marked.pages[0]!.root.children[0]!.overlay).toEqual(SETTINGS);

    const cleared = produce(marked, (draft) => {
      setNodeOverlay(draft, { pageId: page.id, nodeId: overlay.id }, null);
    });
    expect(cleared.pages[0]!.root.children[0]!.overlay).toBeUndefined();
  });

  it("rejects siblings that are not direct children of the page root", () => {
    const { project, page } = fixture();
    const nested = createFrame({ id: "node_nested", name: "Nested" });
    const parent = page.root.children[0]!;
    if (parent.type !== "frame") throw new Error("Fixture root child is not a frame");
    parent.children.push(nested);
    expect(() =>
      produce(project, (draft) => {
        setNodeOverlay(draft, { pageId: page.id, nodeId: nested.id }, SETTINGS);
      }),
    ).toThrow(/direct child/);
  });

  it("validates Show overlay targets and allows Close overlay without one", () => {
    const { project, page, overlay, source } = fixture();
    const marked = produce(project, (draft) => {
      setNodeOverlay(draft, { pageId: page.id, nodeId: overlay.id }, SETTINGS);
    });

    expect(() =>
      produce(marked, (draft) => {
        addInteraction(
          draft,
          { pageId: page.id, nodeId: source.id },
          {
            trigger: "tap",
            effect: "show-overlay",
            direction: "down",
            duration: 300,
            delay: 0,
            easing: "ease",
          },
        );
      }),
    ).toThrow(/needs an overlay target/);

    expect(() =>
      produce(marked, (draft) => {
        addInteraction(
          draft,
          { pageId: page.id, nodeId: source.id },
          {
            trigger: "tap",
            effect: "show-overlay",
            direction: "down",
            duration: 300,
            delay: 0,
            easing: "ease",
            targetNodeId: source.id,
          },
        );
      }),
    ).toThrow(/is not an overlay/);

    const opened = produce(marked, (draft) => {
      addInteraction(
        draft,
        { pageId: page.id, nodeId: source.id },
        {
          trigger: "tap",
          effect: "show-overlay",
          direction: "down",
          duration: 300,
          delay: 0,
          easing: "ease",
          targetNodeId: overlay.id,
        },
      );
      addInteraction(
        draft,
        { pageId: page.id, nodeId: source.id },
        {
          trigger: "tap",
          effect: "close-overlay",
          direction: "down",
          duration: 300,
          delay: 0,
          easing: "ease",
        },
      );
    });
    expect(opened.pages[0]!.root.children[1]!.interactions).toHaveLength(2);
  });

  it("remaps overlay targets when a page is duplicated", () => {
    const { project, page, overlay, source } = fixture();
    const built = produce(project, (draft) => {
      setNodeOverlay(draft, { pageId: page.id, nodeId: overlay.id }, SETTINGS);
      addInteraction(
        draft,
        { pageId: page.id, nodeId: source.id },
        {
          trigger: "tap",
          effect: "show-overlay",
          direction: "down",
          duration: 300,
          delay: 0,
          easing: "ease",
          targetNodeId: overlay.id,
        },
      );
    });

    let copyId = "";
    const copied = produce(built, (draft) => {
      copyId = duplicatePage(draft, page.id);
    });
    const copy = copied.pages.find((candidate) => candidate.id === copyId)!;
    const copiedOverlayId = copy.root.children[0]!.id;
    const copiedTarget = copy.root.children[1]!.interactions![0]!.targetNodeId;
    expect(copiedOverlayId).not.toBe(overlay.id);
    expect(copiedTarget).toBe(copiedOverlayId);
  });

  it("keeps target updates and rejects a stale target", () => {
    const { project, page, overlay, source } = fixture();
    const built = produce(project, (draft) => {
      setNodeOverlay(draft, { pageId: page.id, nodeId: overlay.id }, SETTINGS);
      addInteraction(
        draft,
        { pageId: page.id, nodeId: source.id },
        {
          trigger: "tap",
          effect: "show-overlay",
          direction: "down",
          duration: 300,
          delay: 0,
          easing: "ease",
          targetNodeId: overlay.id,
        },
      );
    });
    const interactionId = built.pages[0]!.root.children[1]!.interactions![0]!.id;

    expect(() =>
      produce(built, (draft) => {
        updateInteraction(
          draft,
          { pageId: page.id, nodeId: source.id },
          interactionId,
          { targetNodeId: source.id },
        );
      }),
    ).toThrow(/is not an overlay/);
  });
});
