# Fonts

Status: built and verified end to end (2026-11-09) in the editor, Preview and a
served static artifact.

## Model

```ts
Project.fonts: FontAsset[]

interface FontAsset {
  id: string;
  name: string;                 // display name, usually the uploaded filename
  family: string;               // CSS font-family used by text props
  assetId: AssetId;             // the uploaded font file
  weight: number;               // 1..1000, default 400
  style: "normal" | "italic";
  format: "woff2" | "woff" | "truetype" | "opentype";
}
```

- Font files use the existing asset upload endpoint; a registered font merely
  points at that asset. The static exporter therefore copies the file with the
  other assets.
- `fontFamilyFromFilename` derives "Acme-Sans_Bold.woff2" -> "Acme Sans Bold";
  `fontFormatFromFilename` maps woff2/woff/ttf/otf to the @font-face format.
- Multiple files may share a family (different weights and styles). Removing a
  font does not rewrite text that already uses its family.

## Editor loading

- `ensureProjectFonts(project)` still loads Google families on demand and now
  also injects/updates one `<style data-wfm-custom-fonts>` element containing
  every resolvable project font as an `@font-face` rule.
- Editor asset URLs are used directly, so the canvas and pickers render the
  uploaded file without a publish step.
- A blocked or missing DOM head never breaks editing; the style injection is
  wrapped.

## Preview and publish

- `customFontFaceCss(project, resolveAssetUrl)` is the one helper behind the
  editor, Preview and the static exporter.
- Preview prepends it to the publish-mode CSS inside the overlay.
- The static exporter emits it once at the top of the shared `styles.css` using
  the resolved published asset URLs (`assets/<id>-<name>`); `@font-face` is not
  duplicated per page.
- Text props keep plain family strings, so the renderer and publish CSS need no
  project-font lookup beyond the face block.

## Pickers

- The curated Google/system catalog is unchanged. Both the Typography font
  select and the text-style editor gain a Custom optgroup populated from
  `customFontOptions(project)` (one entry per family).
- Custom families are treated as known for the selected layer so the select
  does not show a duplicate "unknown family" option.

## Limits in this slice

- No font subsetting, variable-font axis selection, or automatic fallback
  registration.
- One file per weight/style; italics and weights must be uploaded separately.
- Renaming a family does not rewrite text layers or saved text styles that use
  the old family.
- Removing a font leaves existing family strings in place; they fall back to the
  browser default.
- The project format has no per-font licensing metadata.

## Verification log

- Model: registration/validation/defaults, family and format derivation, update,
  removal and legacy normalization are covered by unit tests.
- Renderer: `@font-face` emission, skipped missing assets and one-option-per-
  family picker options are covered by unit tests.
- Editor: after uploading a real WOFF2 through the API and applying its family
  to a text layer, `document.fonts.check` reported the family loaded, the
  injected @font-face contained the asset URL, and the layer's computed
  font-family was the custom family.
- Preview: the overlay carried the @font-face rule and the layer resolved the
  custom family.
- Publish: `styles.css` contained the @font-face with the published asset URL
  and the WOFF2 file was copied into `assets/`.
- UI: the Assets Fonts section listed the uploaded family with its weight, style
  and Aa preview; the Typography and text-style font selects both showed a
  Custom optgroup with the family selected.
