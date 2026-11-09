/**
 * Code-file editor.
 *
 * Mirrors Framer's Assets → Code workflow: a file list on the left, the TSX
 * source and a live preview on the right. Sources are compiled by the server;
 * a successful compile is evaluated with the editor's React and mounted below
 * the source. Saving recompiles so the persisted `controls` and `defaultProps`
 * always match the source that is written.
 */

import {
  type CodeComponent,
  type CodeComponentId,
  DEFAULT_CODE_COMPONENT_SOURCE,
  type Project,
} from "@webfm/model";
import {
  Component,
  createElement,
  type ReactElement,
  type ReactNode,
  useEffect,
  useState,
} from "react";
import { api, type CodeCompileError } from "../../api/client";
import { useProjectStore } from "../../state/project-store";
import { Icon } from "../icons";
import { useUIStore } from "../ui-store";
import { type EvaluatedCodeComponent, evaluateCodeComponent, resolveCodeProps } from "./evaluate";
import "./CodeEditorDialog.css";

interface CodeDraft {
  /** null while the file has never been saved. */
  id: CodeComponentId | null;
  name: string;
  source: string;
}

type CompileState =
  | { status: "idle" }
  | { status: "compiling" }
  | { status: "ready" }
  | { status: "error"; errors: string[] };

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatCompileErrors(errors: CodeCompileError[] | undefined): string[] {
  if (!errors || errors.length === 0) return ["Compilation failed."];
  return errors.map((error) => {
    if (error.line === undefined) return error.message;
    const column = error.column === undefined ? "" : `, column ${error.column}`;
    return `${error.message} (line ${error.line}${column})`;
  });
}

/** "Code Component", then "Code Component 2", … so a new file saves cleanly. */
function newDraftName(components: readonly CodeComponent[]): string {
  const taken = new Set(components.map((definition) => definition.name));
  if (!taken.has("Code Component")) return "Code Component";
  let suffix = 2;
  while (taken.has(`Code Component ${suffix}`)) suffix += 1;
  return `Code Component ${suffix}`;
}

function initialDraft(
  project: Project | null,
  requestedId: CodeComponentId | null,
): CodeDraft | null {
  if (!project) return null;
  if (requestedId !== null) {
    const definition = project.codeComponents.find((candidate) => candidate.id === requestedId);
    if (definition) {
      return { id: definition.id, name: definition.name, source: definition.source };
    }
  }
  // The Assets "Create Code File" action opens the dialog without an id. With
  // no files yet, start a draft immediately instead of showing an empty list.
  if (project.codeComponents.length === 0) {
    return {
      id: null,
      name: newDraftName(project.codeComponents),
      source: DEFAULT_CODE_COMPONENT_SOURCE,
    };
  }
  return null;
}

function PreviewComponent({ evaluated }: { evaluated: EvaluatedCodeComponent }): ReactElement {
  const props = resolveCodeProps(undefined, evaluated.controls, {});
  return createElement(evaluated.Component, props);
}

interface PreviewBoundaryProps {
  children?: ReactNode;
}

interface PreviewBoundaryState {
  error: string | null;
}

/** Catches render-time failures so one bad component cannot take down the editor. */
class PreviewErrorBoundary extends Component<PreviewBoundaryProps, PreviewBoundaryState> {
  state: PreviewBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): PreviewBoundaryState {
    return { error: messageOf(error) };
  }

  render(): ReactNode {
    if (this.state.error !== null) {
      return (
        <p className="wfm-code-editor__preview-note is-error" role="alert">
          {this.state.error}
        </p>
      );
    }
    return this.props.children;
  }
}

