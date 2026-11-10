/**
 * Settings view: site-wide options consumed by Preview and the publish adapter.
 * Edits go through the project store so undo and autosave cover them.
 */

import type { Asset } from "@webfm/model";
import { createId, type RedirectRule } from "@webfm/model";
import {
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { useProjectStore } from "../../state/project-store";
import "./SettingsView.css";

interface CommitFieldProps {
  value: string;
  onCommit(value: string): void;
  ariaLabel: string;
  placeholder?: string;
  textarea?: boolean;
}

/** A text/textarea field that commits on blur or Enter and cancels on Escape. */
function CommitField({
  value,
  onCommit,
  ariaLabel,
  placeholder,
  textarea = false,
}: CommitFieldProps) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  const cancelled = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);

  const handleFocus = (): void => {
    focused.current = true;
  };
  const handleChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void => {
    setDraft(event.target.value);
  };
  const handleBlur = (): void => {
    focused.current = false;
    if (cancelled.current) {
      cancelled.current = false;
      setDraft(value);
      return;
    }
    if (draft !== value) onCommit(draft);
  };
  const handleKeyDown = (
    event: ReactKeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
  ): void => {
    if (event.key === "Escape") {
      cancelled.current = true;
      event.currentTarget.blur();
    } else if (event.key === "Enter" && !textarea) {
      event.currentTarget.blur();
    }
  };

  if (textarea) {
    return (
      <textarea
        className="wfm-settings__input wfm-settings__textarea"
        value={draft}
        aria-label={ariaLabel}
        placeholder={placeholder}
        spellCheck={false}
        onFocus={handleFocus}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
      />
    );
  }

  return (
    <input
      type="text"
      className="wfm-settings__input"
      value={draft}
      aria-label={ariaLabel}
      placeholder={placeholder}
      spellCheck={false}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
    />
  );
}

export function SettingsView() {
  const project = useProjectStore((state) => state.project);
  const updateSiteSettings = useProjectStore((state) => state.updateSiteSettings);
  if (!project) return null;

  const settings = project.siteSettings;
  const images = project.assets.filter((asset: Asset) =>
    asset.mimeType.startsWith("image/"),
  );
  const redirects = settings.redirects ?? [];
  const updateRedirect = (id: string, patch: Partial<RedirectRule>): void => {
    updateSiteSettings({
      redirects: redirects.map((rule) =>
        rule.id === id ? { ...rule, ...patch } : rule,
      ),
    });
  };

  return (
    <div className="wfm-settings">
      <div className="wfm-settings__content">
        <header className="wfm-settings__header">
          <h1>Settings</h1>
          <p>Site-wide options used by Preview and published pages.</p>
        </header>

        <section className="wfm-settings__section" aria-label="Site">
          <h2>Site</h2>
          <label className="wfm-settings__field">
            <span>Title</span>
            <CommitField
              value={settings.title}
              onCommit={(title) => updateSiteSettings({ title })}
              ariaLabel="Site title"
              placeholder={project.name}
            />
          </label>
          <label className="wfm-settings__field">
            <span>Description</span>
            <CommitField
              textarea
              value={settings.description}
              onCommit={(description) => updateSiteSettings({ description })}
              ariaLabel="Site description"
              placeholder="A short description for search and social previews."
            />
          </label>
          <label className="wfm-settings__field">
            <span>Site URL</span>
            <CommitField
              value={settings.siteUrl}
              onCommit={(siteUrl) => updateSiteSettings({ siteUrl })}
              ariaLabel="Site URL"
              placeholder="https://example.com"
            />
          </label>
        </section>

        <section className="wfm-settings__section" aria-label="Branding">
          <h2>Branding</h2>
          <label className="wfm-settings__field">
            <span>Favicon</span>
            <select
              className="wfm-settings__input wfm-settings__select"
              value={settings.faviconAssetId ?? ""}
              aria-label="Favicon"
              onChange={(event) =>
                updateSiteSettings({ faviconAssetId: event.target.value || null })
              }
            >
              <option value="">None</option>
              {images.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.name}
                </option>
              ))}
            </select>
          </label>
          <label className="wfm-settings__field">
            <span>Social image</span>
            <select
              className="wfm-settings__input wfm-settings__select"
              value={settings.ogImageAssetId ?? ""}
              aria-label="Social image"
              onChange={(event) =>
                updateSiteSettings({ ogImageAssetId: event.target.value || null })
              }
            >
              <option value="">None</option>
              {images.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.name}
                </option>
              ))}
            </select>
          </label>
          <p className="wfm-settings__note">
            Social images publish with an absolute URL when a site URL is set. Upload
            images in Assets first.
          </p>
        </section>

        <section className="wfm-settings__section" aria-label="Custom code">
          <h2>Custom code</h2>
          <label className="wfm-settings__field">
            <span>Head</span>
            <CommitField
              textarea
              value={settings.customHeadCode ?? ""}
              onCommit={(customHeadCode) => updateSiteSettings({ customHeadCode })}
              ariaLabel="Custom head code"
              placeholder="<meta name=&quot;theme-color&quot; content=&quot;#111111&quot;>"
            />
          </label>
          <label className="wfm-settings__field">
            <span>Body</span>
            <CommitField
              textarea
              value={settings.customBodyCode ?? ""}
              onCommit={(customBodyCode) => updateSiteSettings({ customBodyCode })}
              ariaLabel="Custom body code"
              placeholder="<script>...</script>"
            />
          </label>
          <p className="wfm-settings__note">
            Raw HTML is added to every published page. Only enter code you trust.
          </p>
        </section>

        <section className="wfm-settings__section" aria-label="Robots">
          <h2>Robots</h2>
          <label className="wfm-settings__field">
            <span>robots.txt</span>
            <CommitField
              textarea
              value={settings.robotsTxt ?? ""}
              onCommit={(robotsTxt) => updateSiteSettings({ robotsTxt })}
              ariaLabel="Robots txt"
              placeholder={"User-agent: *\nAllow: /"}
            />
          </label>
          <p className="wfm-settings__note">
            Written to the published site root when non-empty.
          </p>
        </section>

        <section className="wfm-settings__section" aria-label="Redirects">
          <h2>Redirects</h2>
          {redirects.map((rule) => (
            <div className="wfm-settings__redirect" key={rule.id}>
              <label className="wfm-settings__field">
                <span>From</span>
                <CommitField
                  value={rule.from}
                  onCommit={(from) => updateRedirect(rule.id, { from })}
                  ariaLabel="Redirect from"
                  placeholder="/old-page"
                />
              </label>
              <label className="wfm-settings__field">
                <span>To</span>
                <CommitField
                  value={rule.to}
                  onCommit={(to) => updateRedirect(rule.id, { to })}
                  ariaLabel="Redirect to"
                  placeholder="/new-page"
                />
              </label>
              <button
                type="button"
                className="wfm-settings__redirect-remove"
                onClick={() =>
                  updateSiteSettings({
                    redirects: redirects.filter((candidate) => candidate.id !== rule.id),
                  })
                }
              >
                Remove
              </button>
            </div>
          ))}
          <button
            type="button"
            className="wfm-settings__redirect-add"
            onClick={() =>
              updateSiteSettings({
                redirects: [...redirects, { id: createId("redirect"), from: "", to: "" }],
              })
            }
          >
            Add redirect
          </button>
          <p className="wfm-settings__note">
            The static exporter writes a meta-refresh page for each complete rule; a real
            page at the same path wins.
          </p>
        </section>
      </div>
    </div>
  );
}
