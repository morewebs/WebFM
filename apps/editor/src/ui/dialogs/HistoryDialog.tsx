import type { ProjectSummary } from "@webfm/model";
import { type ReactElement, useEffect, useState } from "react";
import { useProjectStore } from "../../state/project-store";
import { Icon } from "../icons";
import { useUIStore } from "../ui-store";
import "./HistoryDialog.css";

const TIME_FORMAT = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function formatUpdated(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return TIME_FORMAT.format(date);
}

export function HistoryDialog(): ReactElement | null {
  const setHistoryOpen = useUIStore((state) => state.setHistoryOpen);
  const setPreviewOpen = useUIStore((state) => state.setPreviewOpen);
  const project = useProjectStore((state) => state.project);
  const saving = useProjectStore((state) => state.saving);
  const listProjectHistory = useProjectStore((state) => state.listProjectHistory);
  const loadProjectHistoryVersion = useProjectStore(
    (state) => state.loadProjectHistoryVersion,
  );
  const restoreProjectVersion = useProjectStore((state) => state.restoreProjectVersion);
  const openSnapshotPreview = useProjectStore((state) => state.openSnapshotPreview);

  const [entries, setEntries] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [restoring, setRestoring] = useState<number | null>(null);
  const [previewing, setPreviewing] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void listProjectHistory().then((next) => {
      if (cancelled) return;
      setEntries(next);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [listProjectHistory, project?.id]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setHistoryOpen(false);
    };
    document.addEventListener("keydown", handleKey, true);
    return () => document.removeEventListener("keydown", handleKey, true);
  }, [setHistoryOpen]);

  if (!project) return null;

  const restore = async (entry: ProjectSummary): Promise<void> => {
    if (restoring !== null || saving) return;
    setRestoring(entry.version);
    setError(null);
    const snapshot = await loadProjectHistoryVersion(entry.version);
    if (!snapshot) {
      setError("That version could not be loaded.");
      setRestoring(null);
      return;
    }
    if (!restoreProjectVersion(snapshot)) {
      setError("That version could not be restored.");
      setRestoring(null);
      return;
    }
    setHistoryOpen(false);
  };

  const preview = async (entry: ProjectSummary): Promise<void> => {
    if (previewing !== null || restoring !== null || saving) return;
    setPreviewing(entry.version);
    setError(null);
    const snapshot = await loadProjectHistoryVersion(entry.version);
    if (!snapshot) {
      setError("That version could not be loaded.");
      setPreviewing(null);
      return;
    }
    openSnapshotPreview(snapshot);
    setPreviewing(null);
    setHistoryOpen(false);
    setPreviewOpen(true);
  };

  return (
    <div
      className="wfm-dialog-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) setHistoryOpen(false);
      }}
    >
      <div
        className="wfm-dialog wfm-history"
        role="dialog"
        aria-modal="true"
        aria-label="Version history"
      >
        <div className="wfm-dialog__header">
          <span>Version history</span>
          <button
            type="button"
            className="wfm-dialog__close"
            onClick={() => setHistoryOpen(false)}
            aria-label="Close"
          >
            <Icon name="close" size={14} />
          </button>
        </div>

        <div className="wfm-dialog__body wfm-history__body">
          <div className="wfm-history__row is-current">
            <span className="wfm-history__version">v{project.version}</span>
            <span className="wfm-history__name">{project.name}</span>
            <span className="wfm-history__meta">{formatUpdated(project.updatedAt)}</span>
            <span className="wfm-history__meta">
              {project.pages.length} {project.pages.length === 1 ? "page" : "pages"}
            </span>
            <span className="wfm-history__current">Current</span>
          </div>

          <span className="wfm-history__section">Earlier versions</span>
          {loading ? <p className="wfm-history__note">Loading versions…</p> : null}
          {error ? <p className="wfm-page-settings__error">{error}</p> : null}
          {!loading && entries.length === 0 ? (
            <p className="wfm-history__note">No earlier versions yet.</p>
          ) : null}
          {entries.length > 0 ? (
            <div className="wfm-history__list">
              {entries.map((entry) => (
                <div key={entry.version} className="wfm-history__row">
                  <span className="wfm-history__version">v{entry.version}</span>
                  <span className="wfm-history__name">{entry.name}</span>
                  <span className="wfm-history__meta">{formatUpdated(entry.updatedAt)}</span>
                  <span className="wfm-history__meta">
                    {entry.pageCount} {entry.pageCount === 1 ? "page" : "pages"}
                  </span>
                  <button
                    type="button"
                    className="wfm-dialog__button"
                    disabled={restoring !== null || previewing !== null || saving}
                    onClick={() => void preview(entry)}
                  >
                    {previewing === entry.version ? "Opening…" : "Preview"}
                  </button>
                  <button
                    type="button"
                    className="wfm-dialog__button"
                    disabled={restoring !== null || previewing !== null || saving}
                    onClick={() => void restore(entry)}
                  >
                    {restoring === entry.version ? "Restoring…" : "Restore"}
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="wfm-dialog__footer">
          <button
            type="button"
            className="wfm-dialog__button"
            onClick={() => setHistoryOpen(false)}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