export function CodeEditorDialog(): ReactElement | null {
  const project = useProjectStore((state) => state.project);
  const saveCodeComponent = useProjectStore((state) => state.saveCodeComponent);
  const deleteCodeComponent = useProjectStore((state) => state.deleteCodeComponent);
  const codeEditor = useUIStore((state) => state.codeEditor);
  const closeCodeEditor = useUIStore((state) => state.closeCodeEditor);

  const [draft, setDraft] = useState<CodeDraft | null>(() =>
    initialDraft(useProjectStore.getState().project, codeEditor?.codeComponentId ?? null),
  );
  const [compile, setCompile] = useState<CompileState>({ status: "idle" });
  const [preview, setPreview] = useState<EvaluatedCodeComponent | null>(null);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const source = draft?.source;
  const draftId = draft?.id ?? null;

  // Escape closes from anywhere, including the source textarea.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeCodeEditor();
    };
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [closeCodeEditor]);

  // Debounced server compile. `draftId` is part of the dependency so switching
  // to a different file with identical source still recompiles.
  // biome-ignore lint/correctness/useExhaustiveDependencies: draftId forces a recompile when switching to another file with identical source.
  useEffect(() => {
    if (source === undefined) {
      setCompile({ status: "idle" });
      return;
    }

    setCompile({ status: "compiling" });
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const response = await api.compileCode(source);
          if (cancelled) return;
          if (!response.ok || !response.code) {
            setCompile({ status: "error", errors: formatCompileErrors(response.errors) });
            return;
          }

          let evaluated: EvaluatedCodeComponent;
          try {
            evaluated = evaluateCodeComponent(response.code);
          } catch (error) {
            setCompile({ status: "error", errors: [messageOf(error)] });
            return;
          }
          if (cancelled) return;
          setPreview(evaluated);
          setPreviewVersion((version) => version + 1);
          setCompile({ status: "ready" });
        } catch (error) {
          if (!cancelled) {
            setCompile({ status: "error", errors: [messageOf(error)] });
          }
        }
      })();
    }, 500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [source, draftId]);

  if (!project) return null;

  const selectFile = (definition: CodeComponent): void => {
    // The compile effect keys on the draft source/id, so switching files
    // recompiles on its own; leave the current preview up until it does.
    setDraft({ id: definition.id, name: definition.name, source: definition.source });
    setSaveError(null);
    setDeleteError(null);
  };

  const startNewFile = (): void => {
    setDraft({
      id: null,
      name: newDraftName(project.codeComponents),
      source: DEFAULT_CODE_COMPONENT_SOURCE,
    });
    setSaveError(null);
    setDeleteError(null);
  };

  const updateDraft = (patch: Partial<Pick<CodeDraft, "name" | "source">>): void => {
    setDraft((current) => (current ? { ...current, ...patch } : current));
  };

  const save = async (): Promise<void> => {
    if (!draft || saving) return;
    setSaving(true);
    setSaveError(null);

    try {
      const response = await api.compileCode(draft.source);
      if (!response.ok || !response.code) {
        setSaveError(formatCompileErrors(response.errors).join("\n"));
        return;
      }

      let evaluated: EvaluatedCodeComponent;
      try {
        evaluated = evaluateCodeComponent(response.code);
      } catch (error) {
        setSaveError(messageOf(error));
        return;
      }

      const name = draft.name.trim() || "Code Component";
      const id = saveCodeComponent(draft.id, {
        name,
        source: draft.source,
        controls: evaluated.controls,
        defaultProps: evaluated.defaultProps,
      });
      if (id === null) {
        setSaveError(useProjectStore.getState().error ?? "Could not save the code file.");
        return;
      }

      // A new file adopts its server id and keeps the dialog open.
      if (draft.id === null) setDraft({ id, name, source: draft.source });
      setPreview(evaluated);
      setPreviewVersion((version) => version + 1);
      setCompile({ status: "ready" });
    } catch (error) {
      setSaveError(messageOf(error));
    } finally {
      setSaving(false);
    }
  };

  const remove = (): void => {
    if (!draft?.id) return;
    setDeleteError(null);
    if (!deleteCodeComponent(draft.id)) {
      setDeleteError(useProjectStore.getState().error ?? "Could not delete the code file.");
      return;
    }
    setDraft(null);
    setPreview(null);
    setCompile({ status: "idle" });
    setSaveError(null);
  };

  const statusText =
    compile.status === "compiling"
      ? "Compiling…"
      : compile.status === "ready"
        ? "Compiled"
        : compile.status === "error"
          ? compile.errors.join("\n")
          : "";
  const statusClass =
    compile.status === "error" ? " is-error" : compile.status === "ready" ? " is-ready" : "";

  let previewBody: ReactNode;
  if (compile.status === "error") {
    previewBody = (
      <p className="wfm-code-editor__preview-note">
        Preview unavailable while the code has errors.
      </p>
    );
  } else if (preview && compile.status === "ready") {
    previewBody = (
      <PreviewErrorBoundary key={previewVersion}>
        <PreviewComponent evaluated={preview} />
      </PreviewErrorBoundary>
    );
  } else {
    previewBody = <p className="wfm-code-editor__preview-note">Compiling…</p>;
  }

  const error = saveError ?? deleteError;

  return (
    <div
      className="wfm-dialog-backdrop wfm-code-editor-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) closeCodeEditor();
      }}
    >
      <div className="wfm-code-editor" role="dialog" aria-modal="true" aria-label="Code">
        <div className="wfm-dialog__header">
          <span>Code</span>
          <button
            type="button"
            className="wfm-dialog__close"
            onClick={closeCodeEditor}
            aria-label="Close"
          >
            <Icon name="close" size={14} />
          </button>
        </div>

        <div className="wfm-code-editor__body">
          <aside className="wfm-code-editor__files">
            <div className="wfm-code-editor__files-header">Files</div>
            <div className="wfm-code-editor__file-list">
              {project.codeComponents.length === 0 ? (
                <p className="wfm-code-editor__empty">No code files yet.</p>
              ) : (
                project.codeComponents.map((definition) => (
                  <button
                    key={definition.id}
                    type="button"
                    className={`wfm-code-editor__file${
                      draft?.id === definition.id ? " is-selected" : ""
                    }`}
                    onClick={() => selectFile(definition)}
                    title={definition.name}
                  >
                    <Icon name="component" size={14} />
                    <span>{definition.name}</span>
                  </button>
                ))
              )}
            </div>
            <button type="button" className="wfm-code-editor__new" onClick={startNewFile}>
              <Icon name="plus" size={12} />
              New code file
            </button>
          </aside>

          <section className="wfm-code-editor__main">
            {draft ? (
              <>
                <label className="wfm-code-editor__name">
                  <span>Name</span>
                  <input
                    type="text"
                    className="wfm-field"
                    value={draft.name}
                    aria-label="Code file name"
                    onChange={(event) => updateDraft({ name: event.target.value })}
                  />
                </label>

                <textarea
                  className="wfm-code-editor__source"
                  value={draft.source}
                  spellCheck={false}
                  aria-label="Code source"
                  onChange={(event) => updateDraft({ source: event.target.value })}
                />

                <div className={`wfm-code-editor__status${statusClass}`} role="status">
                  {statusText}
                </div>

                <div className="wfm-code-editor__preview-panel">
                  <div className="wfm-code-editor__preview-label">Preview</div>
                  <div className="wfm-code-editor__preview">{previewBody}</div>
                </div>
              </>
            ) : (
              <div className="wfm-code-editor__placeholder">
                {project.codeComponents.length === 0
                  ? "Create a code file to get started."
                  : "Select a code file to edit it."}
              </div>
            )}
          </section>
        </div>

        {error ? (
          <div className="wfm-code-editor__error" role="alert">
            {error}
          </div>
        ) : null}

        <div className="wfm-code-editor__footer">
          {draft?.id ? (
            <button
              type="button"
              className="wfm-dialog__button wfm-code-editor__delete"
              onClick={remove}
            >
              Delete
            </button>
          ) : null}
          <span className="wfm-code-editor__footer-spacer" />
          <button type="button" className="wfm-dialog__button" onClick={closeCodeEditor}>
            Close
          </button>
          <button
            type="button"
            className="wfm-dialog__button is-primary"
            disabled={!draft || saving}
            onClick={() => void save()}
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
