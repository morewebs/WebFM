import type { Project, SceneNode } from "@webfm/model";
import { walkNode } from "@webfm/model";

/**
 * The published condition runtime. Dependency-free and file:// safe: it adds
 * `.wfm-js`, evaluates each conditioned layer's trigger rules, and toggles
 * `wfm-<trigger>-met` classes. Rules read URL parameters, cookies, visited
 * paths (localStorage) and session flags set by form submits and link clicks.
 */
export const CONDITIONS_RUNTIME_JS = `(function () {
  "use strict";
  window.__wfmConditionsReady = true;
  document.documentElement.classList.add("wfm-js");

  var VISITED_KEY = "wfm:visited";
  var FORM_KEY = "wfm:form-submitted";
  var LINK_KEY = "wfm:link-clicked";

  function storageGet(storage, key) {
    try { return storage.getItem(key); } catch (error) { return null; }
  }
  function storageSet(storage, key, value) {
    try { storage.setItem(key, value); } catch (error) {}
  }
  function normalize(path) {
    if (!path) return "/";
    var trimmed = String(path).trim();
    if (trimmed.charAt(0) !== "/") trimmed = "/" + trimmed;
    if (trimmed.length > 1) trimmed = trimmed.replace(/\\/+$/, "");
    return trimmed;
  }

  var visited = [];
  try {
    var rawVisited = storageGet(window.localStorage, VISITED_KEY);
    var parsedVisited = rawVisited ? JSON.parse(rawVisited) : [];
    if (Array.isArray(parsedVisited)) visited = parsedVisited;
  } catch (error) {}
  var here = normalize(window.location.pathname);
  if (visited.indexOf(here) < 0) {
    visited.push(here);
    storageSet(window.localStorage, VISITED_KEY, JSON.stringify(visited));
  }

  var formSubmitted = storageGet(window.sessionStorage, FORM_KEY) === "1";
  var linkClicked = storageGet(window.sessionStorage, LINK_KEY) === "1";

  function cookieValue(name) {
    var parts = document.cookie ? document.cookie.split(";") : [];
    for (var i = 0; i < parts.length; i += 1) {
      var part = parts[i];
      var separator = part.indexOf("=");
      if (separator < 0) continue;
      if (part.slice(0, separator).trim() !== name) continue;
      var value = part.slice(separator + 1).trim();
      try { return decodeURIComponent(value); } catch (error) { return value; }
    }
    return null;
  }

  function evaluate(condition) {
    if (!condition || typeof condition !== "object") return false;
    if (condition.type === "cookie") {
      var cookieName = String(condition.name || "").trim();
      if (!cookieName) return false;
      var cookie = cookieValue(cookieName);
      if (cookie === null) return false;
      return !condition.value || cookie === condition.value;
    }
    if (condition.type === "url-param") {
      var param = String(condition.name || "").trim();
      if (!param) return false;
      var params;
      try { params = new URLSearchParams(window.location.search); } catch (error) { return false; }
      if (!params.has(param)) return false;
      return !condition.value || params.get(param) === condition.value;
    }
    if (condition.type === "visited-page") {
      return visited.indexOf(normalize(condition.path)) >= 0;
    }
    if (condition.type === "form-submitted") return formSubmitted;
    if (condition.type === "link-clicked") return linkClicked;
    return false;
  }

  function allPass(conditions) {
    if (!Array.isArray(conditions) || conditions.length === 0) return true;
    for (var i = 0; i < conditions.length; i += 1) {
      if (!evaluate(conditions[i])) return false;
    }
    return true;
  }

  function apply() {
    var elements = document.querySelectorAll("[data-wfm-conditions]");
    for (var i = 0; i < elements.length; i += 1) {
      var element = elements[i];
      var map;
      try { map = JSON.parse(element.getAttribute("data-wfm-conditions") || "{}"); } catch (error) { continue; }
      for (var trigger in map) {
        if (!Object.prototype.hasOwnProperty.call(map, trigger)) continue;
        element.classList.toggle("wfm-" + trigger + "-met", allPass(map[trigger]));
      }
    }
  }

  function markForm() {
    formSubmitted = true;
    storageSet(window.sessionStorage, FORM_KEY, "1");
    apply();
  }
  function markLink() {
    linkClicked = true;
    storageSet(window.sessionStorage, LINK_KEY, "1");
    apply();
  }

  document.addEventListener("submit", markForm, true);
  document.addEventListener("click", function (event) {
    var target = event.target;
    if (!target || typeof target.closest !== "function") return;
    if (target.closest("a[href]")) markLink();
  }, true);

  apply();
})();
`;

function nodeHasConditions(root: SceneNode): boolean {
  let found = false;
  walkNode(root, (node) => {
    if (found) return;
    if (node.interactions?.some((interaction) => (interaction.conditions?.length ?? 0) > 0)) {
      found = true;
    }
  });
  return found;
}

/** True when any page or component variant carries trigger conditions. */
export function projectHasInteractionConditions(project: Project): boolean {
  for (const page of project.pages) {
    if (nodeHasConditions(page.root)) return true;
  }
  for (const component of project.components) {
    for (const variant of component.variants) {
      if (nodeHasConditions(variant.root)) return true;
    }
  }
  return false;
}
