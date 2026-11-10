import type { Asset, CollectionValue, Page, Project } from "@webfm/model";
import {
  customFontFaceCss,
  pageTransitionCss,
  projectFontHrefs,
  type RenderOptions,
} from "@webfm/render";
import { buildPageCss, renderPageToHtml } from "@webfm/render/server";
import { defaultAssetPath, normalizeAssetPath, publishAssetUrl } from "../asset-paths";
import { buildCodeRuntime, projectHasCodeComponents } from "../code-runtime";
import {
  relativeCodeScriptHref,
  relativeConditionsScriptHref,
  relativeOverlayScriptHref,
  relativePointerScriptHref,
  relativeVariantScriptHref,
  relativeScriptHref,
  relativeStylesheetHref,
  renderPageDocument,
  renderRedirectDocument,
} from "../document";
import { routeDepth, routeToFilePath, withRouteSuffix } from "../routes";
import {
  CONDITIONS_RUNTIME_JS,
  projectHasInteractionConditions,
} from "../conditions-runtime";
import { OVERLAY_RUNTIME_JS, projectHasOverlays } from "../overlay-runtime";
import { projectHasSetVariantActions, SET_VARIANT_RUNTIME_JS } from "../set-variant-runtime";
import { POINTER_RUNTIME_JS, projectHasPointerInteractions } from "../pointer-runtime";
import { projectHasScrollInteractions, SCROLL_RUNTIME_JS } from "../scroll-runtime";
import type {
  AssetPayload,
  AssetResolver,
  PublishAdapter,
  PublishFiles,
  PublishInput,
  PublishResult,
} from "../types";

/** Normalized site-root path for a redirect; null when it cannot be a page. */
function normalizeRedirectFrom(path: string): string | null {
  const trimmed = path.trim();
  if (trimmed.length === 0) return null;
  if (
    trimmed.includes("?") ||
    trimmed.includes("#") ||
    trimmed.includes("*") ||
    trimmed.includes(":")
  ) {
    return null;
  }
  const segments = trimmed.split("/").filter((segment) => segment.length > 0);
  if (segments.length === 0) return null;
  if (segments.some((segment) => segment === "." || segment === "..")) return null;
  return `/${segments.join("/")}`;
}

function pageTitle(page: Page, project: Project): string {
  const name = page.name.trim() || "Untitled";
  const projectName = project.siteSettings.title.trim() || project.name.trim();
  return projectName ? `${name} — ${projectName}` : name;
}

/** Site-wide code first, then the page's own code. Empty parts are skipped. */
function combinedCode(siteCode: string | undefined, pageCode: string | undefined): string {
  return [siteCode, pageCode]
    .filter((code): code is string => typeof code === "string" && code.trim().length > 0)
    .join("\n");
}

/** Resolves every project asset before the synchronous render pass. */
async function resolveAssets(
  project: Project,
  resolver: AssetResolver,
  files: PublishFiles,
): Promise<{ urls: Map<string, string>; count: number }> {
  const urls = new Map<string, string>();
  let count = 0;

  for (const asset of project.assets) {
    let payload: AssetPayload | null = null;
    try {
      payload = await resolver.resolve(asset.id);
    } catch {
      // An asset that cannot be read must not fail the whole publish.
      continue;
    }
    if (payload === null) continue;

    const supplied = normalizeAssetPath(payload.path);
    const path = supplied ?? defaultAssetPath(asset.id, asset.name);
    const url = publishAssetUrl(path);
    if (url === null) continue;

    files[path] = payload.bytes;
    urls.set(asset.id, url);
    count += 1;
  }

  return { urls, count };
}

interface PageTarget {
  /** Route to publish, with any dynamic `:slug` segment resolved. */
  path: string;
  /** CMS item rendered into this route, when the page is a dynamic template. */
  cmsItemId?: string;
}

