# Code components

Status: built and verified end to end (2026-11-09) in the editor, Preview and a
served static publish artifact.

## Authoring

Framer's workflow is the reference: **Assets → Code → Create Code File** opens a
code file that exports one React component. WebFM stores that file in the
project document and compiles it on save.

- A code file is a TSX module with one default (or single named) component
  export.
- It may call `addPropertyControls(Component, {...})` and use `ControlType`,
  imported from `"framer"`, exactly like Framer's code-component API.
- `Component.defaultProps` is honored for primitive values.
- The editor persists the parsed control descriptors and default props next to
  the source, so the inspector and the publisher never need to evaluate the
  module themselves.

## Document model

```ts
Project.codeComponents: CodeComponent[]

interface CodeComponent {
  id: CodeComponentId;
  name: string;
  source: string;                 // TSX module
  controls?: CodePropertyControl[]; // parsed addPropertyControls
  defaultProps?: Record<string, string | number | boolean>;
}

interface CodeComponentNode extends NodeBase<BoxProps> {
  type: "codeComponent";
  codeComponentId: CodeComponentId;
  propertyValues: Record<string, string | number | boolean>;
}
```

A code-component layer owns position, size and box styles like any frame; the
component owns its inner content. Deleting a definition that still has layers is
refused, and deleting the layer is the way to detach it.

## Compilation and evaluation

- `POST /api/code/compile` takes `{ source }` and runs esbuild with
  `loader: "tsx"`, `jsx: "automatic"`, `format: "cjs"`, `target: "es2020"`.
  Success is `{ ok: true, code }`; syntax errors are
  `{ ok: false, errors: [{ message, line?, column? }] }`.
- The editor evaluates the CommonJS output with
  `new Function("require", "module", "exports", code)`.
- `require` supports exactly:
  - `react` → the editor's React
  - `react/jsx-runtime` → a small createElement-backed shim
  - `framer` → `addPropertyControls` and `ControlType`
  - anything else fails with a readable error instead of a module-resolution
    trace.
- The registry caches compiled modules by source string for the session, so
  editing one file recompiles only that file and canvas remounts reuse the
  result.
- Only primitive default props and control defaults are persisted. Component,
  array, object and React-node defaults are deliberately dropped in this slice.

## Rendering

- The shared renderer draws the wrapper (`nodeClassName`, resolved box styles,
  `data-node-*` in the editor, scroll attributes) so selection, snapping,
  alignment, publish CSS and interactions treat a code layer like any other.
- Editor and Preview pass `RenderOptions.renderCodeComponent`, which returns the
  live React mount. Props resolve in this order: module `defaultProps`, then
  each control's `defaultValue`, then the layer's `propertyValues`.
- Static publish emits `<div data-wfm-code="<id>" data-wfm-code-props="<json>">`
  on the wrapper; the published runtime mounts the component into it. Compile
  errors and placeholders exist only in the editor and are never published.
- The published runtime is one self-contained esbuild IIFE (React included),
  emitted as `webfm-code.js` only when the project uses a code component.

## Property controls

| Framer `ControlType` | Inspector control | Value |
| --- | --- | --- |
| String (incl. `displayTextArea`) | text input / textarea | string |
| Number | number field (min/max/step) | number |
| Boolean | switch | boolean |
| Color | color input + hex | string |
| Enum | select (`optionTitles` or values) | string or number |
| Link | URL text input | string |
| Image / ResponsiveImage | URL text input in this slice | string |
| SegmentedEnum | select | string or number |

Array, Object, ComponentInstance, File, Padding, Border, BorderRadius, BoxShadow,
Font, etc. are ignored: no inspector row, no stored default. They can be added
later without changing the document format.

## Security

Code components are executable code by design. In the editor they run with the
editor page's privileges, and when published they run with the site's
privileges. There is no sandbox, no capability restriction and no signature
check. Only open and run projects you trust. The server compiles but never
executes component code.

## Limits in this slice

- Imports are limited to `react` and `framer` (plus the JSX runtime). There is no
  `framer-motion`, no npm package import and no network module resolution.
- No code overrides, shared/versioned code URLs, or component-instance children.
- Auto-sizing is whatever the layer's sizing mode provides; Framer's
  `ControlType.ComponentInstance` outlet is not built.
- A definition's parsed controls/defaults refresh when the code file is saved;
  editing the source outside the UI leaves stale metadata until the next save.
- Placeholder UI while compiling is editor-only and intentionally plain.

## Verification log

- Model: create/rename/update/insert/property/delete operations and legacy
  document normalization covered by unit tests.
- Compiler: the live endpoint compiles TSX to CommonJS; invalid source returns
  readable errors.
- Editor canvas: a seeded 320x200 code layer rendered its default text with the
  expected box, wrapper data attributes and no console errors.
- Preview: the same layer rendered inside the preview overlay in publish-mode
  styling with the live React instance.
- Publish: the static adapter emitted `webfm-code.js`; the served artifact's
  wrapper carried `data-wfm-code`/`data-wfm-code-props` and the runtime mounted
  the component's "WebFM Code" content with no console errors.
- UI: Assets -> Code -> Create Code File opened the editor, compiled the
  default source and rendered the live preview; Save persisted the file and its
  parsed controls; the Assets card inserted a 320x200 layer; the inspector Text
  control updated the canvas and Reset restored the default, with no console
  errors.
