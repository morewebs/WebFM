import type { Project, SceneNode } from "@webfm/model";
import { walkNode } from "@webfm/model";

/**
 * The published Set variant runtime. Dependency-free: each `[data-wfm-set-
 * variant]` source activates the matching `[data-wfm-variant]` wrapper inside
 * its target instance, crossfading through the CSS variant rules. Trigger
 * conditions are honored through the `wfm-<trigger>-met` classes.
 */
export const SET_VARIANT_RUNTIME_JS = `(function () {
  "use strict";
  window.__wfmVariantReady = true;

  function parse(element) {
    var raw = element.getAttribute("data-wfm-set-variant");
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (error) { return null; }
  }

  function allowed(element, trigger) {
    var raw = element.getAttribute("data-wfm-conditions");
    if (!raw) return true;
    var map;
    try { map = JSON.parse(raw); } catch (error) { return true; }
    if (!map || !map[trigger]) return true;
    return element.classList.contains("wfm-" + trigger + "-met");
  }

  function findTarget(id) {
    if (!id) return null;
    return document.querySelector('[data-wfm-variant-target="' + String(id).replace(/"/g, '\\\\"') + '"]');
  }

  function activeVariant(target) {
    var active = target.querySelector('[data-wfm-variant-active="true"]');
    return active ? active.getAttribute("data-wfm-variant") : null;
  }

  function activate(target, variantId, duration) {
    if (!target || !variantId) return;
    target.style.setProperty("--wfm-variant-duration", (duration || 300) + "ms");
    var variants = target.querySelectorAll("[data-wfm-variant]");
    for (var i = 0; i < variants.length; i += 1) {
      var variant = variants[i];
      variant.setAttribute(
        "data-wfm-variant-active",
        variant.getAttribute("data-wfm-variant") === variantId ? "true" : "false"
      );
    }
  }

  var sources = document.querySelectorAll("[data-wfm-set-variant]");
  for (var i = 0; i < sources.length; i += 1) {
    (function (element) {
      var spec = parse(element);
      if (!spec || !spec.target || !spec.variant) return;
      var target = findTarget(spec.target);
      if (!target) return;
      var duration = Number(spec.duration) || 300;

      if (spec.trigger === "appear") {
        if (allowed(element, "appear")) activate(target, spec.variant, duration);
        return;
      }
      if (spec.trigger === "hover") {
        var hoverPrevious = null;
        element.addEventListener("pointerenter", function () {
          if (!allowed(element, "hover")) return;
          hoverPrevious = activeVariant(target);
          activate(target, spec.variant, duration);
        });
        element.addEventListener("pointerleave", function () {
          if (!allowed(element, "hover")) return;
          if (hoverPrevious) activate(target, hoverPrevious, duration);
        });
        return;
      }
      if (spec.trigger === "press") {
        var pressPrevious = null;
        var pressDown = function () {
          if (!allowed(element, "press")) return;
          pressPrevious = activeVariant(target);
          activate(target, spec.variant, duration);
        };
        var pressUp = function () {
          if (!allowed(element, "press")) return;
          if (pressPrevious) activate(target, pressPrevious, duration);
        };
        element.addEventListener("pointerdown", pressDown);
        element.addEventListener("pointerup", pressUp);
        element.addEventListener("pointerleave", pressUp);
        return;
      }
      if (spec.trigger === "scroll") {
        if (typeof IntersectionObserver !== "function") {
          if (allowed(element, "scroll")) activate(target, spec.variant, duration);
          return;
        }
        var scrollPrevious = null;
        var observer = new IntersectionObserver(
          function (entries) {
            for (var j = 0; j < entries.length; j += 1) {
              if (entries[j].isIntersecting) {
                if (!allowed(element, "scroll")) continue;
                if (scrollPrevious === null) scrollPrevious = activeVariant(target);
                activate(target, spec.variant, duration);
              } else if (scrollPrevious) {
                activate(target, scrollPrevious, duration);
              }
            }
          },
          { threshold: 0.01 }
        );
        observer.observe(element);
        return;
      }
      element.addEventListener("click", function (event) {
        if (!allowed(element, "tap")) return;
        event.preventDefault();
        activate(target, spec.variant, duration);
      });
    })(sources[i]);
  }
})();
`;

function nodeHasSetVariant(root: SceneNode): boolean {
  let found = false;
  walkNode(root, (node) => {
    if (found) return;
    if (node.interactions?.some((interaction) => interaction.effect === "set-variant")) {
      found = true;
    }
  });
  return found;
}

/** True when any page or component variant carries a Set variant effect. */
export function projectHasSetVariantActions(project: Project): boolean {
  for (const page of project.pages) {
    if (nodeHasSetVariant(page.root)) return true;
  }
  for (const component of project.components) {
    for (const variant of component.variants) {
      if (nodeHasSetVariant(variant.root)) return true;
    }
  }
  return false;
}