/** Lowercase, collapsible-to-dashes slug; empty when the value has no usable characters. */
function slugify(value: CollectionValue | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Replaces the dynamic `:slug` segment in a page route. */
function routeWithSlug(path: string, slug: string): string {
  return path
    .split("/")
    .map((segment) => (segment === ":slug" ? slug : segment))
    .join("/");
}

/**
 * The routes one page publishes. A dynamic template expands to one route per
 * collection item; an empty collection still publishes the template once so a
 * page being authored never disappears from the output.
 */
function pageTargets(page: Page, project: Project): PageTarget[] {
  if (!page.collectionId) return [{ path: page.path }];
  const collection = project.collections.find(
    (candidate) => candidate.id === page.collectionId,
  );
  if (!collection) return [{ path: page.path }];

  if (collection.items.length === 0) {
    return [{ path: routeWithSlug(page.path, "item") }];
  }

  return collection.items.map((item) => {
    const slugValue = collection.slugFieldId ? item.values[collection.slugFieldId] : undefined;
    const slug = slugify(slugValue) || item.id;
    return { path: routeWithSlug(page.path, slug), cmsItemId: item.id };
  });
}

/** A page path that does not collide with an earlier page. */
function uniquePagePath(route: string, used: Set<string>): string {
  const base = routeToFilePath(route);
  let candidate = base;
  let suffix = 2;
  while (used.has(candidate.toLowerCase())) {
    candidate = withRouteSuffix(base, suffix);
    suffix += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

/**
 * Static site adapter. Renders every page to a standalone HTML document and
 * a shared stylesheet, and copies every resolvable project asset. The result
 * is self-contained: no runtime fetch and no framework required.
 */
export const staticAdapter: PublishAdapter = {
  id: "static",
  name: "Static site",

  async publish(input: PublishInput): Promise<PublishResult> {
    const { project, assets } = input;
    const primary = project.breakpoints[0];
    if (!primary) {
      throw new Error("Cannot publish: the project has no breakpoints.");
    }

    const files: PublishFiles = {};
    const resolved = await resolveAssets(project, assets, files);

    const options: RenderOptions = {
      breakpointId: primary.id,
      mode: "publish",
      assetUrl: (asset: Asset) => resolved.urls.get(asset.id) ?? asset.url,
    };
    const settings = project.siteSettings;
    const faviconHref = settings.faviconAssetId
      ? resolved.urls.get(settings.faviconAssetId) ?? null
      : null;
    const ogImagePath = settings.ogImageAssetId
      ? resolved.urls.get(settings.ogImageAssetId) ?? null
      : null;
    const ogImageHref =
      ogImagePath && settings.siteUrl.trim().length > 0
        ? `${settings.siteUrl.trim().replace(/\/$/, "")}${
            ogImagePath.startsWith("/") ? "" : "/"
          }${ogImagePath}`
        : ogImagePath;

    const usedPaths = new Set<string>();
    const stylesheets: string[] = [];
    const fontLinks = projectFontHrefs(project);
    const fontFaceCss = customFontFaceCss(
      project,
      (assetId) => resolved.urls.get(assetId) ?? null,
    );
    const hasScroll = projectHasScrollInteractions(project);
    const hasPointer = projectHasPointerInteractions(project);
    const hasConditions = projectHasInteractionConditions(project);
    const hasOverlays = projectHasOverlays(project);
    const hasVariants = projectHasSetVariantActions(project);
    const hasCodeComponents = projectHasCodeComponents(project);
    const codeRuntime = hasCodeComponents ? await buildCodeRuntime(project) : null;

    let documentCount = 0;
    for (const page of project.pages) {
      if (page.kind === "design") continue;
      for (const target of pageTargets(page, project)) {
        const filePath = uniquePagePath(target.path, usedPaths);
        const depth = routeDepth(target.path);
        const pageOptions: RenderOptions = target.cmsItemId
          ? { ...options, cmsItemId: target.cmsItemId }
          : options;
        files[filePath] = renderPageDocument({
          title: pageTitle(page, project),
          stylesheetHref: relativeStylesheetHref(depth),
          headStyle: pageTransitionCss(page),
          fontLinks,
          description: settings.description,
          customHeadCode: combinedCode(settings.customHeadCode, page.customHeadCode),
          customBodyCode: combinedCode(settings.customBodyCode, page.customBodyCode),
          faviconHref: faviconHref ?? undefined,
          ogImageHref: ogImageHref ?? undefined,
          scriptHref: hasScroll ? relativeScriptHref(depth) : undefined,
          pointerScriptHref: hasPointer ? relativePointerScriptHref(depth) : undefined,
          codeScriptHref: codeRuntime ? relativeCodeScriptHref(depth) : undefined,
          conditionsScriptHref: hasConditions
            ? relativeConditionsScriptHref(depth)
            : undefined,
          overlayScriptHref: hasOverlays ? relativeOverlayScriptHref(depth) : undefined,
          variantScriptHref: hasVariants ? relativeVariantScriptHref(depth) : undefined,
          body: renderPageToHtml(project, page, pageOptions),
        });
        documentCount += 1;
      }
      // CMS content bindings never change CSS, so a dynamic template adds its
      // stylesheet once regardless of how many items it expands to.
      stylesheets.push(buildPageCss(project, page, options));
    }

    files["styles.css"] = [fontFaceCss, ...stylesheets]
      .filter((block) => block.length > 0)
      .join("\n\n");
    const robotsTxt = settings.robotsTxt?.trim();
    if (robotsTxt) files["robots.txt"] = robotsTxt;

    for (const rule of settings.redirects ?? []) {
      const from = normalizeRedirectFrom(rule.from);
      const to = rule.to.trim();
      if (!from || !to || from === to) continue;
      const filePath = `${from.replace(/^\/+/, "")}/index.html`;
      if (files[filePath] !== undefined) continue;
      files[filePath] = renderRedirectDocument(from, to);
    }
    if (hasScroll) files["webfm-scroll.js"] = SCROLL_RUNTIME_JS;
    if (hasPointer) files["webfm-pointer.js"] = POINTER_RUNTIME_JS;
    if (codeRuntime) files["webfm-code.js"] = codeRuntime;
    if (hasConditions) files["webfm-conditions.js"] = CONDITIONS_RUNTIME_JS;
    if (hasOverlays) files["webfm-overlays.js"] = OVERLAY_RUNTIME_JS;
    if (hasVariants) files["webfm-variants.js"] = SET_VARIANT_RUNTIME_JS;

    return {
      files,
      entry: "index.html",
      summary: `${documentCount} pages, ${resolved.count} assets`,
    };
  },
};
