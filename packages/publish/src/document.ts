/**
 * HTML document wrapper for the static exporter. The renderer returns a page
 * fragment only; the adapter turns it into a self-contained document.
 */

/** Escapes text for HTML text and double-quoted attribute contexts. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Relative path to the shared stylesheet from a route's output depth. */
export function relativeStylesheetHref(depth: number): string {
  const safeDepth = Number.isFinite(depth) ? Math.max(0, Math.floor(depth)) : 0;
  return `${"../".repeat(safeDepth)}styles.css`;
}

/** Relative path to the shared Press/Drag runtime from a route's output depth. */
export function relativePointerScriptHref(depth: number): string {
  const safeDepth = Number.isFinite(depth) ? Math.max(0, Math.floor(depth)) : 0;
  return `${"../".repeat(safeDepth)}webfm-pointer.js`;
}

/** Relative path to the shared scroll runtime from a route's output depth. */
export function relativeScriptHref(depth: number): string {
  const safeDepth = Number.isFinite(depth) ? Math.max(0, Math.floor(depth)) : 0;
  return `${"../".repeat(safeDepth)}webfm-scroll.js`;
}

/** Relative path to the shared code component runtime from a route's depth. */
export function relativeCodeScriptHref(depth: number): string {
  const safeDepth = Number.isFinite(depth) ? Math.max(0, Math.floor(depth)) : 0;
  return `${"../".repeat(safeDepth)}webfm-code.js`;
}

/** Relative path to the shared trigger-condition runtime from a route's depth. */
export function relativeConditionsScriptHref(depth: number): string {
  const safeDepth = Number.isFinite(depth) ? Math.max(0, Math.floor(depth)) : 0;
  return `${"../".repeat(safeDepth)}webfm-conditions.js`;
}

/** Relative path to the shared overlay runtime from a route's depth. */
export function relativeOverlayScriptHref(depth: number): string {
  const safeDepth = Number.isFinite(depth) ? Math.max(0, Math.floor(depth)) : 0;
  return `${"../".repeat(safeDepth)}webfm-overlays.js`;
}

/** Relative path to the shared Set variant runtime from a route's depth. */
export function relativeVariantScriptHref(depth: number): string {
  const safeDepth = Number.isFinite(depth) ? Math.max(0, Math.floor(depth)) : 0;
  return `${"../".repeat(safeDepth)}webfm-variants.js`;
}

