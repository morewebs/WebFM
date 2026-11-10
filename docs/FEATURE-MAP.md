# Feature map — WebFM vs Framer 3.0

Verified against the live Framer editor (2026-11-06/07, Free plan scratch
project) and the official docs. `Done` means built and browser-verified;
`Partial` means the core exists but a Framer user will find gaps; `Missing`
means absent; `Reserved` means deliberately left for the user; `Out` means
outside this project's scope.

## Summary

- **Done:** editor shell, pages, Frame/Stack/Text/Image, canvas select/move/
  resize, text editing, layers, grouping/wrapping, core Style panel with
  solid/gradient/image fills, color styles, text styles, positioning modes,
  overflow X/Y/scroll, viewport sizing, min/max fields,
  rectangle/rounded/oval/polygon/star tools, Google Fonts plus uploaded custom
  fonts, rulers, guides and
  smart-guide snapping, responsive breakpoints,
  components/instances/variants/property controls, instance style overrides,
  code components with a live code editor and publish runtime,
  CMS collections/fields/items, reference fields, dynamic pages and text/image
  bindings,
  Appear/Hover/Tap/Press/Drag/Loop effects, scroll effects,
  alignment, context menus, preview, static publish.
- **Partial:** Pages, Layers, Assets, Style, Components, Interactions, menus,
  shortcuts, publishing.
- **Missing (editor-level):** polygon/star/pen and vector editing, grid
  overlay, marquee selection, visual effects, code components, CMS,
  localization, analytics, settings, code overrides, comments/collaboration,
  branching, Figma import, versioned publishing.
- **Reserved:** the Agent panel and all AI actions.
- **Out:** hosting, accounts/cloud deployment (deferred), and Framer's cloud
  marketplace/community.

## Views and shell

| Feature | Status | Notes |
| --- | --- | --- |
| Canvas view | Done | Framer 3.0 geometry, dark tokens, extracted font/SVGs. |
| Five-view switcher (Canvas/CMS/Localization/Analytics/Settings) | Partial | Canvas, CMS and Settings are live (Alt+1/Alt+2/Alt+5); Localization and Analytics are disabled. |
| Top bar tools (Insert, Layout, Text, Vector) | Partial | Insert menu, layout flyout, text and vector placeholders; the shape flyout has Rectangle (R), Rounded (U), Oval (O), Polygon and Star. Missing pen/link/scale tools. |
| Project name + branch | Partial | Branch pill is visual only; project version history lives in File → Version history; branching is missing. |
| Preview button | Done | Overlay with breakpoint selector; missing fullscreen/highlights/inspect/responsive toggles. |
| Publish button | Partial | Static export dialog; no versions/staging/domains/SEO/custom code. |
| Invite / collaboration | Out | Single-user local build. |
| Bottom toolbar | Partial | Select/hand/zoom/theme; comments and theme actions disabled, no fast zoom/nudge amount. |
| Agent panel/tab | Reserved | Visible with a not-in-this-build notice. |

## Panels

| Feature | Status | Notes |
| --- | --- | --- |
| Pages: add/switch/rename/search | Done | |
| Pages: Design Pages | Done | The Design section + adds an editor-only page that stays out of the published site; design rows share rename, duplicate and delete. Verified. |
| Pages: page settings/templates/CMS pages/duplicate/delete | Partial | Right-click a page for Page settings, Rename, Duplicate and Delete. Page settings edits name, path, any background fill (solid, gradient or image), page head/body code and an optional CMS collection; any page can become a dynamic template, whose path must contain :slug. Duplicates deep-copy content with fresh node, effect and guide ids and unique names/paths. The last page cannot be deleted. Page templates live in Assets: save the active page and add pages from it with fresh node ids. |
| Layers: tree, expand, rename, hide/lock, drag, context menu | Done | |
| Layers: grouping/ungrouping, wrap/unwrap frame or stack | Done | Group/ungroup, Add frame/Add stack, Remove wrapper; shortcuts and context menu verified. |
| Layers: multi-select drag, range select | Done | Shift-click selects a contiguous range, selection auto-expands/scrolls, and dragging any selected row moves the whole top-level selection in order. |
| Layers: alphabetical sort | Done | Empty-canvas context menu. |
| Assets: image upload/list/insert | Done | |
| Assets: components | Done | Cards with variant/instance counts and edit. |
| Assets: colors | Done | Colors section: create (links the source layer), inline rename/recolor/opacity, delete, usage counts; click to apply to the selection. Saved styles also appear in the Fill and Typography editors with linked badges and Detach. Verified. |
| Assets: text styles | Done | Text styles section: create from the selection, inline editor for every typography field, "Aa" preview, usage counts, click to apply to selected text layers, hover Edit/Delete. Editing propagates along the breakpoint cascade; manual typography edits detach. Verified. |
| Assets: vectors, code overrides | Missing | |
| Assets: folders/templates | Partial | One flat folder level: create, prompt rename, delete, filter and per-asset folder selects; uploads go into the active folder. A Templates section saves the active page, adds a page from a template, renames and deletes templates. Nested folders are missing. |
| Style panel | Partial | See Styling. |
| Agent | Reserved | |

