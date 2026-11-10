import { produce } from "immer";
import { describe, expect, it } from "vitest";
import { createFrame, createProject } from "./defaults";
import { addInteraction, duplicatePage, updateInteraction } from "./operations";
import type { InteractionCondition } from "./types";

function condition(overrides: Partial<InteractionCondition> = {}): InteractionCondition {
  return { id: "cond_promo", type: "url-param", name: "promo", value: "1", ...overrides };
}

function fixture() {
  const project = createProject({ name: "Conditions", now: "2026-01-01T00:00:00.000Z" });
  const page = project.pages[0]!;
  const card = createFrame({ id: "node_card", name: "Card" });
  page.root.children.push(card);
  return { project, page, card };
}

describe("interaction conditions", () => {
  it("stores conditions on an added interaction", () => {
    const { project, page, card } = fixture();
    const next = produce(project, (draft) => {
      addInteraction(
        draft,
        { pageId: page.id, nodeId: card.id },
        {
          trigger: "tap",
          effect: "scale",
          direction: "down",
          duration: 300,
          delay: 0,
          easing: "ease",
          conditions: [condition()],
        },
      );
    });

    const stored = next.pages[0]!.root.children[0]!.interactions?.[0];
    expect(stored?.conditions).toEqual([condition()]);
  });

  it("replaces and clears conditions through updateInteraction", () => {
    const { project, page, card } = fixture();
    const added = produce(project, (draft) => {
      addInteraction(
        draft,
        { pageId: page.id, nodeId: card.id },
        {
          trigger: "hover",
          effect: "scale",
          direction: "down",
          duration: 300,
          delay: 0,
          easing: "ease",
          conditions: [condition()],
        },
      );
    });
    const interactionId = added.pages[0]!.root.children[0]!.interactions![0]!.id;

    const replaced = produce(added, (draft) => {
      updateInteraction(draft, { pageId: page.id, nodeId: card.id }, interactionId, {
        conditions: [condition({ id: "cond_form", type: "form-submitted" })],
      });
    });
    expect(replaced.pages[0]!.root.children[0]!.interactions![0]!.conditions).toEqual([
      condition({ id: "cond_form", type: "form-submitted" }),
    ]);

    const cleared = produce(replaced, (draft) => {
      updateInteraction(draft, { pageId: page.id, nodeId: card.id }, interactionId, {
        conditions: [],
      });
    });
    expect(cleared.pages[0]!.root.children[0]!.interactions![0]!.conditions).toBeUndefined();
  });

  it("rejects duplicate condition ids and unknown condition types", () => {
    const { project, page, card } = fixture();
    expect(() =>
      produce(project, (draft) => {
        addInteraction(
          draft,
          { pageId: page.id, nodeId: card.id },
          {
            trigger: "tap",
            effect: "scale",
            direction: "down",
            duration: 300,
            delay: 0,
            easing: "ease",
            conditions: [condition(), condition()],
          },
        );
      }),
    ).toThrow(/used twice/);

    expect(() =>
      produce(project, (draft) => {
        addInteraction(
          draft,
          { pageId: page.id, nodeId: card.id },
          {
            trigger: "tap",
            effect: "scale",
            direction: "down",
            duration: 300,
            delay: 0,
            easing: "ease",
            conditions: [condition({ type: "unknown" as InteractionCondition["type"] })],
          },
        );
      }),
    ).toThrow(/condition type/);
  });

  it("gives duplicated page conditions fresh ids", () => {
    const { project, page, card } = fixture();
    const withCondition = produce(project, (draft) => {
      addInteraction(
        draft,
        { pageId: page.id, nodeId: card.id },
        {
          trigger: "appear",
          effect: "fade",
          direction: "up",
          duration: 300,
          delay: 0,
          easing: "ease",
          conditions: [condition()],
        },
      );
    });

    let copyId = "";
    const withCopy = produce(withCondition, (draft) => {
      copyId = duplicatePage(draft, page.id);
    });
    const copy = withCopy.pages.find((candidate) => candidate.id === copyId)!;
    const original = withCondition.pages[0]!.root.children[0]!.interactions![0]!;
    const duplicated = copy.root.children[0]!.interactions![0]!;
    expect(duplicated.id).not.toBe(original.id);
    expect(duplicated.conditions?.[0]?.id).not.toBe(original.conditions?.[0]?.id);
  });
});
