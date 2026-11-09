/**
 * Page settings modal, opened from the Pages context menu. Name, path and a
 * solid background are edited locally and committed as one history entry.
 * Non-solid backgrounds are preserved unless the user replaces them.
 */
import { type CollectionId, type Fill, updatePage } from "@webfm/model";
import { type ReactElement, useEffect, useState } from "react";
import { useProjectStore } from "../../state/project-store";
import { Icon } from "../icons";
import { useUIStore } from "../ui-store";
import "./PageSettingsDialog.css";

function normalizeHex(value: string): string | null {
  const raw = value.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(raw)) {
    const expanded = raw
      .split("")
      .map((character) => `${character}${character}`)
      .join("");
    return `#${expanded.toLowerCase()}`;
  }
  if (/^[0-9a-f]{6}$/i.test(raw)) return `#${raw.toLowerCase()}`;
  return null;
}

function displayHex(value: string): string {
  return (normalizeHex(value) ?? value).replace(/^#/, "").toUpperCase();
}

function colorInputValue(value: string): string {
  return normalizeHex(value) ?? "#000000";
}

function pageSlug(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "page"
  );
}

export function PageSettingsDialog(): ReactElement | null {
  const pageSettingsId = useUIStore((state) => state.pageSettingsId);
  const closePageSettings = useUIStore((state) => state.closePageSettings);
  const project = useProjectStore((state) => state.project);
  const applyRecipe = useProjectStore((state) => state.applyRecipe);
  const page =
    project && pageSettingsId
      ? (project.pages.find((candidate) => candidate.id === pageSettingsId) ?? null)
      : null;

  const [name, setName] = useState(page?.name ?? "");
  const [path, setPath] = useState(page?.path ?? "");
  const [background, setBackground] = useState<Fill | null>(page?.background ?? null);
  const [collectionId, setCollectionId] = useState<CollectionId | null>(
    page?.collectionId ?? null,
  );
  const [hexDraft, setHexDraft] = useState(() =>
    displayHex(page?.background?.type === "solid" ? page.background.color : "#ffffff"),
  );

  useEffect(() => {
    if (!page) {
      if (pageSettingsId) closePageSettings();
      return;
    }
    setName(page.name);
    setPath(page.path);
    setBackground(page.background);
    setCollectionId(page.collectionId ?? null);
    setHexDraft(
      displayHex(page.background?.type === "solid" ? page.background.color : "#ffffff"),
    );
  }, [page?.id, pageSettingsId, closePageSettings]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      closePageSettings();
    };
    document.addEventListener("keydown", handleKey, true);
    return () => document.removeEventListener("keydown", handleKey, true);
  }, [closePageSettings]);

  if (!page) return null;

  const solid = background?.type === "solid" ? background : null;
  const boundCollection = collectionId
    ? (project?.collections.find((candidate) => candidate.id === collectionId) ?? null)
    : null;
  const needsSlug = collectionId !== null && !path.includes(":slug");
  const canSave = name.trim().length > 0 && path.trim().length > 0 && !needsSlug;

  const updateSolid = (patch: Partial<Extract<Fill, { type: "solid" }>>): void => {
    if (!solid) return;
    setBackground({ ...solid, ...patch });
  };

  const addBackground = (): void => {
    setBackground({ type: "solid", color: "#ffffff", opacity: 1 });
    setHexDraft("FFFFFF");
  };

  const handleSave = (): void => {
    if (!canSave) return;
    applyRecipe("Update page settings", (draft) => {
      updatePage(draft, {
        pageId: page.id,
        name: name.trim(),
        path: path.trim(),
        background,
        collectionId,
      });
    });
    closePageSettings();
  };

  return (
    <div
      className="wfm-dialog-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) closePageSettings();
      }}
    >
      <div className="wfm-dialog" role="dialog" aria-modal="true" aria-label="Page settings">
        <div className="wfm-dialog__header">
          <span>Page settings</span>
          <button
            type="button"
            className="wfm-dialog__close"
            onClick={closePageSettings}
            aria-label="Close"
          >
            <Icon name="close" size={14} />
          </button>
        </div>

        <div className="wfm-dialog__body">
          <label className="wfm-page-settings__row">
            <span className="wfm-page-settings__label">Name</span>
            <input
              type="text"
              className="wfm-field wfm-page-settings__input"
              value={name}
              aria-label="Page name"
              onChange={(event) => setName(event.target.value)}
            />
          </label>

          <label className="wfm-page-settings__row">
            <span className="wfm-page-settings__label">Path</span>
            <input
              type="text"
              className="wfm-field wfm-page-settings__input"
              value={path}
              aria-label="Page path"
              placeholder="/about"
              spellCheck={false}
              onChange={(event) => setPath(event.target.value)}
            />
          </label>

          <label className="wfm-page-settings__row">
            <span className="wfm-page-settings__label">Collection</span>
            <select
              className="wfm-select wfm-page-settings__input"
              value={collectionId ?? ""}
              aria-label="Page collection"
              onChange={(event) => {
                const value = event.target.value;
                const next = value ? (value as CollectionId) : null;
                setCollectionId(next);
                if (next && !path.includes(":slug")) {
                  const target = project?.collections.find(
                    (candidate) => candidate.id === next,
                  );
                  if (target) setPath(`/${pageSlug(target.name)}/:slug`);
                }
              }}
            >
              <option value="">None</option>
              {(project?.collections ?? []).map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </option>
              ))}
            </select>
          </label>

          {background === null ? (
            <div className="wfm-page-settings__row">
              <span className="wfm-page-settings__label">Background</span>
              <button type="button" className="wfm-dialog__button" onClick={addBackground}>
                Add background
              </button>
            </div>
          ) : solid ? (
            <>
              <div className="wfm-page-settings__row">
                <span className="wfm-page-settings__label">Background</span>
                <span className="wfm-page-settings__color">
                  <input
                    type="color"
                    className="wfm-page-settings__swatch"
                    value={colorInputValue(solid.color)}
                    style={{ opacity: solid.opacity }}
                    aria-label="Page background color"
                    onChange={(event) => {
                      updateSolid({ color: event.target.value });
                      setHexDraft(displayHex(event.target.value));
                    }}
                  />
                  <input
                    type="text"
                    className="wfm-field wfm-page-settings__hex"
                    value={hexDraft}
                    aria-label="Page background hex"
                    spellCheck={false}
                    onChange={(event) => setHexDraft(event.target.value)}
                    onBlur={() => {
                      const next = normalizeHex(hexDraft);
                      if (next) {
                        updateSolid({ color: next });
                        setHexDraft(displayHex(next));
                      } else {
                        setHexDraft(displayHex(solid.color));
                      }
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.currentTarget.blur();
                      else if (event.key === "Escape") {
                        setHexDraft(displayHex(solid.color));
                        event.currentTarget.blur();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="wfm-remove"
                    title="Remove background"
                    aria-label="Remove background"
                    onClick={() => {
                      setBackground(null);
                      setHexDraft("FFFFFF");
                    }}
                  >
                    <Icon name="close" size={12} />
                  </button>
                </span>
              </div>
              <div className="wfm-page-settings__row">
                <span className="wfm-page-settings__label">Opacity</span>
                <input
                  type="range"
                  className="wfm-page-settings__slider"
                  min={0}
                  max={1}
                  step={0.01}
                  value={solid.opacity}
                  aria-label="Page background opacity"
                  onChange={(event) => updateSolid({ opacity: Number(event.target.value) })}
                />
                <input
                  type="number"
                  className="wfm-field wfm-page-settings__opacity"
                  min={0}
                  max={1}
                  step={0.01}
                  value={solid.opacity}
                  aria-label="Page background opacity value"
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (Number.isFinite(value)) {
                      updateSolid({ opacity: Math.min(1, Math.max(0, value)) });
                    }
                  }}
                />
              </div>
            </>
          ) : (
            <div className="wfm-page-settings__row">
              <span className="wfm-page-settings__label">Background</span>
              <div className="wfm-page-settings__color">
                <span className="wfm-page-settings__note">
                  This page uses a {background.type} fill.
                </span>
                <button type="button" className="wfm-dialog__button" onClick={addBackground}>
                  Use solid
                </button>
              </div>
            </div>
          )}

          {boundCollection ? (
            <p className="wfm-page-settings__note">
              Dynamic template for the {boundCollection.name} collection.
            </p>
          ) : null}
          {needsSlug ? (
            <p className="wfm-page-settings__error">Dynamic pages need a :slug path.</p>
          ) : !canSave ? (
            <p className="wfm-page-settings__error">Name and path are required.</p>
          ) : null}
        </div>

        <div className="wfm-dialog__footer">
          <button type="button" className="wfm-dialog__button" onClick={closePageSettings}>
            Cancel
          </button>
          <button
            type="button"
            className="wfm-dialog__button is-primary"
            disabled={!canSave}
            onClick={handleSave}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
