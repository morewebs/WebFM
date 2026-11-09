/**
 * CMS workspace.
 *
 * The Framer CMS view in this build: the collection header (inline rename,
 * item count, create dynamic page, delete), a field list with inline
 * name/type/options editing, and a scrollable table of items. Each cell writes
 * through the project store; text-like cells commit on blur or Enter and cancel
 * on Escape, so undo coalesces one value edit into one history entry.
 *
 * Clicking a row records the previewed item in the UI store. The canvas and
 * preview pass that id to the renderer, which resolves bindings on dynamic
 * pages.
 */

import type {
  Asset,
  Collection,
  CollectionField,
  CollectionFieldType,
  CollectionItem,
  CollectionValue,
} from "@webfm/model";
import { useEffect, useRef, useState } from "react";
import { useProjectStore } from "../../state/project-store";
import { Icon } from "../icons";
import { useUIStore } from "../ui-store";
import "./CmsView.css";

const FIELD_TYPES: ReadonlyArray<{ value: CollectionFieldType; label: string }> = [
  { value: "text", label: "Text" },
  { value: "richText", label: "Rich text" },
  { value: "image", label: "Image" },
  { value: "number", label: "Number" },
  { value: "boolean", label: "Boolean" },
  { value: "date", label: "Date" },
  { value: "link", label: "Link" },
  { value: "color", label: "Color" },
  { value: "option", label: "Option" },
  { value: "reference", label: "Reference" },
];

function fieldTypeLabel(type: CollectionFieldType): string {
  return FIELD_TYPES.find((entry) => entry.value === type)?.label ?? type;
}

/** The display title of a referenced item: its Title, then first text value. */
function referenceLabel(
  collections: Collection[],
  collectionId: string | undefined,
  itemId: string,
): string {
  const target = collectionId
    ? collections.find((candidate) => candidate.id === collectionId)
    : undefined;
  const item = target?.items.find((candidate) => candidate.id === itemId);
  if (!target || !item) return itemId;
  const title = target.fields.find((field) => field.name.toLowerCase() === "title");
  const titleValue = title ? item.values[title.id] : null;
  if (typeof titleValue === "string" && titleValue.trim().length > 0) return titleValue;
  const textField = target.fields.find(
    (field) =>
      (field.type === "text" || field.type === "richText") &&
      typeof item.values[field.id] === "string" &&
      String(item.values[field.id]).trim().length > 0,
  );
  return textField ? String(item.values[textField.id]) : itemId;
}

function parseOptions(text: string): string[] {
  return text
    .split(",")
    .map((option) => option.trim())
    .filter((option) => option.length > 0);
}

function textValue(value: CollectionValue | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

function colorValue(value: CollectionValue | undefined): string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : "#000000";
}

function dateValue(value: CollectionValue | undefined): string {
  return typeof value === "string" ? value.slice(0, 10) : "";
}

interface CommitInputProps {
  value: string;
  onCommit(value: string): void;
  className: string;
  ariaLabel: string;
  type?: "text" | "number" | "date" | "color";
  placeholder?: string;
}

/**
 * An input that keeps its own draft while focused and writes to the store only
 * on blur or Enter. Escape restores the store value.
 */
function CommitInput({
  value,
  onCommit,
  className,
  ariaLabel,
  type = "text",
  placeholder,
}: CommitInputProps) {
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef(false);

  useEffect(() => {
    if (inputRef.current !== document.activeElement) setDraft(value);
  }, [value]);

  const finish = (): void => {
    if (cancelRef.current) {
      cancelRef.current = false;
      setDraft(value);
      return;
    }
    if (draft !== value) onCommit(draft);
    else setDraft(value);
  };

  return (
    <input
      ref={inputRef}
      type={type}
      className={className}
      value={draft}
      placeholder={placeholder}
      aria-label={ariaLabel}
      spellCheck={false}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={finish}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          inputRef.current?.blur();
        } else if (event.key === "Escape") {
          event.preventDefault();
          cancelRef.current = true;
          setDraft(value);
          inputRef.current?.blur();
        }
      }}
    />
  );
}

interface CmsCellProps {
  collection: Collection;
  item: CollectionItem;
  field: CollectionField;
  assets: Asset[];
  collections: Collection[];
}