## Canvas

| Feature | Status | Notes |
| --- | --- | --- |
| Pan/zoom, breakpoint bar, page root | Done | Wheel pans, Cmd/Ctrl+wheel zooms around the pointer, Cmd/Ctrl +/- zooms around the centre; Zoom to fit sizes and centres the page in the viewport. |
| Select/hover/move/resize/nudge | Done | Selection chrome matches Framer 3.0: 1px accent edges drawn inside the bounds, one 9px round handle at the bottom-right for a single layer, one bounding box for a multi-selection, and a full-accent 1px hover outline. |
| Clipboard | Done | Cmd/Ctrl+C and V copy/paste layers with fresh ids (one clipboard shared with the context menu); Cmd/Ctrl+A selects every unlocked top-level layer; Cmd/Ctrl+L and Cmd/Ctrl+; toggle lock and visibility. |
| Text editing (plain text) | Partial | The Text tool starts an empty layer with a caret; the box grows as you type and the layer beneath is hidden while editing. Enter adds a hard line break, Escape commits, and an empty layer is discarded on exit; double-click enters editing and selects the word under the pointer (Enter on a selected text does nothing, as measured in Framer). No rich text spans, links, lists or paragraph spacing. |
| Draw tools: frame, stack, grid, oval, text, image | Done | |
| Shape tools: rectangle, rounded, polygon, star | Partial | Rectangle (R), Rounded (U), Oval (O), Polygon and Star work; pen/vector editing missing. |
| Pen/path/vector editing | Missing | |
| Rotation, scale tool, link tool, sample color | Partial | Rotate is in the Styles + menu with a degree field. Scale, link and sample-color tools are missing. |
| Rulers, guides and smart-guide snapping | Done | Drag from a ruler to create, drag a guide to move, drag it off the page to delete; nodes snap to parent/sibling/page/guide edges and centers (4px screen threshold, Alt bypasses). Verified. |
| Grid overlay | Partial | A 12-column layout grid (20px gutters, 40px margins) toggles from the bottom toolbar and draws over the page in the editor only. No column/gutter settings, per-breakpoint grids or Preview/publish rendering. |
| Marquee/lasso selection | Partial | Marquee drag on empty canvas selects intersecting top-level layers; Shift adds. No lasso. |
| Multi-selection transform | Done | One bounding box with four group resize corners and Shift aspect preservation, matching Framer's multi-selection chrome; group snapping to page/sibling/guide targets works. Framer exposes no non-corner edge handles for a multi-selection. |
| Component edit mode | Done | Basic bar, variant switching, back to page. Clicking, hovering, right-clicking or double-clicking anywhere inside an instance targets the instance. |
| Nested components | Done | Component create/insert accepts pages and component variants; Create Component is enabled inside a master and Assets cards insert into variants. Direct self-insertion is refused. |
| Positioning modes | Done | Relative/Absolute/Fixed/Sticky; fixed is absolute in the editor and fixed when published. |
| Constraints/auto-pin | Partial | Horizontal Left/Right/Left & Right/Center/Scale and vertical Top/Bottom/Top & Bottom/Center/Scale on direct children of free-layout frames; resizing the frame updates them in the same history entry. Verified. Group resize and stack/grid children are not auto-pinned. |
| Scroll containers | Done | Overflow auto/scroll containers consume plain wheel deltas in the editor while the pointer is over them; at their scroll limits the wheel pans the canvas. Preview and published pages use native scrolling. Verified. |
| Page templates | Done | Assets → Templates saves the active page; adding a template creates and activates a page with fresh node, effect and interaction ids, the saved background and a unique name/path. Rename and delete are supported. Verified. |
| Comments/cursor chat | Missing | |
| Preview inspect/highlights | Done | Inspect toggle in Preview emits node hooks, outlines and labels the hovered layer, and clicking selects it in the editor and closes Preview. |

## Styling

