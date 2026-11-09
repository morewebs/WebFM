/**
 * CMS workspace sidebar.
 *
 * Framer's CMS view keeps its collections in the left panel: a "Collections"
 * header with a + control, then one row per collection showing the item count.
 * Selecting a row switches the collection shown in the CMS table. When the
 * workspace opens with no selection, the first collection becomes active; an
 * empty project shows the empty state.
 */

import { useEffect, useRef, useState } from "react";
import { useProjectStore } from "../../state/project-store";
import { Icon } from "../icons";
import { useUIStore } from "../ui-store";
import "./CmsView.css";

export function CmsSidebar() {
  const project = useProjectStore((state) => state.project);
  const addCollection = useProjectStore((state) => state.addCollection);
  const activeCollectionId = useUIStore((state) => state.activeCollectionId);
  const setActiveCollection = useUIStore((state) => state.setActiveCollection);

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const collections = project?.collections ?? [];

  useEffect(() => {
    if (collections.length === 0) {
      if (activeCollectionId !== null) setActiveCollection(null);
      return;
    }
    if (
      activeCollectionId === null ||
      !collections.some((collection) => collection.id === activeCollectionId)
    ) {
      const first = collections[0];
      if (first) setActiveCollection(first.id);
    }
  }, [activeCollectionId, collections, setActiveCollection]);

  useEffect(() => {
    if (creating) inputRef.current?.focus();
  }, [creating]);

  const create = (): void => {
    const trimmed = name.trim();
    if (trimmed.length === 0) return;
    const id = addCollection(trimmed);
    if (id !== null) {
      setActiveCollection(id);
      setName("");
      setCreating(false);
    }
  };

  return (
    <div className="wfm-cms-sidebar">
      <div className="wfm-panel-section__header wfm-cms-sidebar__header">
        <span>Collections</span>
        <button
          type="button"
          className="wfm-panel-add"
          title="New collection"
          aria-label="New collection"
          onClick={() => setCreating((open) => !open)}
        >
          <Icon name="plus" size={14} />
        </button>
      </div>

      {creating ? (
        <form
          className="wfm-cms-sidebar__form"
          onSubmit={(event) => {
            event.preventDefault();
            create();
          }}
        >
          <input
            ref={inputRef}
            className="wfm-field"
            value={name}
            placeholder="Collection name"
            aria-label="Collection name"
            spellCheck={false}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.preventDefault();
              setName("");
              setCreating(false);
            }}
          />
          <button type="submit" className="wfm-cms__button" disabled={name.trim().length === 0}>
            Create
          </button>
        </form>
      ) : null}

      <div className="wfm-cms-sidebar__rows" role="listbox" aria-label="Collections">
        {collections.map((collection) => {
          const isActive = collection.id === activeCollectionId;
          const count = collection.items.length;
          return (
            <button
              key={collection.id}
              type="button"
              role="option"
              aria-selected={isActive}
              className={`wfm-list-row wfm-cms-sidebar__row${isActive ? " is-selected" : ""}`}
              onClick={() => setActiveCollection(collection.id)}
            >
              <span className="wfm-list-row__name">{collection.name}</span>
              <span className="wfm-cms-sidebar__count">
                {count} {count === 1 ? "item" : "items"}
              </span>
            </button>
          );
        })}
      </div>

      {collections.length === 0 ? <p className="wfm-empty">No collections yet.</p> : null}
    </div>
  );
}