/** One item cell, dispatching on the field type. */
function CmsCell({ collection, item, field, assets, collections }: CmsCellProps) {
  const setCollectionItemValue = useProjectStore((state) => state.setCollectionItemValue);
  const raw = item.values[field.id];

  const commit = (value: CollectionValue): void => {
    setCollectionItemValue(collection.id, item.id, field.id, value);
  };

  if (field.type === "reference") {
    const value = typeof raw === "string" ? raw : "";
    const selected = value
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id.length > 0);
    const target = field.collectionId
      ? collections.find((candidate) => candidate.id === field.collectionId)
      : undefined;
    if (field.multiple === true) {
      return (
        <select
          className="wfm-cms__cell-select wfm-cms__cell-multi"
          multiple
          value={selected}
          aria-label={field.name}
          onChange={(event) => {
            const ids = [...event.target.selectedOptions].map((option) => option.value);
            commit(ids.length > 0 ? ids.join(",") : null);
          }}
        >
          {(target?.items ?? []).map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {referenceLabel(collections, field.collectionId, candidate.id)}
            </option>
          ))}
        </select>
      );
    }
    return (
      <select
        className="wfm-cms__cell-select"
        value={value}
        aria-label={field.name}
        onChange={(event) =>
          commit(event.target.value.length === 0 ? null : event.target.value)
        }
      >
        <option value="">None</option>
        {(target?.items ?? []).map((candidate) => (
          <option key={candidate.id} value={candidate.id}>
            {referenceLabel(collections, field.collectionId, candidate.id)}
          </option>
        ))}
      </select>
    );
  }

  if (field.type === "boolean") {
    const checked = raw === true;
    return (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={field.name}
        title={checked ? "Yes" : "No"}
        className={`wfm-cms__toggle${checked ? " is-on" : ""}`}
        onClick={() => commit(!checked)}
      >
        <span className="wfm-cms__toggle-knob" />
      </button>
    );
  }

  if (field.type === "option") {
    const value = typeof raw === "string" ? raw : "";
    return (
      <select
        className="wfm-cms__cell-select"
        value={value}
        aria-label={field.name}
        onChange={(event) =>
          commit(event.target.value.length === 0 ? null : event.target.value)
        }
      >
        <option value="">None</option>
        {(field.options ?? []).map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }

  if (field.type === "image") {
    const value = typeof raw === "string" ? raw : "";
    const asset = value ? assets.find((candidate) => candidate.id === value) : undefined;
    return (
      <div className="wfm-cms__image-cell">
        {asset ? <img className="wfm-cms__thumb" src={asset.url} alt="" /> : null}
        <select
          className="wfm-cms__cell-select"
          value={value}
          aria-label={field.name}
          onChange={(event) =>
            commit(event.target.value.length === 0 ? null : event.target.value)
          }
        >
          <option value="">None</option>
          {assets.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {candidate.name}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (field.type === "number") {
    return (
      <CommitInput
        type="number"
        value={typeof raw === "number" ? String(raw) : ""}
        className="wfm-cms__cell-input"
        ariaLabel={field.name}
        placeholder="0"
        onCommit={(text) => {
          if (text.trim().length === 0) {
            commit(null);
            return;
          }
          const parsed = Number(text);
          if (Number.isFinite(parsed)) commit(parsed);
        }}
      />
    );
  }

  if (field.type === "date") {
    return (
      <CommitInput
        type="date"
        value={dateValue(raw)}
        className="wfm-cms__cell-input"
        ariaLabel={field.name}
        onCommit={(text) => commit(text.length === 0 ? null : text)}
      />
    );
  }

  if (field.type === "color") {
    return (
      <CommitInput
        type="color"
        value={colorValue(raw)}
        className="wfm-cms__cell-color"
        ariaLabel={field.name}
        onCommit={(text) => commit(text)}
      />
    );
  }

  return (
    <CommitInput
      value={textValue(raw)}
      className="wfm-cms__cell-input"
      ariaLabel={field.name}
      onCommit={(text) => commit(text)}
    />
  );
}

export function CmsView() {
  const project = useProjectStore((state) => state.project);
  const addCollection = useProjectStore((state) => state.addCollection);
  const renameCollection = useProjectStore((state) => state.renameCollection);
  const removeCollection = useProjectStore((state) => state.removeCollection);
  const addCollectionField = useProjectStore((state) => state.addCollectionField);
  const updateCollectionField = useProjectStore((state) => state.updateCollectionField);
  const removeCollectionField = useProjectStore((state) => state.removeCollectionField);
  const addCollectionItem = useProjectStore((state) => state.addCollectionItem);
  const removeCollectionItem = useProjectStore((state) => state.removeCollectionItem);
  const addCollectionPage = useProjectStore((state) => state.addCollectionPage);

  const activeCollectionId = useUIStore((state) => state.activeCollectionId);
  const setActiveCollection = useUIStore((state) => state.setActiveCollection);
  const cmsItemId = useUIStore((state) => state.cmsItemId);
  const setCmsItemId = useUIStore((state) => state.setCmsItemId);
  const setMainView = useUIStore((state) => state.setMainView);

  const [newCollectionName, setNewCollectionName] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [fieldName, setFieldName] = useState("");
  const [fieldType, setFieldType] = useState<CollectionFieldType>("text");
  const [fieldOptions, setFieldOptions] = useState("");
  const [fieldReferenceCollectionId, setFieldReferenceCollectionId] = useState("");
  const [fieldReferenceMultiple, setFieldReferenceMultiple] = useState(false);

  const collections = project?.collections ?? [];
  const collection = collections.find((candidate) => candidate.id === activeCollectionId) ?? null;

  const reportError = (): void => {
    setActionError(useProjectStore.getState().error ?? "The edit could not be applied.");
  };

  if (!project) return null;

  if (!collection) {
    const trimmed = newCollectionName.trim();
    return (
      <div className="wfm-cms">
        <div className="wfm-cms__empty">
          <h2 className="wfm-cms__empty-title">Create a collection to get started</h2>
          <p className="wfm-cms__hint">Collections hold the content for dynamic pages.</p>
          <form
            className="wfm-cms__empty-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (trimmed.length === 0) return;
              const id = addCollection(trimmed);
              if (id !== null) {
                setActiveCollection(id);
                setNewCollectionName("");
                setActionError(null);
              } else {
                reportError();
              }
            }}
          >
            <input
              className="wfm-field"
              value={newCollectionName}
              placeholder="Collection name"
              aria-label="Collection name"
              spellCheck={false}
              onChange={(event) => setNewCollectionName(event.target.value)}
            />
            <button
              type="submit"
              className="wfm-cms__button is-primary"
              disabled={trimmed.length === 0}
            >
              Create collection
            </button>
          </form>
          {actionError ? <p className="wfm-cms__error">{actionError}</p> : null}
        </div>
      </div>
    );
  }

  const assets = project.assets.filter((asset) => asset.mimeType.startsWith("image/"));

  const rename = (name: string): void => {
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed === collection.name) return;
    renameCollection(collection.id, trimmed);
    if (useProjectStore.getState().error !== null) reportError();
    else setActionError(null);
  };

  const createPage = (): void => {
    const pageId = addCollectionPage(collection.id);
    if (pageId !== null) {
      setActionError(null);
      setMainView("canvas");
    } else {
      reportError();
    }
  };

  const deleteCollection = (): void => {
    if (!window.confirm(`Delete collection "${collection.name}"?`)) return;
    if (removeCollection(collection.id)) {
      setActiveCollection(null);
      setCmsItemId(null);
      setActionError(null);
    } else {
      reportError();
    }
  };

  const commitFieldName = (field: CollectionField, name: string): void => {
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed === field.name) return;
    if (!updateCollectionField(collection.id, field.id, { name: trimmed })) reportError();
    else setActionError(null);
  };

  const commitFieldType = (field: CollectionField, type: CollectionFieldType): void => {
    if (type === field.type) return;
    if (type === "reference") {
      const target =
        field.collectionId ??
        collections.find((candidate) => candidate.id !== collection.id)?.id ??
        collection.id;
      if (
        !updateCollectionField(collection.id, field.id, {
          type,
          referenceCollectionId: target,
        })
      ) {
        reportError();
      } else {
        setActionError(null);
      }
      return;
    }
    if (!updateCollectionField(collection.id, field.id, { type })) reportError();
    else setActionError(null);
  };

  const commitFieldReference = (
    field: CollectionField,
    referenceCollectionId: string,
  ): void => {
    if (!referenceCollectionId || referenceCollectionId === field.collectionId) return;
    if (
      !updateCollectionField(collection.id, field.id, { referenceCollectionId })
    ) {
      reportError();
    } else {
      setActionError(null);
    }
  };

  const commitFieldMultiple = (field: CollectionField, multiple: boolean): void => {
    if ((field.multiple === true) === multiple) return;
    if (!updateCollectionField(collection.id, field.id, { multiple })) reportError();
    else setActionError(null);
  };

  const commitFieldOptions = (field: CollectionField, text: string): void => {
    const options = parseOptions(text);
    const current = field.options ?? [];
    if (
      options.length === current.length &&
      options.every((option, index) => option === current[index])
    ) {
      return;
    }
    if (!updateCollectionField(collection.id, field.id, { options })) reportError();
    else setActionError(null);
  };

  const addField = (): void => {
    const name = fieldName.trim();
    if (name.length === 0) return;
    const options = fieldType === "option" ? parseOptions(fieldOptions) : undefined;
    const referenceCollectionId =
      fieldType === "reference" ? fieldReferenceCollectionId : undefined;
    if (fieldType === "reference" && !referenceCollectionId) {
      setActionError("Choose a collection for the reference.");
      return;
    }
    const multiple = fieldType === "reference" ? fieldReferenceMultiple : undefined;
    const id = addCollectionField(collection.id, {
      name,
      type: fieldType,
      ...(options === undefined ? {} : { options }),
      ...(referenceCollectionId === undefined ? {} : { referenceCollectionId }),
      ...(multiple === undefined ? {} : { multiple }),
    });
    if (id !== null) {
      setFieldName("");
      setFieldType("text");
      setFieldOptions("");
      setFieldReferenceCollectionId("");
      setFieldReferenceMultiple(false);
      setActionError(null);
    } else {
      reportError();
    }
  };

  const addItem = (): void => {
    const id = addCollectionItem(collection.id);
    if (id !== null) {
      setCmsItemId(id);
      setActionError(null);
    } else {
      reportError();
    }
  };

  const deleteItem = (itemId: string): void => {
    removeCollectionItem(collection.id, itemId);
    if (cmsItemId === itemId) setCmsItemId(null);
  };

  const itemCount = collection.items.length;

  return (
    <div className="wfm-cms">
      <header className="wfm-cms__header">
        <div className="wfm-cms__heading">
          <CommitInput
            value={collection.name}
            onCommit={rename}
            className="wfm-cms__title"
            ariaLabel="Collection name"
          />
          <span className="wfm-cms__meta">
            {itemCount} {itemCount === 1 ? "item" : "items"}
          </span>
        </div>
        <div className="wfm-cms__header-actions">
          <button
            type="button"
            className="wfm-cms__button is-primary"
            title="Create a dynamic page for this collection"
            onClick={createPage}
          >
            Create page
          </button>
          <button
            type="button"
            className="wfm-cms__button wfm-cms__button--danger"
            title="Delete collection"
            aria-label="Delete collection"
            onClick={deleteCollection}
          >
            <Icon name="trash" size={14} />
          </button>
        </div>
      </header>

      {actionError ? <div className="wfm-cms__error-bar">{actionError}</div> : null}

      <div className="wfm-cms__scroll">
        <section className="wfm-cms__section" aria-label="Fields">
          <div className="wfm-cms__section-head">
            <span>Fields</span>
            <span className="wfm-cms__hint">{collection.fields.length}</span>
          </div>

          <div className="wfm-cms__field-list">
            {collection.fields.length === 0 ? (
              <p className="wfm-cms__hint">No fields yet.</p>
            ) : null}
            {collection.fields.map((field) => (
              <div key={field.id} className="wfm-cms__field-row">
                <CommitInput
                  value={field.name}
                  onCommit={(name) => commitFieldName(field, name)}
                  className="wfm-cms__cell-input"
                  ariaLabel={`Field name ${field.name}`}
                />
                <select
                  className="wfm-cms__cell-select"
                  value={field.type}
                  aria-label={`Field type ${field.name}`}
                  onChange={(event) =>
                    commitFieldType(field, event.target.value as CollectionFieldType)
                  }
                >
                  {FIELD_TYPES.map((entry) => (
                    <option key={entry.value} value={entry.value}>
                      {entry.label}
                    </option>
                  ))}
                </select>
                {field.type === "option" ? (
                  <CommitInput
                    value={(field.options ?? []).join(", ")}
                    onCommit={(text) => commitFieldOptions(field, text)}
                    className="wfm-cms__cell-input"
                    ariaLabel={`Options for ${field.name}`}
                    placeholder="Option 1, Option 2"
                  />
                ) : field.type === "reference" ? (
                  <span className="wfm-cms__reference-field">
                    <select
                      className="wfm-cms__cell-select"
                      value={field.collectionId ?? ""}
                      aria-label={`Reference collection ${field.name}`}
                      onChange={(event) =>
                        commitFieldReference(field, event.target.value)
                      }
                    >
                      <option value="">Collection…</option>
                      {collections.map((candidate) => (
                        <option key={candidate.id} value={candidate.id}>
                          {candidate.name}
                        </option>
                      ))}
                    </select>
                    <label className="wfm-cms__check">
                      <input
                        type="checkbox"
                        checked={field.multiple === true}
                        aria-label={`Allow multiple items for ${field.name}`}
                        onChange={(event) =>
                          commitFieldMultiple(field, event.target.checked)
                        }
                      />
                      Multiple
                    </label>
                  </span>
                ) : (
                  <span className="wfm-cms__field-placeholder" />
                )}
                <button
                  type="button"
                  className="wfm-cms__row-delete"
                  title={`Delete ${field.name}`}
                  aria-label={`Delete field ${field.name}`}
                  onClick={() => removeCollectionField(collection.id, field.id)}
                >
                  <Icon name="trash" size={13} />
                </button>
              </div>
            ))}
          </div>

          <form
            className="wfm-cms__add-form"
            onSubmit={(event) => {
              event.preventDefault();
              addField();
            }}
          >
            <input
              className="wfm-field wfm-cms__add-name"
              value={fieldName}
              placeholder="Field name"
              aria-label="Field name"
              spellCheck={false}
              onChange={(event) => setFieldName(event.target.value)}
            />
            <select
              className="wfm-select wfm-cms__add-type"
              value={fieldType}
              aria-label="Field type"
              onChange={(event) => setFieldType(event.target.value as CollectionFieldType)}
            >
              {FIELD_TYPES.map((entry) => (
                <option key={entry.value} value={entry.value}>
                  {entry.label}
                </option>
              ))}
            </select>
            {fieldType === "option" ? (
              <input
                className="wfm-field wfm-cms__add-options"
                value={fieldOptions}
                placeholder="Option 1, Option 2"
                aria-label="Field options"
                spellCheck={false}
                onChange={(event) => setFieldOptions(event.target.value)}
              />
            ) : null}
            {fieldType === "reference" ? (
              <>
                <select
                  className="wfm-select wfm-cms__add-options"
                  value={fieldReferenceCollectionId}
                  aria-label="Reference collection"
                  onChange={(event) =>
                    setFieldReferenceCollectionId(event.target.value)
                  }
                >
                  <option value="">Collection…</option>
                  {collections.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.name}
                    </option>
                  ))}
                </select>
                <label className="wfm-cms__check">
                  <input
                    type="checkbox"
                    checked={fieldReferenceMultiple}
                    aria-label="Allow multiple referenced items"
                    onChange={(event) =>
                      setFieldReferenceMultiple(event.target.checked)
                    }
                  />
                  Multiple
                </label>
              </>
            ) : null}
            <button
              type="submit"
              className="wfm-cms__button"
              disabled={fieldName.trim().length === 0}
            >
              Add field
            </button>
          </form>
        </section>

        <section className="wfm-cms__section" aria-label="Items">
          <div className="wfm-cms__section-head">
            <span>Items</span>
            <button type="button" className="wfm-cms__button" onClick={addItem}>
              Add item
            </button>
          </div>

          <div className="wfm-cms__table-wrap">
            {collection.items.length === 0 ? (
              <p className="wfm-cms__hint wfm-cms__items-empty">No items yet.</p>
            ) : (
              <table className="wfm-cms__table">
                <thead>
                  <tr>
                    <th className="wfm-cms__index-col" aria-label="Row" />
                    {collection.fields.map((field) => (
                      <th key={field.id}>
                        <span className="wfm-cms__th-name">{field.name}</span>
                        <span className="wfm-cms__th-type">{fieldTypeLabel(field.type)}</span>
                      </th>
                    ))}
                    <th className="wfm-cms__actions-col" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {collection.items.map((item, index) => (
                    <tr
                      key={item.id}
                      className={`wfm-cms__item-row${cmsItemId === item.id ? " is-active" : ""}`}
                      onClick={() => setCmsItemId(item.id)}
                    >
                      <td className="wfm-cms__index-col">{index + 1}</td>
                      {collection.fields.map((field) => (
                        <td key={field.id}>
                          <CmsCell
                            collection={collection}
                            item={item}
                            field={field}
                            assets={assets}
                            collections={collections}
                          />
                        </td>
                      ))}
                      <td className="wfm-cms__actions-col">
                        <button
                          type="button"
                          className="wfm-cms__row-delete"
                          title="Delete item"
                          aria-label="Delete item"
                          onClick={(event) => {
                            event.stopPropagation();
                            deleteItem(item.id);
                          }}
                        >
                          <Icon name="trash" size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
