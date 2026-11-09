import type { Project, SceneNode } from "@webfm/model";
import { walkNode } from "@webfm/model";

/**
 * The published Press/Drag runtime. Dependency-free: it adds `.wfm-pressed`
 * while a pointer is down on a `[data-wfm-press]` element and `.wfm-dragging`
 * once a `[data-wfm-drag]` element has moved more than 4px. The state classes
 * are removed on pointer up, cancel or leave.
 */
export const POINTER_RUNTIME_JS = `(function () {
  "use strict";
  var elements = document.querySelectorAll("[data-wfm-press], [data-wfm-drag]");
  if (!elements.length) return;

  function down(element, event) {
    element.__wfmDown = true;
    element.__wfmStartX = event.clientX;
    element.__wfmStartY = event.clientY;
    element.__wfmDragging = false;
    if (element.hasAttribute("data-wfm-press")) element.classList.add("wfm-pressed");
    if (element.setPointerCapture) {
      try {
        element.setPointerCapture(event.pointerId);
      } catch (error) {}
    }
  }

  function move(element, event) {
    if (!element.__wfmDown || !element.hasAttribute("data-wfm-drag")) return;
    var dx = event.clientX - element.__wfmStartX;
    var dy = event.clientY - element.__wfmStartY;
    if (!element.__wfmDragging && dx * dx + dy * dy >= 16) {
      element.__wfmDragging = true;
      element.classList.add("wfm-dragging");
    }
  }

  function up(element) {
    element.__wfmDown = false;
    element.__wfmDragging = false;
    element.classList.remove("wfm-pressed", "wfm-dragging");
  }

  function bind(element) {
    element.addEventListener("pointerdown", function (event) {
      down(element, event);
    });
    element.addEventListener("pointermove", function (event) {
      move(element, event);
    });
    element.addEventListener("pointerup", function () {
      up(element);
    });
    element.addEventListener("pointercancel", function () {
      up(element);
    });
    element.addEventListener("pointerleave", function () {
      up(element);
    });
  }

  for (var i = 0; i < elements.length; i += 1) bind(elements[i]);
})();
`;

function nodeHasPointerInteraction(root: SceneNode): boolean {
  let found = false;
  walkNode(root, (node) => {
    if (found) return;
    if (
      node.interactions?.some(
        (interaction) => interaction.trigger === "press" || interaction.trigger === "drag",
      )
    ) {
      found = true;
    }
  });
  return found;
}

/** True when any page or component variant carries a Press or Drag effect. */
export function projectHasPointerInteractions(project: Project): boolean {
  for (const page of project.pages) {
    if (nodeHasPointerInteraction(page.root)) return true;
  }
  for (const component of project.components) {
    for (const variant of component.variants) {
      if (nodeHasPointerInteraction(variant.root)) return true;
    }
  }
  return false;
}