/** A standalone meta-refresh page for a static redirect rule. */
export function renderRedirectDocument(from: string, to: string): string {
  const target = escapeHtml(to);
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<meta http-equiv="refresh" content="0; url=${target}">`,
    `<link rel="canonical" href="${target}">`,
    "<title>Redirecting…</title>",
    "</head>",
    "<body>",
    `<p>Redirecting from ${escapeHtml(from)} to <a href="${target}">${target}</a>.</p>`,
    "</body>",
    "</html>",
    "",
  ].join("\n");
}

export interface PageDocumentOptions {
  title: string;
  /** Relative link to the shared stylesheet, e.g. "../styles.css". */
  stylesheetHref: string;
  /** Google Fonts stylesheet URLs used by the page. */
  fontLinks?: string[];
  /** Meta description for search and social previews. */
  description?: string;
  /** Root-relative favicon URL, when a favicon asset is set. */
  faviconHref?: string;
  /** Absolute social image URL, when a social image is set. */
  ogImageHref?: string;
  /** Raw HTML appended to the head. */
  customHeadCode?: string;
  /** Raw HTML appended before the body closes. */
  customBodyCode?: string;
  /** Generated CSS for this page's enter transition. */
  headStyle?: string;
  /**
   * Relative link to the optional dependency-free scroll runtime. Omitted when
   * the project has no scroll effects.
   */
  scriptHref?: string;
  /**
   * Relative link to the optional Press/Drag runtime. Omitted when the project
   * has no press or drag effects.
   */
  pointerScriptHref?: string;
  /**
   * Relative link to the optional code component runtime. Omitted when the
   * project uses no code components.
   */
  codeScriptHref?: string;
  /**
   * Relative link to the optional trigger-condition runtime. Omitted when no
   * interaction has conditions.
   */
  conditionsScriptHref?: string;
  /**
   * Relative link to the optional overlay runtime. Omitted when the project has
   * no overlays and no Show/Close overlay effects.
   */
  overlayScriptHref?: string;
  /**
   * Relative link to the optional Set variant runtime. Omitted when the
   * project has no Set variant effects.
   */
  variantScriptHref?: string;
  /** Rendered page fragment (the `.wfm-page` element). */
  body: string;
}

/** Wraps a rendered fragment in a complete standalone HTML document. */
export function renderPageDocument(options: PageDocumentOptions): string {
  const {
    title,
    stylesheetHref,
    fontLinks = [],
    description = "",
    faviconHref,
    ogImageHref,
    customHeadCode = "",
    customBodyCode = "",
    headStyle = "",
    scriptHref,
    pointerScriptHref,
    codeScriptHref,
    conditionsScriptHref,
    overlayScriptHref,
    variantScriptHref,
    body,
  } = options;
  const hasDescription = description.trim().length > 0;
  const hasSocial = hasDescription || ogImageHref !== undefined;
  const hasHeadCode = customHeadCode.trim().length > 0;
  const hasBodyCode = customBodyCode.trim().length > 0;
  const hasHeadStyle = headStyle.trim().length > 0;
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`,
    ...(hasDescription
      ? [`<meta name="description" content="${escapeHtml(description)}">`]
      : []),
    ...(faviconHref ? [`<link rel="icon" href="${escapeHtml(faviconHref)}">`] : []),
    ...(hasSocial ? [`<meta property="og:title" content="${escapeHtml(title)}">`] : []),
    ...(hasDescription
      ? [`<meta property="og:description" content="${escapeHtml(description)}">`]
      : []),
    ...(ogImageHref
      ? [`<meta property="og:image" content="${escapeHtml(ogImageHref)}">`]
      : []),
    ...fontLinks.map((href) => `<link rel="stylesheet" href="${escapeHtml(href)}">`),
    `<link rel="stylesheet" href="${escapeHtml(stylesheetHref)}">`,
    ...(hasHeadStyle ? [`<style>${headStyle}</style>`] : []),
    // Mark JavaScript as available before the body paints, so scroll layers
    // never flash in their final state before the deferred observer runs.
    ...(scriptHref || conditionsScriptHref || overlayScriptHref || variantScriptHref
      ? [
          '<script>document.documentElement.classList.add("wfm-js");window.setTimeout(function(){if(!window.__wfmScrollReady&&!window.__wfmConditionsReady&&!window.__wfmOverlayReady&&!window.__wfmVariantReady){document.documentElement.classList.remove("wfm-js");}},3000);</script>',
        ]
      : []),
    ...(hasHeadCode ? [customHeadCode] : []),
    "</head>",
    "<body>",
    body,
    ...(scriptHref ? [`<script defer src="${escapeHtml(scriptHref)}"></script>`] : []),
    ...(pointerScriptHref
      ? [`<script defer src="${escapeHtml(pointerScriptHref)}"></script>`]
      : []),
    ...(codeScriptHref
      ? [`<script defer src="${escapeHtml(codeScriptHref)}"></script>`]
      : []),
    ...(conditionsScriptHref
      ? [`<script defer src="${escapeHtml(conditionsScriptHref)}"></script>`]
      : []),
    ...(overlayScriptHref
      ? [`<script defer src="${escapeHtml(overlayScriptHref)}"></script>`]
      : []),
    ...(variantScriptHref
      ? [`<script defer src="${escapeHtml(variantScriptHref)}"></script>`]
      : []),
    ...(hasBodyCode ? [customBodyCode] : []),
    "</body>",
    "</html>",
    "",
  ].join("\n");
}