| Feature | Status | Notes |
| --- | --- | --- |
| Size fixed/relative/fill/fit content/viewport | Done | Viewport emits vw/vh; min/max fields added. Fit/Fill fields show the resolved rendered size, and typing a number fixes that axis. Edge resize handles fix only the axis they move. |
| Min/max sizing/constraints/aspect ratio | Partial | Min/max fields with clear; an Aspect field persists the width/height link, and inspector size edits and canvas resize handles keep the ratio. Constraints live in their own inspector section. |
| Layout none/stack/grid; direction/gap/padding/align/justify/wrap | Done | |
| Grid columns/rows/gaps | Done | |
| Fill solid | Done | |
| Fill gradient / image | Done | Fill type selector, gradient stops, image asset upload/select, fit and focal position. |
| Color picker opacity/gradients/stops | Partial | Native color + hex for solid only. |
| Color styles (saved swatches) | Done | Project color styles link solid fills and text colors. Style edits propagate to every usage across pages and component variants along the breakpoint cascade; manual color edits detach. Values stay denormalized so publish CSS needs no lookup. No-op apply/edit adds no history. Verified. |
| Border width/color/style | Done | Per-side overrides from the Border Sides selector; unset sides inherit the base border. Instance overrides carry them. Verified. |
| Radius corners | Done | |
| Shadow list | Done | Add/remove basic. |
| Opacity/blend modes | Done | Opacity control and 16 CSS blend modes are selectable from the Styles + menu; the shared renderer emits mix-blend-mode in inline editor styles and publish CSS. |
| Visual effects (blur, backdrop, etc.) | Done | Blur and Backdrop blur (0-200px) are added from the Styles + menu and emitted as filter/backdrop-filter in editor and publish CSS. One of each per layer. |
| Overflow clip/hidden/visible/scroll + X/Y | Done | Per-axis selects and scroll added. |
| Typography: family/size/weight/line height/spacing/color/align/italic/underline/case | Done | Static font list. Auto line height resolves to 1.2 x the font size (19.2px at 16px), matching Framer's canvas. |
| Google Fonts/custom font picker | Done | Curated Google Fonts catalog works; uploaded WOFF2/WOFF/TTF/OTF files register as project families with weight/style, appear in a Custom optgroup in both pickers, and publish with @font-face. |
| Text styles | Done | Text style control at the top of Typography: "None"/saved styles, linked badge, Detach; style edits propagate across pages and component variants. Detaching at a breakpoint freezes the resolved typography. Rich-text spans remain missing. |
| Paragraph spacing/rich text | Partial | Paragraph spacing between blank-line paragraphs in Typography and text styles; no rich-text spans, lists or links. |
| Image fit/position/alt/replace | Done | Uploads record intrinsic width/height; the Image section has an Intrinsic size action, and asset insertion preserves the image aspect. Verified. |
| Cursor | Done | Dedicated Cursor section with a CSS keyword select (Auto, Default, Pointer, Text, Move, Grab, Grabbing, Crosshair, Not allowed); instance overrides and published CSS. |
| Code overrides | Missing | |
| User select | Done | Styles row with Auto/None/Text/All; instance overrides and published CSS. |
| Template section | Missing | Placeholder. |

## Components

| Feature | Status | Notes |
| --- | --- | --- |
| Create from layer, instances | Done | |
| Component edit mode | Done | |
| Variants add/switch/default | Done | |
| Property controls (text/color/number/boolean/visible/opacity) | Done | |
| Instance overrides for those properties | Done | Purple override state + reset. |
| Style overrides on instances | Done | Fill (including color-style links/swatches), border, radius, shadow, opacity/blend, overflow and effects in the instance Styles section; sparse per-breakpoint layers merge over the master; Overridden badge, active-breakpoint Reset and an Overrides selector that removes one property at a time. Color styles can be created/applied from an instance selection. Verified; published CSS uses disjoint breakpoint blocks. |
| Per-variant property defaults | Done | Sparse per-variant values resolve after instance overrides and before component-wide defaults; the component Properties section edits the active variant's default with a Variant badge and reset. |
| Nested components/slots | Partial | Nested creation and insertion are built. Frame slots are named in a component master; instances replace the slot defaults with per-instance content, matched by name across variants. Tree editing, slot styling and publish are built, and Layers supports dragging existing layers onto a slot row. Framer's slot property controls, Slot Connect tool and max-count are not. |
| Replace with / unlink / update badges | Done | Replace keeps size and position and clears property values. Detach replaces an instance with a frame containing the resolved variant and fresh child ids. Instances track the master signature and show a Master updated badge with Update. Verified. |
| Code components | Done | Assets -> Code section and code-file editor with live preview; server-side TSX compile; the primitive `addPropertyControls` subset in the inspector with override/reset; editor and Preview mounts; a self-contained `webfm-code.js` for static publish. Code overrides and arbitrary npm imports remain missing. |
| Component effects | Done | Variant-root and instance interactions merge onto the instance wrapper; their effects compose, and the instance supplies the first timing where both exist. Renderer tests cover hover composition. Verified. |

## Interactions

