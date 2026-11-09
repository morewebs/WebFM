/**
 * Runtime registry for code components.
 *
 * Sources are compiled by the server (esbuild TSX -> CommonJS) and evaluated
 * here with the editor's React. Results are cached by source string, so typing
 * in the code editor only recompiles the file that changed. The canvas and
 * Preview mount the live component through `CodeComponentMount`; the static
 * publisher uses the persisted source and defaults instead.
 */

import type {
  BreakpointId,
  CodeComponent,
  CodeComponentNode,
  CodeComponentPropValue,
  CodePropertyControl,
  Project,
} from "@webfm/model";
import {
  createElement,
  type ComponentType,
  type ReactElement,
  useEffect,
  useRef,
} from "react";
import { create } from "zustand";
import { api } from "../../api/client";
import { evaluateCodeComponent, resolveCodeProps } from "./evaluate";

export interface CodeModuleState {
  status: "compiling" | "ready" | "error";
  source: string;
  Component?: ComponentType<Record<string, unknown>>;
  controls?: CodePropertyControl[];
  defaultProps?: Record<string, CodeComponentPropValue>;
  errors?: string[];
}

interface CodeRegistryState {
  modules: Record<string, CodeModuleState>;
  /** Compiles every definition whose source is not already cached. */
  ensure(definitions: CodeComponent[]): void;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export const useCodeRegistry = create<CodeRegistryState>()((set, get) => ({
  modules: {},
  ensure(definitions) {
    for (const definition of definitions) {
      const current = get().modules[definition.id];
      if (current?.source === definition.source) continue;

      set((state) => ({
        modules: {
          ...state.modules,
          [definition.id]: { status: "compiling", source: definition.source },
        },
      }));

      void (async () => {
        try {
          const response = await api.compileCode(definition.source);
          if (!response.ok || !response.code) {
            const message =
              response.errors?.map((error) => error.message).join("\n") ??
              "Compilation failed.";
            set((state) => {
              if (state.modules[definition.id]?.source !== definition.source) return state;
              return {
                modules: {
                  ...state.modules,
                  [definition.id]: {
                    status: "error",
                    source: definition.source,
                    errors: [message],
                  },
                },
              };
            });
            return;
          }

          const evaluated = evaluateCodeComponent(response.code);
          set((state) => {
            if (state.modules[definition.id]?.source !== definition.source) return state;
            return {
              modules: {
                ...state.modules,
                [definition.id]: {
                  status: "ready",
                  source: definition.source,
                  ...evaluated,
                },
              },
            };
          });
        } catch (error) {
          set((state) => {
            if (state.modules[definition.id]?.source !== definition.source) return state;
            return {
              modules: {
                ...state.modules,
                [definition.id]: {
                  status: "error",
                  source: definition.source,
                  errors: [errorMessage(error)],
                },
              },
            };
          });
        }
      })();
    }
  },
}));

function sourceKey(definitions: readonly CodeComponent[]): string {
  return definitions.map((definition) => `${definition.id}:${definition.source}`).join("\u0000");
}

/** Compiles changed definitions and returns the whole module cache. */
export function useCodeModules(
  definitions: readonly CodeComponent[] | undefined,
): Record<string, CodeModuleState> {
  const ensure = useCodeRegistry((state) => state.ensure);
  const modules = useCodeRegistry((state) => state.modules);
  const key = sourceKey(definitions ?? []);
  const latest = useRef(definitions);
  latest.current = definitions;

  useEffect(() => {
    if (latest.current && latest.current.length > 0) ensure([...latest.current]);
  }, [key, ensure]);

  return modules;
}

const placeholderStyle = {
  width: "100%",
  height: "100%",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 8,
  overflow: "auto",
  color: "#6b7280",
  background: "#f3f4f6",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: 12,
  textAlign: "left" as const,
  whiteSpace: "pre-wrap" as const,
} as const;

function Placeholder({ text, error = false }: { text: string; error?: boolean }): ReactElement {
  return (
    <div
      style={
        error
          ? { ...placeholderStyle, color: "#991b1b", background: "#fee2e2" }
          : placeholderStyle
      }
    >
      {text}
    </div>
  );
}

export interface CodeComponentMountProps {
  node: CodeComponentNode;
  project: Project;
  /** The breakpoint is part of the contract; the layer's own props are resolved by the renderer. */
  breakpointId: BreakpointId;
}

/**
 * Renders the live React instance inside the wrapper the shared renderer draws.
 * Compilation is keyed by source, so the instance survives selection, zoom and
 * autosave updates.
 */
export function CodeComponentMount({ node, project }: CodeComponentMountProps): ReactElement {
  const definition = project.codeComponents.find(
    (candidate) => candidate.id === node.codeComponentId,
  );
  const modules = useCodeModules(definition ? [definition] : []);
  if (!definition) return <Placeholder text="Missing code component" error />;

  const state = modules[definition.id];
  if (!state || state.status === "compiling") return <Placeholder text="Compiling…" />;
  if (state.status === "error") {
    return <Placeholder text={state.errors?.join("\n") ?? "Compile error"} error />;
  }
  if (!state.Component) return <Placeholder text="No component export" error />;

  const props = resolveCodeProps(definition, state.controls, node.propertyValues);
  return createElement(state.Component, props);
}
