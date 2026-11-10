import type { Project, SceneNode } from "@webfm/model";
import { walkNode } from "@webfm/model";

/**
 * The published overlay runtime. Dependency-free: Show overlay effects open the
 * fixed `[data-wfm-overlay]` layer matched to their trigger; Close overlay
 * effects, backdrop clicks and Escape close it. Trigger conditions are honored
 * through the `wfm-<trigger>-met` classes set by the condition runtime.
 */
export const OVERLAY_RUNTIME_JS = `(function () {
  "use strict";
  window.__wfmOverlayReady = true;
  var root = document.documentElement;

  function parse(element, attribute) {
    var raw = element.getAttribute(attribute);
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

  function findOverlay(id) {
    if (!id) return null;
    return document.querySelector('[data-wfm-overlay="' + String(id).replace(/"/g, '\\\\"') + '"]');
  }

  function nearestOverlay(element) {
    var current = element;
    while (current) {
      if (current.hasAttribute && current.hasAttribute("data-wfm-overlay")) return current;
      current = current.parentElement;
    }
    return null;
  }

  function anyOpen() {
    return document.querySelector(".wfm-overlay-open");
  }

  var lastFocused = null;
  var scrollLock = null;

  function lockScroll() {
    if (scrollLock) return;
    scrollLock = {
      x: window.scrollX || window.pageXOffset || 0,
      y: window.scrollY || window.pageYOffset || 0
    };
    root.classList.add("wfm-overlay-locked");
  }

  function unlockScroll() {
    if (!scrollLock) return;
    var saved = scrollLock;
    scrollLock = null;
    root.classList.remove("wfm-overlay-locked");
    try { window.scrollTo(saved.x, saved.y); } catch (error) {}
  }

  function focusables(overlay) {
    return overlay.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
  }

  function openOverlay(overlay) {
    if (!overlay) return;
    lastFocused = document.activeElement;
    overlay.classList.remove("wfm-overlay-closing");
    overlay.classList.add("wfm-overlay-open");
    overlay.setAttribute("aria-hidden", "false");
    lockScroll();
    var first = focusables(overlay)[0] || overlay;
    try { first.focus(); } catch (error) {}
  }

  function finishClose(overlay) {
    overlay.classList.remove("wfm-overlay-open", "wfm-overlay-closing");
    overlay.setAttribute("aria-hidden", "true");
    if (!anyOpen()) unlockScroll();
    if (lastFocused && typeof lastFocused.focus === "function") {
      try { lastFocused.focus(); } catch (error) {}
    }
    lastFocused = null;
  }

  function closeOverlay(overlay) {
    if (!overlay || overlay.classList.contains("wfm-overlay-closing")) return;
    overlay.classList.add("wfm-overlay-closing");
    var ms = 0;
    try {
      var content = overlay.querySelector(".wfm-overlay__content");
      var style = content ? window.getComputedStyle(content) : null;
      if (style && style.animationName && style.animationName !== "none") {
        ms = (parseFloat(style.animationDuration) || 0) * 1000;
      }
    } catch (error) {
      ms = 0;
    }
    if (ms > 0) {
      window.setTimeout(function () { finishClose(overlay); }, ms);
    } else {
      finishClose(overlay);
    }
  }

  var shows = document.querySelectorAll("[data-wfm-show-overlay]");
  for (var i = 0; i < shows.length; i += 1) {
    (function (element) {
      var spec = parse(element, "data-wfm-show-overlay");
      if (!spec || !spec.target) return;
      var overlay = findOverlay(spec.target);
      if (!overlay) return;
      if (spec.trigger === "appear") {
        if (allowed(element, "appear")) openOverlay(overlay);
        return;
      }
      if (spec.trigger === "hover") {
        element.addEventListener("pointerenter", function () {
          if (allowed(element, "hover")) openOverlay(overlay);
        });
        element.addEventListener("pointerleave", function () {
          if (allowed(element, "hover")) closeOverlay(overlay);
        });
        return;
      }
      if (spec.trigger === "press") {
        var release = function () {
          if (allowed(element, "press")) closeOverlay(overlay);
        };
        element.addEventListener("pointerdown", function () {
          if (allowed(element, "press")) openOverlay(overlay);
        });
        element.addEventListener("pointerup", release);
        element.addEventListener("pointerleave", release);
        return;
      }
      element.addEventListener("click", function (event) {
        if (!allowed(element, "tap")) return;
        event.preventDefault();
        openOverlay(overlay);
      });
    })(shows[i]);
  }

  document.addEventListener("click", function (event) {
    var target = event.target;
    if (!target || typeof target.closest !== "function") return;
    var closer = target.closest("[data-wfm-close-overlay]");
    if (closer) {
      var spec = parse(closer, "data-wfm-close-overlay");
      if (spec && allowed(closer, spec.trigger || "tap")) {
        closeOverlay(spec.target ? findOverlay(spec.target) : nearestOverlay(closer));
      }
      return;
    }
    var backdrop = target.closest("[data-wfm-overlay-dismiss]");
    if (backdrop) closeOverlay(nearestOverlay(backdrop));
  }, true);

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    var overlay = anyOpen();
    if (!overlay) return;
    if (overlay.getAttribute("data-wfm-overlay-escape") === "false") return;
    closeOverlay(overlay);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Tab") return;
    var overlay = anyOpen();
    if (!overlay) return;
    var items = focusables(overlay);
    if (!items.length) {
      event.preventDefault();
      return;
    }
    var first = items[0];
    var last = items[items.length - 1];
    var active = document.activeElement;
    if (!overlay.contains(active) || active === overlay) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
})();
`;

function nodeHasOverlayEffect(root: SceneNode): boolean {
  let found = false;
  walkNode(root, (node) => {
    if (found) return;
    if (
      node.interactions?.some(
        (interaction) =>
          interaction.effect === "show-overlay" || interaction.effect === "close-overlay",
      )
    ) {
      found = true;
    }
  });
  return found;
}

/** True when a page has overlay layers or any Show/Close overlay effect. */
export function projectHasOverlays(project: Project): boolean {
  for (const page of project.pages) {
    if (page.root.children.some((child) => child.overlay)) return true;
    if (nodeHasOverlayEffect(page.root)) return true;
  }
  for (const component of project.components) {
    for (const variant of component.variants) {
      if (nodeHasOverlayEffect(variant.root)) return true;
    }
  }
  return false;
}
