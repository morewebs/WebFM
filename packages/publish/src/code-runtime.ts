/**
 * Builds the self-contained client runtime for published code components.
 *
 * Code component sources are TSX modules that import React and Framer's
 * control API. The static adapter cannot ship the TSX, so this module bundles
 * every referenced component with esbuild into one minified IIFE. In the
 * browser the runtime finds each `[data-wfm-code]` wrapper emitted by the
 * shared renderer, reads its JSON props from `data-wfm-code-props`, and mounts
 * the matching component with `createRoot`.
 */

import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { CodeComponent, Project, SceneNode } from "@webfm/model";
import { walkNode } from "@webfm/model";
import { build, type Plugin } from "esbuild";

/** The directory of this module: base for React and virtual module resolution. */
const runtimeDir = dirname(fileURLToPath(import.meta.url));

/** Ids of every code component referenced by a page or a component variant. */
function collectCodeComponentIds(project: Project): Set<string> {
  const ids = new Set<string>();
  const visit = (root: SceneNode): void => {
    walkNode(root, (node) => {
      if (node.type === "codeComponent") ids.add(node.codeComponentId);
    });
  };
  for (const page of project.pages) visit(page.root);
  for (const component of project.components) {
    for (const variant of component.variants) visit(variant.root);
  }
  return ids;
}

/** True when any page or component variant carries a code component layer. */
export function projectHasCodeComponents(project: Project): boolean {
  return collectCodeComponentIds(project).size > 0;
}

/**
 * Framer's `ControlType` runtime values. The published bundle only evaluates
 * module-level `addPropertyControls` calls, so it needs the same string values
 * the editor produces without shipping the inspector.
 */
const FRAMER_CONTROL_TYPES: Record<string, string> = {
  Array: "array",
  Boolean: "boolean",
  Border: "border",
  BorderRadius: "borderradius",
  BoxShadow: "boxshadow",
  Color: "color",
  ComponentInstance: "componentinstance",
  Cursor: "cursor",
  Date: "date",
  Enum: "enum",
  EventHandler: "eventhandler",
  File: "file",
  Font: "font",
  Gap: "gap",
  Image: "responsiveimage",
  Link: "link",
  Number: "number",
  Object: "object",
  Padding: "padding",
  ResponsiveImage: "responsiveimage",
  String: "string",
  TrackingId: "trackingid",
  Transition: "transition",
};

/**
 * The virtual `framer` module. Components only need it to evaluate; the
 * published instance still receives its props from the DOM.
 */
const FRAMER_VIRTUAL_SOURCE = [
  `export const ControlType = ${JSON.stringify(FRAMER_CONTROL_TYPES)};`,
  "export function addPropertyControls(component, controls) {",
  '  if (component !== null && (typeof component === "function" || typeof component === "object")) {',
  "    component.__webfmControls = controls;",
  "  }",
  "}",
].join("\n");

/** Resolves `framer` and `wfm:code/<id>` to their virtual module contents. */
function virtualCodeModulesPlugin(definitions: CodeComponent[]): Plugin {
  const sources = new Map(definitions.map((definition) => [definition.id, definition.source]));
  return {
    name: "webfm-code-components",
    setup(pluginBuild) {
      pluginBuild.onResolve({ filter: /^framer$/ }, () => ({
        path: "framer",
        namespace: "wfm-framer",
      }));
      pluginBuild.onResolve({ filter: /^wfm:code\// }, (args) => ({
        path: args.path.slice("wfm:code/".length),
        namespace: "wfm-code",
      }));
      pluginBuild.onLoad({ filter: /.*/, namespace: "wfm-framer" }, () => ({
        contents: FRAMER_VIRTUAL_SOURCE,
        loader: "js",
        resolveDir: runtimeDir,
      }));
      pluginBuild.onLoad({ filter: /.*/, namespace: "wfm-code" }, (args) => {
        const source = sources.get(args.path);
        if (source === undefined) {
          return { errors: [{ text: `Unknown code component "${args.path}".` }] };
        }
        return { contents: source, loader: "tsx", resolveDir: runtimeDir };
      });
    },
  };
}

/** The stdin entry: imports every used component and mounts the DOM wrappers. */
function buildEntrySource(definitions: CodeComponent[]): string {
  const imports = definitions
    .map(
      (definition, index) =>
        `import * as __wfm_code_${index} from ${JSON.stringify(`wfm:code/${definition.id}`)};`,
    )
    .join("\n");
  const registry = definitions
    .map(
      (definition, index) =>
        `${JSON.stringify(definition.id)}: __wfm_resolve(__wfm_code_${index})`,
    )
    .join(", ");

  return `import * as React from "react";
import { createRoot } from "react-dom/client";
${imports}

type ComponentType = React.ComponentType<Record<string, unknown>>;

function __wfm_resolve(mod: Record<string, unknown>): ComponentType | null {
  if (typeof mod.default === "function") return mod.default as ComponentType;
  const exported = Object.keys(mod).filter((key) => typeof mod[key] === "function");
  return exported.length === 1 ? (mod[exported[0] as string] as ComponentType) : null;
}

const __wfm_registry: Record<string, ComponentType | null> = { ${registry} };

function __wfm_mount(): void {
  const elements = document.querySelectorAll("[data-wfm-code]");
  for (let index = 0; index < elements.length; index += 1) {
    const element = elements[index];
    if (!element) continue;
    const id = element.getAttribute("data-wfm-code") || "";
    const Component = __wfm_registry[id];
    if (!Component) continue;
    let props: Record<string, unknown> = {};
    const raw = element.getAttribute("data-wfm-code-props");
    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
          props = parsed as Record<string, unknown>;
        }
      } catch {
        props = {};
      }
    }
    createRoot(element).render(React.createElement(Component, props));
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", __wfm_mount);
} else {
  __wfm_mount();
}
`;
}

/**
 * The published code runtime, or `null` when the project uses no code
 * components. Throws with the esbuild messages when a source cannot compile.
 */
export async function buildCodeRuntime(project: Project): Promise<string | null> {
  if (!projectHasCodeComponents(project)) return null;

  const ids = collectCodeComponentIds(project);
  const definitions = project.codeComponents.filter((definition) => ids.has(definition.id));

  try {
    const result = await build({
      stdin: {
        contents: buildEntrySource(definitions),
        loader: "tsx",
        resolveDir: runtimeDir,
        sourcefile: "webfm-code-entry.tsx",
      },
      bundle: true,
      format: "iife",
      platform: "browser",
      write: false,
      minify: true,
      jsx: "automatic",
      logLevel: "silent",
      define: { "process.env.NODE_ENV": '"production"' },
      target: "es2020",
      plugins: [virtualCodeModulesPlugin(definitions)],
    });

    const output = result.outputFiles[0];
    if (!output) {
      throw new Error("esbuild produced no output for the code component runtime.");
    }
    return output.text;
  } catch (error) {
    const failures = (error as { errors?: Array<{ text?: string }> }).errors;
    if (Array.isArray(failures) && failures.length > 0) {
      const messages = failures
        .map((failure) => failure.text ?? "Unknown esbuild error")
        .join("\n");
      throw new Error(`Failed to build the code component runtime:\n${messages}`);
    }
    throw error;
  }
}
