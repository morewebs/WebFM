/**
 * Editor-side Google Fonts loading.
 *
 * The canvas and Preview render real text, so a Google family must be present
 * as a stylesheet in the editor document. Links are injected on demand and
 * never duplicated; system families need no work.
 */

import type { Project } from "@webfm/model";
import {
  collectProjectFonts,
  customFontFaceCss,
  googleFontHref,
  isGoogleFont,
} from "@webfm/render";

/** CSS attribute-selector escaping for a family name. */
function escapeAttribute(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/**
 * Injects a Google Fonts stylesheet for `family` once. Unknown and system
 * families are ignored, and DOM failures never break the editor.
 */
export function ensureFontLoaded(family: string): void {
  if (!isGoogleFont(family)) return;
  if (typeof document === "undefined") return;

  const key = family.trim();
  try {
    const selector = `link[data-wfm-font="${escapeAttribute(key)}"]`;
    if (document.head.querySelector(selector)) return;

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = googleFontHref(key);
    link.dataset.wfmFont = key;
    document.head.appendChild(link);
  } catch {
    // A blocked or unavailable head must not prevent editing.
  }
}

/** Injects/updates the @font-face rules for uploaded project fonts. */
export function ensureCustomFontFaces(project: Project): void {
  if (typeof document === "undefined") return;
  try {
    const css = customFontFaceCss(
      project,
      (assetId) => project.assets.find((asset) => asset.id === assetId)?.url ?? null,
    );
    const selector = "style[data-wfm-custom-fonts]";
    const existing = document.head.querySelector<HTMLStyleElement>(selector);
    if (css.length === 0) {
      existing?.remove();
      return;
    }
    if (existing) {
      if (existing.textContent !== css) existing.textContent = css;
      return;
    }
    const style = document.createElement("style");
    style.dataset.wfmCustomFonts = "true";
    style.textContent = css;
    document.head.appendChild(style);
  } catch {
    // A blocked or unavailable head must not prevent editing.
  }
}

/** Loads every Google family and uploaded font used by the project. */
export function ensureProjectFonts(project: Project): void {
  for (const family of collectProjectFonts(project)) ensureFontLoaded(family);
  ensureCustomFontFaces(project);
}