| Feature | Status | Notes |
| --- | --- | --- |
| Appear/Hover/Tap/Press/Drag/Loop with Fade/Slide/Scale, duration/delay/easing | Done | Effects with the same trigger compose (fade + slide + scale), and the first effect supplies the trigger timing; Loop runs infinite alternate and disables under reduced motion; Press/Drag use a dependency-free pointer runtime and mirrored Preview classes. |
| Press/drag effects | Done | `.wfm-pressed` / `.wfm-dragging` state classes toggled by a dependency-free pointer runtime; Preview mirrors it. Drag is a visual state, not drag-to-move. |
| Scroll effects | Partial | Scroll trigger with Fade/Slide/Scale, direction, duration, delay, easing and a Speed parallax offset; all scroll effects on a layer compose into one reveal that runs once when it enters the viewport. Published CSS hides layers only under `.wfm-js`; the static exporter emits `webfm-scroll.js` (IntersectionObserver plus a scroll-speed hook, dependency-free) and Preview mirrors it. Verified; hover/tap still work after reveal, print shows final states, and variant-root effects apply to instances. Sticky layout is a position mode; Scroll-triggered Set variant actions switch the target variant when the source enters view and revert on exit. |
| Show overlay / set variant actions | Done | Page-root layers can be overlays with five placements plus a pixel offset, an optional dimmed backdrop, Escape-close and a fade/scale enter animation. Show overlay and Close overlay effects open and close them. Set variant switches a targeted component instance to another variant with a crossfade on Appear, Scroll, Hover, Tap and Press. Overlays trap focus, restore it and the page scroll position on close, and animate out. All run in Preview and static publish through shared runtimes. |
| Trigger conditions (cookies, params, visited pages, forms, link click) | Done | Any number of Cookie, URL parameter, Visited page, Form submitted and Link clicked rules on a trigger; all must pass. The first effect of a trigger owns its rules. Preview and publish gate the conditioned CSS with runtime-added trigger classes. |
| Page transitions/view transitions | Partial | Page settings selects Fade or Slide with direction, duration and easing; Preview and published pages play the enter animation, and reduced motion disables it. Route-to-route exit transitions and the View Transitions API are not built. |
| Custom easing | Done | Ease In Out preset plus a Custom cubic-bezier field (four numbers, x values 0-1); the renderer emits the curve in transitions and keyframes. Custom control points are retained when switching back to a preset. |

## Content and platform

| Feature | Status | Notes |
| --- | --- | --- |
| CMS collections/fields/items, dynamic pages | Done | Collections with typed fields and items, an item table with inline editing, single and multiple reference fields with a target collection and item picker, dynamic `:slug` pages with per-item publish routes, and text/image bindings on dynamic pages. Plain-text and image bindings can be edited on the dynamic page and write back to the item. |
| CMS filters, pagination, rich text, rich-text on-page editing, localization | Missing | |
| Localization/locales/content panel | Missing | |
| Analytics view | Missing | |
| Settings view (site settings, code, fonts, redirects, robots) | Partial | Site title, description, site URL, favicon and social image are editable and published (meta description, favicon, Open Graph tags). Custom head/body code, robots.txt and redirects are editable and published; redirects become meta-refresh pages and a real page at the same path wins. Site font management is missing. |
| Code overrides/custom code/plugins | Missing | Code components are built; overrides, custom code and plugins are not. |
| Branching/version history | Partial | Each save archives the previous project document (newest 50 kept); File → Version history (Shift+Cmd+H) lists them, Preview renders any archived version read-only, and Restore loads one as a new working revision. Branching is missing. |
| Figma import | Missing | |
| Comments/multiplayer | Out for now | |
| Hosting/domains/versions/staging | Out | Publishing produces static artifacts only. |
| Accounts/cloud deployment | Out/deferred | Storage/auth seams exist. |
| Agent/AI features | Reserved | User has plans. |

## P0 gaps to implement next (core editor completeness)

1. ~~Grouping/wrapping/unwrapping~~ — done and verified.
2. ~~Fill gradients and image fills in the Style panel~~ — done and verified.
3. ~~Positioning modes and overflow X/Y/Scroll, viewport sizing, min/max~~ — done and verified.
4. ~~Google Fonts/custom font picker~~ — done and verified (custom upload
   included).
5. ~~Shape tools: rectangle, rounded, oval, polygon, star~~ — done and verified.
6. ~~Color styles and text styles in Assets~~ — done and verified.
7. ~~Rulers/guides/smart guides and snapping~~ — done and verified.
8. ~~Instance style overrides~~ — done and verified.

## P1 gaps

- Slot Connect tool and slot property controls.
- Code overrides and custom code (code components are done).
- Deeper CMS (filters, pagination, rich text and rich-text on-page editing),
  localization and analytics.
- Versioned publishing/domains (hosting out); SEO meta tags are built.

Every row above is a candidate for a verified slice; this map is the shared
backlog. Update the status here when a slice lands.
