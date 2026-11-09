/**
 * Page settings modal, opened from the Pages context menu. Name, path, CMS
 * binding and any background fill are edited locally and committed as one
 * history entry.
 */
import {
  type CollectionId,
  type Fill,
  type InteractionDirection,
  type InteractionEasing,
  type PageTransition,
  updatePage,
} from "@webfm/model";
import { type ReactElement, useEffect, useState } from "react";
import { useProjectStore } from "../../state/project-store";
import { Icon } from "../icons";
import { FillRow } from "../panels/PropertiesPanel";
import { useUIStore } from "../ui-store";
import "./PageSettingsDialog.css";

function pageSlug(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "page"
  );
}

const PAGE_TRANSITION_DIRECTIONS: ReadonlyArray<{
  value: InteractionDirection;
  label: string;
}> = [
  { value: "up", label: "Up" },
  { value: "down", label: "Down" },
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
];

const PAGE_TRANSITION_EASINGS: ReadonlyArray<{
  value: InteractionEasing;
  label: string;
}> = [
  { value: "ease", label: "Ease" },
  { value: "linear", label: "Linear" },
  { value: "ease-in", label: "Ease In" },
  { value: "ease-out", label: "Ease Out" },
  { value: "ease-in-out", label: "Ease In Out" },
  { value: "cubic-bezier", label: "Custom" },
];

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
  const [headCode, setHeadCode] = useState(page?.customHeadCode ?? "");
  const [bodyCode, setBodyCode] = useState(page?.customBodyCode ?? "");
  const [transition, setTransition] = useState<PageTransition | null>(
    page?.transition ?? null,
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
    setHeadCode(page.customHeadCode ?? "");
    setBodyCode(page.customBodyCode ?? "");
    setTransition(page.transition ?? null);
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

  const boundCollection = collectionId
    ? (project?.collections.find((candidate) => candidate.id === collectionId) ?? null)
    : null;
  const needsSlug = collectionId !== null && !path.includes(":slug");
  const canSave = name.trim().length > 0 && path.trim().length > 0 && !needsSlug;

  const handleSave = (): void => {
    if (!canSave) return;
    applyRecipe("Update page settings", (draft) => {
      updatePage(draft, {
        pageId: page.id,
        name: name.trim(),
        path: path.trim(),
        background,
        collectionId,
        customHeadCode: headCode,
        customBodyCode: bodyCode,
        transition,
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

          <FillRow
            fill={background}
            onSet={setBackground}
            onClear={() => setBackground(null)}
            label="Background"
            ariaLabel="Page background"
            assets={project?.assets ?? []}
            resolveAssetUrl={(assetId) =>
              project?.assets.find((asset) => asset.id === assetId)?.url ?? null
            }
          />

          <label className="wfm-page-settings__row wfm-page-settings__row--stack">
            <span className="wfm-page-settings__label">Head code</span>
            <textarea
              className="wfm-page-settings__textarea"
              value={headCode}
              aria-label="Page head code"
              placeholder="HTML added to the page head"
              spellCheck={false}
              onChange={(event) => setHeadCode(event.target.value)}
            />
          </label>

          <label className="wfm-page-settings__row wfm-page-settings__row--stack">
            <span className="wfm-page-settings__label">Body code</span>
            <textarea
              className="wfm-page-settings__textarea"
              value={bodyCode}
              aria-label="Page body code"
              placeholder="HTML added before the page body closes"
              spellCheck={false}
              onChange={(event) => setBodyCode(event.target.value)}
            />
          </label>

          <div className="wfm-page-settings__row">
            <span className="wfm-page-settings__label">Transition</span>
            <select
              className="wfm-select wfm-page-settings__input"
              value={transition?.effect ?? "none"}
              aria-label="Page transition"
              onChange={(event) => {
                const value = event.target.value;
                if (value === "none") {
                  setTransition(null);
                  return;
                }
                setTransition({
                  effect: value as PageTransition["effect"],
                  direction: transition?.direction ?? "down",
                  duration: transition?.duration ?? 500,
                  easing: transition?.easing ?? "ease",
                  customEasing: transition?.customEasing ?? null,
                });
              }}
            >
              <option value="none">None</option>
              <option value="fade">Fade</option>
              <option value="slide">Slide</option>
            </select>
          </div>

          {transition ? (
            <>
              {transition.effect === "slide" ? (
                <div className="wfm-page-settings__row">
                  <span className="wfm-page-settings__label">Direction</span>
                  <select
                    className="wfm-select wfm-page-settings__input"
                    value={transition.direction}
                    aria-label="Page transition direction"
                    onChange={(event) =>
                      setTransition({
                        ...transition,
                        direction: event.target.value as InteractionDirection,
                      })
                    }
                  >
                    {PAGE_TRANSITION_DIRECTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div className="wfm-page-settings__row">
                <span className="wfm-page-settings__label">Duration</span>
                <input
                  type="number"
                  className="wfm-field wfm-page-settings__input"
                  min={0}
                  max={10000}
                  step={50}
                  value={transition.duration}
                  aria-label="Page transition duration"
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (!Number.isFinite(value)) return;
                    setTransition({
                      ...transition,
                      duration: Math.min(10000, Math.max(0, Math.round(value))),
                    });
                  }}
                />
                <span className="wfm-pp__unit">ms</span>
              </div>

              <div className="wfm-page-settings__row">
                <span className="wfm-page-settings__label">Easing</span>
                <select
                  className="wfm-select wfm-page-settings__input"
                  value={transition.easing}
                  aria-label="Page transition easing"
                  onChange={(event) => {
                    const easing = event.target.value as InteractionEasing;
                    setTransition({
                      ...transition,
                      easing,
                      customEasing:
                        easing === "cubic-bezier"
                          ? (transition.customEasing ?? [0.4, 0, 0.2, 1])
                          : transition.customEasing,
                    });
                  }}
                >
                  {PAGE_TRANSITION_EASINGS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : null}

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
