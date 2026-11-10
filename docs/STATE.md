# State

Living record. Update after every integrated milestone. Dates are absolute.

**Updated:** 2026-11-10

## Current milestone

The core editor, component slice (including instance style overrides),
interactions (Appear/Hover/Tap/Scroll/Loop), guides/snapping and linked color/text
styles are built. Code components and the CMS core are built and verified; the
remaining backlog is richer interactions and deeper CMS features. Project
version history archives every replaced save and restores one as a new
revision.

## Areas

| Area | Status | Notes |
| --- | --- | --- |
| Repository | done | Public `morewebs/WebFM`, AGPL-3.0, CI green on `main`. |
| Document model | done | Types, defaults, tree, operations, history, component targets/ops. |
| Renderer | done | Shared DOM renderer; editor inline styles, publish CSS + media queries; component defaults/bindings, instance size, nested guard. |
| Server | done | Fastify API, filesystem stores, atomic saves, optimistic concurrency, publish artifacts + zip. The ESM build externalizes React/react-dom so the built `node dist/index.js` server can publish. Verified. |
| Publishing | done | `PublishAdapter`, static exporter, assets, routes, zip; component instances render. |
| Editor plumbing | done | API client, store, autosave, 409 handling, shortcuts, component edit mode. |
| Editor shell | done | Exact Framer 3.0 geometry (51px top bar, 260px panels), extracted Inter UI font and chrome SVGs. |
| Canvas | done | Select, move, resize, text edit, draw tools, zoom/pan, breakpoint bar states, component stage and bar. |
| Panels | done | Layers (component breadcrumb, instance purple accent, Create/Edit component), Pages, Assets (Components, Colors, Text styles, Images), Properties (instance inspector), Insert, menus, Publish dialog, Preview. |
| Pages | done (core) | Add/switch/rename/search; the Design section + adds editor-only design pages that never publish. Page menu with Page settings, Rename, Duplicate and Delete. Page settings edits name, path, any background fill (solid, gradient or image), page head/body code, an optional enter transition and an optional CMS collection; any page can become a dynamic template (path must include :slug). Duplicates deep-copy with fresh node, effect and guide ids and unique name/path; last page deletion is refused and deleting the active page activates a neighbour. Publish inlines each page fill so per-page backgrounds survive the shared stylesheet. Page templates are saved and applied from Assets. Verified. |
| Version history | done | Every save archives the outgoing project document (newest 50 on disk); File → Version history lists the current document plus archived versions with timestamps and page counts, Preview renders a snapshot read-only through the full Preview overlay (badge with version, assets and breakpoints resolved from the snapshot), and Restore loads a snapshot as a new autosaved revision. Snapshot preview never changes the working document or its selection. Shift+Cmd+H opens it. Verified. |
| Color styles | done | Assets Colors section: create (auto-links the source layer), rename/recolor/opacity, delete with usage counts. Linked solid fills and text colors; edits propagate across pages and component variants following the breakpoint cascade; manual edits and Delete detach. No-op apply/edit adds no history. Publishing uses denormalized values. Verified. |
| Text styles | done | Assets Text styles section (create from selection, inline editor for all typography fields, "Aa" preview, usage counts, apply/delete) and a Typography text-style control with linked badge and Detach. Edits propagate across pages and component variants along the breakpoint cascade; manual typography edits detach and freeze resolved values at that breakpoint; applying a text style clears the color link while applying a color style keeps the text link. Color wins for color only. No-op apply/edit adds no history. Verified. |
| Breakpoints | done | 1200/810/390 defaults, per-breakpoint overrides, custom add (narrower than primary) and remove; verified. |
| Components | done (core+controls+styles+slots) | Create from layer, instances, edit master, variants, per-variant property defaults, property controls with instance overrides and bindings, publish. Detach from component replaces an instance with a frame containing its resolved variant and fresh child ids. Instances track a master signature and show a Master updated badge with Update. Variant-root and instance effects merge on the instance wrapper. Named slots: a frame inside a master becomes a slot with a name; instances replace its default children with per-instance scene content keyed by name across variants. The inspector can make/rename/remove slots and add, edit, remove or reset instance content; Layers shows virtual slot rows and accepts dragged layers, which move into the slot through `moveNodesToInstanceSlot`. Slot content is styleable, text-editable, duplicable and deletable, and renders in the canvas, Preview and static publish (HTML and CSS). Verified. |
| Code components | done | Assets "Code" section with a code-file editor (file list, TSX source, live preview), server-side TSX compile, property controls with override/reset in the inspector, editor and Preview mounts, and a self-contained `webfm-code.js` for static publish. Verified. |
| CMS | done (core) | Collections with Title/Slug fields, typed fields (text, rich text, image, number, boolean, date, link, color, option, reference single/multiple), an item table with inline editing, text/image bindings on dynamic pages, per-item `:slug` publish routes, and a CMS workspace (Alt+2). Plain-text and image bindings can be edited on the dynamic page. Verified. No filters, pagination or rich-text formatting. |
| Instance style overrides | done | Sparse fill/border/radius/shadow/opacity/blend/overflow overrides layered over the master at each breakpoint; shared resolver for editor and publish; Styles inspector with Overridden badge, per-breakpoint Reset and an Overrides selector for one property; color-style propagation/removal/usage scanning; color styles can be created/applied from an instance. Verified. |
| Visual effects, cursor, user select | done | Blur and Backdrop blur (0-200px) from the Styles + menu, a dedicated Cursor section with CSS keyword select, and User Select in Styles. The shared resolver emits filter, backdrop-filter, cursor and user-select for inline editor styles and publish CSS; instance overrides carry them. Verified. |
| Layout modes | done | Relative/Absolute/Fixed/Sticky, overflow X/Y/scroll, viewport sizing, min/max with clear; scroll containers consume the wheel on canvas. Verified. |
| Constraints | partial (verified) | Horizontal Left/Right/Left & Right/Center/Scale and vertical Top/Bottom/Top & Bottom/Center/Scale for direct children of free-layout frames; resizing the frame updates children in the same history entry. Verified. Group resize and stack/grid reflow are not covered. |
| Shape tools | done | Rectangle (R), Rounded (U), Oval (O), Polygon and Star; clipped frames with Sides or Points/Ratio controls. |
| Grouping | done | Group/ungroup, Add frame/Add stack, Remove wrapper; one history entry; verified. |
| Fill editor | done | Solid, linear/radial gradients (stops/angle), image fills (asset select/upload, fit, focus); verified. |
| Context menus | done | Framer-style node/layer and empty-canvas menus with search, submenus and working actions; verified. |
| Alignment | done | 8 align/distribute actions for free-layout siblings; buttons + Alt shortcuts; verified. Text layers auto-rename on content edit. |
| Rulers and guides | done | Ctrl+R rulers, Alt+G guides, drag from a ruler to create, drag to move, drag off the page to delete; page-owned guides persist. Verified. |
| Grid overlay | partial (verified) | Bottom-toolbar toggle draws a fixed 12-column grid (20px gutters, 40px margins, zoom-scaled) over the page in the editor only. Verified. Column/gutter settings and publish rendering are missing. |
| Smart-guide snapping | done | Parent/sibling/page/guide edges and centers, 4px screen threshold, snap lines, Alt bypasses; rects measured synchronously at pointer-down. Verified. |
| Interactions | done (conditions) | Appear/Hover/Tap/Press/Drag/Scroll/Loop with fade/slide/scale, duration, delay and easing; multiple effects of the same trigger compose, with the first supplying timing; Preview and publish CSS plus a dependency-free press/drag pointer runtime; Loop runs infinite alternate and disables under reduced motion. Trigger conditions (Cookie, URL parameter, Visited page, Form submitted, Link clicked) gate the first effect's trigger in Preview and publish through a shared runtime. Page-root overlays support Show/Close overlay effects with placement, a pixel offset, backdrop, Escape, focus trapping, focus and page-scroll restoration, and enter/exit animations. The published lock saves and restores window scroll; Preview saves and restores its stage scroll. Set variant switches a targeted component instance with a crossfade. Verified. |
| Scroll effects | partial (verified) | Scroll trigger with fade/slide/scale, duration, delay, easing and an optional Speed parallax offset; `data-wfm-scroll`, `data-wfm-scroll-speed`, `.wfm-js` progressive enhancement, per-breakpoint keyframes and a generated `webfm-scroll.js` (IntersectionObserver plus scroll-speed updates); Preview mirrors it. Verified. Hover/tap survive reveal, reduced motion and print show final content, and variant-root effects apply to instance wrappers. Sticky layout is a position mode; Scroll-triggered Set variant actions switch variants on enter and revert on exit. |
| Assets | done | Upload API, panel listing, image insertion, publish copy. Asset folders: create, prompt rename, delete, filter and per-asset assignment; uploads use the active folder. Templates: save the active page, add a page from a template, rename and delete. One flat folder level. Verified. File picker handoff blocked by a Chrome extension setting. |
| Fonts | done | Uploaded WOFF2/WOFF/TTF/OTF files registered as project families with weight and style; @font-face in the editor, Preview and publish; Custom optgroups in the font pickers. Verified. |
| Settings | done (core) | Site title, description, canonical URL, favicon and social image, custom head/body code, robots.txt and redirects; Settings workspace (Alt+5); publish emits the title, description, favicon and Open Graph tags, injects the custom code, writes robots.txt and emits a meta-refresh page per redirect. Verified. |
| Framer reference | done for core | 74 screenshots; computed tokens, 23 extracted SVGs, fonts. |
| Manual verification | done for core+components | See verified list below. |

## Verified in Chrome

- Version history preview (2026-11-10): opened Version history with Shift+Cmd+H
  and previewed v247. Preview opened with the `v247 · read-only` badge; its
  overlay content computed `translate: none`, while the live v255 document's
  overlay computed `120px -60px`. Closing returned to the unchanged editor and
  the live Preview carried no badge and the 120px offset. The dialog was widened
  so both Preview and Restore fit in every row.

- Overlay scroll restoration (2026-11-10): in Preview, scrolled the stage to
  120 and opened the Variant Probe overlay; the stage got `overflow: hidden`
  and kept scrollTop 120, and Escape removed the lock, restored the inline
  overflow and kept 120. A served static publish scrolled to 120, opened the
  overlay with `wfm-overlay-locked`, and after Escape closed it, removed the
  lock and kept `window.scrollY` at 120.

- Overlay offsets (2026-11-10): set the Variant Probe overlay to Offset X 120,
  Y -60 (version 252) and opened it from its Tap trigger in Preview. The content
  computed `translate: 120px -60px`; the static publish stylesheet contained the
  same rule beside the overlay markup, and the Backdrop select round-tripped
  through the project store.

- Named slots (2026-11-10): marked a frame inside the "Frame" component as a
  slot (version 248), renamed it "Content", added a default text in the master,
  then gave one of the two page instances its own "Instance content" text. The
  editor canvas and Layers showed the instance text under a virtual `Content`
  slot row while the other instance kept the master default. Reset removed the
  override and restored the default; re-adding content restored the override.
  A static publish contained one "Instance content" and one "Default content"
  and emitted the slot content classes in `styles.css`. Dragging the page's
  "Text" layer onto the virtual `Content` row moved it into the instance slot
  (version 249): it left the page root and appeared under the slot in Layers
  and in the rendered canvas.

- Shell geometry matches the reference: 51px top bar, 260px sidebars, page at
  x360/y211, neutral #212121 breakpoint bar, exact canvas offsets.
- Layer selection shows the full Style panel; no selection shows Typography +
  Template; instance selection shows Component + Breakpoint + Overrides.
- Frame insert with F + drag; move; resize; text insert/edit; undo.
- Breakpoint switch; tablet edits override while desktop keeps its position.
- Pages add/switch; layer trees restore per page.
- Assets: image upload via API, asset card, image insertion, publish copy.
- Publish dialog and static export; preview overlay; reload persistence.
- Breakpoints: + added a Custom 1000 breakpoint (active, page 1000 wide, root override), the switcher listed it with a remove ×, and removing the active breakpoint fell back to Desktop 1200 and removed its overrides.
- Components: create from a frame with Ctrl+Alt+K, component edit mode shows
  the ComponentBar and variant root; master text edit commits; Back to page
  selects the instance; Add variant; instance variant switch changes rendered
  content; second instance inserted from Assets; publish renders both instances
  with their variant content.
- Layout modes: set Fixed positioning, overflow X scroll, width 100vw and a
  120px min width, then cleared it; published CSS showed position fixed,
  overflow-x scroll and width 100vw.
- Shape tools: R drew a 150x100 rectangle (#e5e5e5), U drew a rounded frame with
  a 20px radius.
- Grouping: Shift+F wrapped two selected instances into one frame without moving
  them; Ctrl+Delete unwrapped it and kept the screen positions.
- Fill editor: switched a text layer to a linear gradient and saw the
  background-image update; type/stops/angle controls rendered.
- Context menus: right-clicked layer rows and canvas nodes; verified duplicate,
  copy/paste, rename, lock, overflow, move-to-front, align, add breakpoint,
  instance guards, empty-canvas menu and search filtering.
- Alignment: selected two instances, aligned left (both x=0) and center-h
  (x=450) with one undo entry each; Alt+A triggered the same alignment; a text
  content edit renamed the layer to "Auto renamed".
- Interactions: added Appear (slide up, 600ms) and Hover (scale) to a
  component instance; Preview contained the keyframes and :hover rule with the
  expected animation/transition; publish CSS contained the same; changing the
  duration updated the CSS; removing the appear effect removed the keyframes
  while keeping hover.
- Property controls: added Text content + Visible bindings in component edit
  mode; instance inspector rendered the text field and switch; the text
  override changed only one instance; the switch hid the instance's text; reset
  returned to the default; Set default variant moved the DEFAULT badge; publish
  contained the overridden and default instance content.

- Rulers/guides: Ctrl+R toggled the 20px rulers; Alt+G hid/showed guides;
  dragged a vertical guide from the top ruler (x=200) and a horizontal guide
  from the left ruler (y=150); moved a guide 200→300 and dragged another off
  the page to delete it; all changes persisted through autosave.
- Snapping: dropping a frame 2px from a vertical guide snapped its left edge
  exactly to 300 with a snap line; dropping it 2px from a horizontal guide
  snapped its top to 150; holding Alt while dragging left it unsnapped at 312
  with no snap line.
- Color styles: creating a style from a selected rectangle auto-linked it
  (Fill row showed the style name instead of the hex, usage 1); applying it to
  a second rectangle and a text layer raised usage to 3; editing the style
  color updated both linked fills and the text color; editing opacity to 50%
  produced rgba(0,0,255,0.5) everywhere; Detach and a manual hex edit left the
  color while dropping the link; Delete removed the style, kept colors, and
  Ctrl+Z restored the style and links; reload persisted; published
  styles.css contained the resolved values.
- Creating a color style from a layer links that layer in one history entry;
  Ctrl+Z removed both the style and the link.
- Review fixes verified: an empty opacity field shows an error instead of
  saving 0%; deleting a different style keeps the open inline editor and its
  draft; undo while the editor is open re-seeds the name field; Phone-breakpoint
  text Detach froze cyan while editing the style turned only Desktop yellow.
- Adversarial review (4 finders, 8 verified findings) also reproduced and fixed
  intermediate-breakpoint propagation, detached base links leaking into
  narrower breakpoints, no-op undo entries on repeated apply/save, and keyboard
  focus on the new controls. New model/store tests cover the cascade and no-op
  cases.
- Text styles: creating from a selected text layer linked it (1 layer, "Aa"
  16px preview); editing the style to 40px magenta updated the layer; a second
  text layer applied the style (2 layers); a manual 20px edit detached only
  that layer; a later style edit to 60px cyan left the detached layer at 20px
  magenta; applying a color style kept both links while text-style color edits
  left the color style's yellow intact and still propagated size to 70px;
  Phone Detach froze 70px while Desktop followed a later 30px edit; delete
  kept values and Ctrl+Z restored the style and link; reload persisted;
  published styles.css contained the resolved font/size/color values.
- Review fixes verified: editing a style family to Lora left a Phone manual
  edit frozen at Inter; saved Google fonts load for style previews; an open
  inline text-style draft survives autosave; different-style breakpoint
  overrides are no longer recolored by the wider style (model tests).

- Instance style overrides: created a component from a rectangle and selected
  its instance; the Styles section showed the master fill. Changed it to
  magenta (Overridden badge appeared, Reset enabled) while the master and a
  second inserted instance stayed #123456; added a Phone-only green fill and
  confirmed Desktop stayed magenta; Reset at Phone returned to the inherited
  magenta, Ctrl+Z restored green; applied a saved color style from the
  instance swatches, edited the style (instance followed), then a manual hex
  detached it and later style edits stopped; reload persisted; published CSS
  emitted #123456 at Desktop, #00ff00 in the Phone block, and the second
  instance remained #123456. Preview at Phone 390 showed green through
  container queries.
- Review fixes verified/covered: disjoint media blocks (primary min-width,
  bounded middle, narrowest max-width) let a Phone solid fill replace a
  Desktop gradient; per-breakpoint appear keyframes bake the resolved end
  state; removeBreakpoint clears instance override layers; fill:null and
  sparse fills follow the link cascade; color styles create/apply on
  instances; copy/paste fill/style use the effective instance appearance.
- Scroll effects: added Scroll via Effects + to a below-the-fold text layer;
  editor canvas stayed in its final state, Preview hid it under `.wfm-js`,
  exposed the hide/reveal rules, per-breakpoint keyframes and reduced-motion
  rules, and revealed via the observer; published document contained the
  pre-paint class script, depth-relative deferred runtime tag and
  `webfm-scroll.js`, and the CSS contained the scroll rules. A served
  published page loaded the runtime asset. Review then fixed hover/tap being
  pinned by animation fill, print omission, component-root effects, Preview
  autosave/breakpoint reveal loss, and added the runtime-load fallback.

- Text tool (Framer parity pass): Text tool + canvas click created an empty
  text layer and focused an empty editor with the caret at 0; the editor grew
  from 1px to 96px as "Hello Framer" was typed and the layer beneath stayed
  hidden; Escape committed the changed text, resized the box and auto-renamed
  the layer; Enter produced a hard break (`<br>`, two lines, 40px height);
  leaving an empty layer discarded it; double-clicking an existing text placed
  the caret at the click offset (7 in "Hello Framer") instead of selecting all.
  Reported by the user after Framer comparison and fixed.
- Canvas basics (Framer parity pass): plain wheel panned the canvas (stage top
  160→40 for deltaY 120) while Cmd/Ctrl+wheel zoomed; Cmd+= zoomed to 125%
  around the centre; dragging 480,380→920,660 selected the four intersecting
  top-level layers while a plain click cleared the selection; hovering a layer
  row outlined that layer on the canvas; ArrowUp stepped Position X 140→141;
  Ctrl+C then Ctrl+V added one layer with a fresh id and selected it, and
  Ctrl+A selected all nine top-level layers.
- Empty editor affordance (2026-11-08): a fresh text layer used to show only a
  1px line, so the editing state was easy to miss. The empty editor now renders
  an 8x19.2 accent-tinted box with an outline and caret, and while editing the
  Style panel reports the editor's box (Width 8 / Height 19) instead of 0/0.
  Verified in the running editor by screenshot.
- Editing focus (2026-11-08): a trusted mouse click performs a default focus
  change after pointerup, which could blur the just-opened text editor, run
  closeEditor(true) and delete the empty layer — invisible to synthetic checks
  because a scripted click does not move focus. Two guards now protect that
  path: draw-tool pointerdown calls preventDefault (suppressing the
  compatibility mousedown/focus change), and a blur arriving within 120 ms of
  opening refocuses the textarea. Verified with real CDP key input: Text tool
  -> canvas click -> typed "Hello" with real keystrokes -> Escape committed a
  38.56 x 19.2 layer; an immediate focusout after mount kept the editor open
  and focused. The trusted mouse click itself cannot be dispatched in this
  environment (window unfocused), so the exact trigger remains guarded rather
  than reproduced.
- Selection chrome measured from Framer 3.0: 1px accent edges drawn inside the
  layer bounds, one 9px round handle centred on the bottom-right corner for a
  single selection (a single bounding box with four corner handles for a
  multi-selection), and a full-accent 1px hover outline. Matched the edges,
  the single round handle and the multi-selection bounding box. Verified in
  WebFM: one 9x9 radius-8 handle, union box 380,600,416x257 for two layers.
- Double-click text now selects the word under the pointer (measured in Framer:
  double-clicking "World" in "Hello World" selected offsets 6-11). Verified in
  WebFM: double-clicking "typing" selected offsets 11-17.
- Measured parity pass (interpreter report, 2026-11-08): a fresh Fit/Fit "Hello"
  at 16px renders 38.56 x 19.2 (Framer: 39 x 19.2, line-height 1.2 measured in
  the canvas iframe); the Style panel now shows Width 39 / Height 19 with both
  selects still "hug", and typing 200 into Width switched it to Fixed while
  Height stayed Fit; dragging the east handle 200 -> 243 kept Height Fit;
  auto line height now resolves to 1.2x in editor and publish (test at 20px
  expects 24px). The report's font-identity claim did not reproduce: the
  current Inter face measures 38.56 at 16px, so the fonts were left unchanged.
- Fidelity follow-ups: locking a frame made its child unselectable on canvas;
  Enter on a selected text used to open the editor, but Framer was measured to
  do nothing there, so that extra binding was removed; the
  context menu's Paste used the same clipboard as Ctrl+C/V (13→14 nodes);
  Ctrl+L and Ctrl+; toggled lock and visibility; Shift-click in the layer tree
  selected a contiguous five-row range; selecting a layer expanded its
  collapsed ancestors; clicking inside a component instance selected the
  instance instead of leaving the page root selected.
- Bugs found and fixed: detached `fetch` binding, unaliased `Inter` document
  font, responsive merge wiping layout fields, new pages missing breakpoint
  overrides, breakpoint bar always blue, 1px shell offsets, variant node ids
  (now shared across variants), snapping using rects cached by the last
  animation frame (now measured synchronously at pointer-down), color-style
  propagation ignoring intermediate breakpoint links, no-op style actions
  creating undo steps, Typography Detach not freezing the current color,
  text-style propagation overwriting breakpoints linked to another style,
  partial typography detaches still inheriting base edits, style fonts missing
  after reload, orphaned instance overrides on breakpoint removal, sparse-fill
  links, non-disjoint publish media blocks, primary-baked appear keyframes,
  scroll reveal pinning hover/tap, print-hidden scroll layers,
  component-root scroll effects not reaching the instance wrapper, and
  Text-tool creation not entering editing.
- Shape tools (2026-11-09): the shape flyout now lists Polygon and Star next to
  Rectangle/Rounded/Oval. Drawing either creates an ordinary frame with a
  computed CSS clip-path; the Styles section shows Sides for a polygon and
  Points + Ratio for a star, and the shape lives in `style.clip`, so published
  CSS inherits the same clip-path from the shared renderer. Verified in the
  running editor: a 220x160 polygon rendered a six-sided clip-path and a
  180x180 star rendered ten alternating points, with the Points and Ratio
  controls visible in the inspector. The default counts were not measured
  against the live Framer shape tool while the machine was unattended.
- Code components (2026-11-09): Assets -> Code -> Create Code File opened a
  code-file editor with a file list, TSX source and a live preview; the default
  source compiled and rendered "Code Component". Save persisted the source plus
  the parsed Text control; the Assets card inserted a 320x200 code layer; the
  inspector showed its Text property, editing it to "WebFM Hero" updated the
  canvas immediately, and Reset restored the default. The editor and Preview
  mounted the live component with no console errors. Repeating the flow with a
  seeded layer and publishing it produced `webfm-code.js`; the served artifact
  mounted the component from `data-wfm-code` with no console errors. Scripted
  clicks were used because the machine was unattended; blur commits were driven
  with a bubbling focusout.
- CMS (2026-11-09): seeded an Articles collection with Title, Slug and Summary
  fields and two items. The canvas dynamic page and Preview showed the first
  item's title through a bound text layer while the authored fallback stayed
  hidden; static publish emitted /articles/first/ and /articles/second/ with
  each item's title and one shared stylesheet. The CMS workspace listed the
  collection and its items; creating a collection, editing a cell and changing a
  layer binding were exercised through the UI with no console errors. The
  dynamic page was created through the same store operation the Create page
  button calls, from the seed probe. Scripted input was used because the machine
  was unattended.
- Variant property defaults (2026-11-09): a probe component with one Text
  property and two variants rendered "Variant A" and "Variant B" on its two
  instances. In component edit mode the variant default showed "Variant A" with
  a Variant badge; changing it to "Variant A2" updated only the A instance, and
  resetting fell back to "Component default". Model and renderer tests cover
  the instance > variant > component cascade, variant cloning and property
  removal.
- Loop effects (2026-11-09): adding Loop to the Star layer from the Effects +
  menu created a Scale loop with a 2000 ms default. Preview reported
  animationName wfm-interaction_xixd0kcwg3ln-loop, 2s, infinite, alternate and
  playState running; the published styles.css carried the same animation and
  @keyframes blocks. Scroll/loop/appear precedence and reduced motion are
  covered by renderer tests.
- Custom fonts (2026-11-09): uploaded a real WOFF2 through the asset API and
  registered it as "Inter Variable Custom"; the editor injected the @font-face,
  document.fonts.check reported it loaded, and a text layer rendered in the
  family. Preview and published styles.css carried the same @font-face with the
  published asset URL, and the WOFF2 was copied into assets/. The Assets Fonts
  section listed the font and both pickers exposed a Custom optgroup.
- Publish class scoping (2026-11-09): component variant children are classed
  under their instance path in publish markup, Preview CSS and the shared CSS
  builder, including nested instances. Two instances of variants that share
  child node ids now render distinct wrapper and text rules; a regression test
  with different child colors passes, along with the full suite.
- Nested components (2026-11-09): created a component from a text layer inside
  another component's variant and inserted an existing component from Assets
  into a variant, both through the editor. The model stores the instances
  inside variant roots and publish renders and scopes the nested content.
  Direct self-insertion is refused and covered by a model test.
- Press and Drag effects (2026-11-09): the Effects + menu added Press and Drag
  to the Polygon layer. Preview added `wfm-pressed` on pointerdown and
  `wfm-dragging` after a 24px move; with transitions disabled the pressed
  target computed scale(0.97) and the pressed+drag target scale(1.03), and
  pointerup cleared both classes. Published output carries the same state
  rules, data attributes and a dependency-free `webfm-pointer.js`; renderer and
  publish tests cover the classes, transition and script emission.
- Settings (2026-11-09): the Settings view switched the shell to a single form
  (left/right panels and bottom bar hidden). Title "WebFM Showcase", the
  description and site URL persisted; the favicon and social selects listed and
  saved the uploaded site-icon.png. Publish emitted `Home — WebFM Showcase`, the
  description meta, the favicon link, absolute og:title/description/image, and
  copied the icon asset.
- CMS on-page editing (2026-11-09): double-clicking the bound title on the
  Articles dynamic page opened the inline editor with the current item value.
  Committing "Edited on canvas" updated the item and the canvas; Ctrl+Z restored
  "First Article Edited" in both. The editor writes back through the project
  store, so autosave and undo cover it; number and boolean fields coerce their
  text.
- CMS references (2026-11-09): added a Categories collection with News and
  Events items and a Category reference field on Articles. The CMS field select
  listed the target collection, the Articles table cell offered News/Events, and
  the first article saved News. A text layer bound to Category rendered "News"
  on the dynamic page and in the published article; the fallback text was gone.
- CMS multi-references (2026-11-09): marked the Articles Category field multiple
  and selected News and Events for the first article. The CMS cell was a
  multi-select with both values; the dynamic page and published article rendered
  "News, Events" and the fallback stayed absent.
- CMS image on-page editing (2026-11-09): an image layer bound to the Articles
  Cover field showed the item's cover asset and exposed an image select in the
  CMS section. Choosing None cleared the item and fell back to the authored
  icon; choosing site-cover.png restored it. The published article used the
  cover asset, and the changes persisted through autosave.

- Visual effects, cursor and user select (2026-11-09): added Blur and Backdrop
  blur through the Styles + menu, set 8px and 6px on a frame, chose Pointer in
  the dedicated Cursor section and None for User Select. The canvas computed
  filter: blur(8px), backdrop-filter: blur(6px), cursor: pointer and
  user-select: none; autosave persisted all four under the frame's base style.
  Static publish (`pub_j8sgp111flpv`) emitted the same declarations for
  `.wfm-node_4d0j145te2ft` in the Desktop, Tablet and Phone media blocks.

- Page duplicate and delete (2026-11-09): right-clicking the Home row opened a
  page menu with Rename, Duplicate and Delete. Rename opened the inline name
  input with "Home"; Duplicate created "Home copy" at /home with a fresh root id
  and all 27 children, then a second copy became "Home copy copy" at /home-copy.
  Duplicating Articles Detail produced /articles-copy/:slug with its collection
  binding intact. Deleting active copies activated the previous page each time;
  the final project returned to Home and Articles Detail (version 133), and the
  model cannot delete the last page.

- Page settings (2026-11-09): the page menu opened a modal with Name, Path and
  solid Background/Opacity. Duplicating Home and opening settings showed the
  copy values; saving "Settings Probe" at /settings-probe with #112233 at 0.5
  updated the row and canvas to rgba(17, 34, 51, 0.5), and autosave persisted
  the background. Cancel after editing the name left it unchanged. Static
  publish emitted settings-probe/index.html and inlined the page fill
  (`background-color:rgba(17, 34, 51, 0.5)`) while Home kept
  `background-color:#ffffff`; the probe was then deleted and the project
  returned to Home and Articles Detail (version 136).

- Built server publish (2026-11-09): `npm run build` followed by
  `node apps/server/dist/index.js` on port 8788 published the project to
  `pub_7hzd0q25v7a4`; Home and the CMS article route rendered
  `<div class="wfm-page" style="background-color:#ffffff">`, and the earlier
  `Dynamic require of "util" is not supported` 500 was gone. `tsup` now keeps
  `react` and `react-dom/server` external, and the server package declares
  both dependencies.

- CMS page binding (2026-11-09): duplicated Home, opened Page settings, chose
  Articles and saw the path auto-fill /articles/:slug; changed it to
  /cms-probe/:slug and saved. The row gained the CMS badge and the saved page
  carried the Articles collection id. Removing :slug showed "Dynamic pages need
  a :slug path." and disabled Save. Publishing emitted cms-probe/first/ and
  cms-probe/second/; the probe was deleted and the project returned to two
  pages (version 139).

- Rotation control (2026-11-09): added Rotate from the Styles + menu, set 30
  degrees on the Frame; inline transform was rotate(30deg), computed matrix
  matched, autosave persisted 30, and published styles.css contained
  transform: rotate(30deg) in all three breakpoints. Resetting to 0 removed the
  inline transform and computed to none; project version 141.

- Blend modes (2026-11-09): added Blend mode from the Styles + menu to the
  Frame, selected Multiply; inline and computed mix-blend-mode were multiply,
  autosave persisted it, and published styles.css emitted
  mix-blend-mode: multiply in all breakpoints. Selecting Normal removed the
  inline property, computed back to normal, and the project ended at version
  143.

- Custom easing (2026-11-09): switched the Star loop effect from Ease to
  Custom, entered 0.2, 0, 0.8, 1; autosave persisted cubic-bezier with the
  custom points, and published styles.css emitted
  cubic-bezier(0.2, 0, 0.8, 1) in all three breakpoint loop animations.
  Switching back to Ease restored preset timing; the custom values remain
  available if Custom is selected again (version 146).

- Settings custom code and robots (2026-11-09): the Settings view gained Head
  and Body code textareas and a robots.txt editor. A meta tag, a script and
  "User-agent: *
Disallow: /private" persisted through autosave; built-server
  publish injected the head and body HTML and wrote robots.txt. Clearing the
  fields removed them on the next save (version 151).

- Paragraph spacing (2026-11-09): seeded a text layer with "First

Second" and
  set Paragraph spacing to 8. The canvas rendered a block spacer with height:
  8px between the paragraphs; autosave persisted 8 and built-server publish
  emitted the same spacer in index.html. Resetting to 0 restored the two-line
  break markup, and the layer content/name were restored (version 155).

- Aspect ratio (2026-11-09): duplicated Home, selected a Frame, set Aspect to
  1.5; the link button became pressed, width/height became 143.48 x 96, inline
  and computed aspect-ratio were 1.5 / 1, autosave persisted 1.5, and published
  CSS emitted aspect-ratio: 1.5 at all breakpoints. Deleting the probe returned
  the project to two pages with no aspect ratios (version 158).

- Preview inspect (2026-11-09): opened Preview, toggled Inspect; 34 nodes exposed
  data hooks. Hovering a Text layer showed an 85 x 27 outline and "Text" label;
  clicking it selected node_y21chfc9ripa in the editor and closed Preview.

- Component replacement (2026-11-09): selected the Frame instance, replaced it
  with Variant Probe; Main changed to Variant Probe, the variant list switched
  to Default/Variant B, and the canvas showed "Component defaultInside" while
  width/height stayed 450 x 300. Replacing back with Frame restored the
  original content, component id, Default variant and empty property values
  (version 160).

- Group resize (2026-11-09): selected Frame and Polygon; the multi-selection
  showed one bottom-right handle. Dragging it 90px grew Frame's box
  143.48 x 40 -> 171 x 48 and Polygon's 220 x 160 -> 262 x 191 while keeping
  their parent-relative positions. Ctrl+Z restored both to baseline (version
  162).

- Asset folders (2026-11-09): created a folder in Assets, moved site-icon.png
  into it, filtered the grid to the folder (count 1, only site-icon visible),
  then deleted the folder. Assets returned to Unfiled and the project ended with
  no folders (version 165).

- Group corner handles (2026-11-09): the Frame + Polygon multi-selection
  exposed four corner handles. Dragging NW by -90/-60 grew Frame to 171 x 45 and
  Polygon to 262 x 180 while moving them; Ctrl+Z restored 143.48 x 40 and
  220 x 160 (version 167).

- Group snapping (2026-11-09): selected Frame + Polygon and dragged the SE
  handle to the page right edge; an x snap line appeared at 1300 and both layers
  scaled and moved to the snapped bounds. Ctrl+Z restored Frame 143.48 x 40 and
  Polygon 220 x 160 at their original positions (version 169).

- Grid overlay (2026-11-09): the bottom-toolbar Grid overlay button turned the
  overlay on (`aria-pressed` true) and drew twelve 75px columns inside the
  1200x1000 page at x360/y211, with 20px gutters and 40px margins; the
  screenshot confirmed the columns over the canvas. Clicking again removed the
  overlay, left no column elements and set `aria-pressed` false. No project
  mutation.

- Scroll containers (2026-11-09): a 143x40 Frame with 900px of content and
  overflow-y scroll consumed a wheel delta over it (`defaultPrevented` false,
  canvas pan unchanged); setting scrollTop to 240 proved the frame scrolls
  natively. A wheel over a non-scrollable layer panned the canvas (top 160 to
  40), and at the frame's scroll limit the wheel panned again (40 to -80).
  Probe removed and project restored (version 171).

- Aspect lock on canvas (2026-11-09): set the scratch Frame to 200x100 with
  Aspect 2, selected it and dragged the SE handle 100px on x; the frame became
  300x150, CSS aspect-ratio stayed 2/1, and autosave persisted 300x150 with
  aspectRatio 2 (version 173). Restoring the backup returned 143.48x40 with no
  lock (version 174).

- Page templates (2026-11-09): in Assets → Templates, saved Home as "Landing
  Template" (version 175), added a page from it with a fresh root
  (node_eoe3vw37m19w, 27 children, /landing-template, version 176), renamed it
  to "Marketing Template" (version 177), then deleted it (version 178).
  Restoring the backup returned Home and Articles Detail with no templates
  (version 179).

- Multiple effects per trigger (2026-11-09): gave the scratch Frame two hover
  effects (fade 200ms linear, scale 400ms ease-out). Preview emitted
  `transition: opacity 200ms linear 0ms, transform 400ms ease-out 0ms;` and
  `.wfm-node_4d0j145te2ft:hover { opacity: 0.6; transform: scale(1.03); }`.
  Renderer tests cover appear, scroll and loop composition. The project was
  restored (version 181).

- Per-side borders (2026-11-09): gave the scratch Frame a 2px solid #111111
  border with a 4px dashed #ff0000 top and a 0px right. Canvas computed
  top/right/bottom/left widths 4/0/2/2, the Sides selector showed the inherited
  and overridden values, and Preview CSS emitted `border: 2px solid #111111;
  border-top: 4px dashed #ff0000; border-right: 0px solid #111111;`. The
  project was restored (version 183).

- Image intrinsic sizes (2026-11-09): the server records uploaded image
  dimensions with image-size. Inserting a 120x60 SVG from Assets produced a
  120x60 layer; resizing it to 60x30 and clicking Intrinsic size restored
  120x60 in the canvas and the saved project (versions 187-192). Restoring the
  project backup returned Home and Articles Detail with three original assets
  and no test image (version 193).

- Page background fills (2026-11-09): Page settings now uses the shared fill
  editor. Changed Home from solid white to a linear gradient (180°, white to
  black); the canvas and saved project showed background-image and
  background.type linear-gradient. Restoring the backup returned the solid
  white background (version 195).

- Page head/body code (2026-11-09): set Home's head code to
  `<meta name="page" content="yes">` and body code to
  `<script>window.page = true;</script>` in Page settings. The first save hit a
  Windows EPERM while replacing project.json; the store now retries the rename.
  The retry persisted version 196, and a static publish placed both snippets in
  index.html and kept them out of about/index.html. The project was restored
  (version 197).

- Page transitions (2026-11-09): set Home to Slide Up, 400ms, Ease Out in Page
  settings; the saved project stored the transition (version 198). A static
  publish emitted `@keyframes wfm-page-enter`, the 24px slide start,
  `.wfm-page { animation: ... }` and the reduced-motion rule in index.html,
  while about/index.html had no transition. The project was restored
  (version 199).

- Constraints/auto-pin (2026-11-09): created a 200x100 free-layout parent with
  a 40x20 child pinned Right/Bottom. Dragging the parent's SE handle +100/+50
  grew it to 300x150 and moved the child from 120,60 to 220,110 without
  resizing it; the inspector showed Right/Bottom. The first pass moved the
  child twice, so child rectangles are now snapshotted at resize start. The
  project was restored (version 204).

- Scroll speed/parallax (2026-11-09): gave Frame a Scroll effect with Speed 0.5.
  A static publish emitted `data-wfm-scroll-speed`, `translate: 0
  var(--wfm-parallax, 0px)` and the parallax runtime. Preview changed
  `--wfm-parallax` from 131px to 183.5px as the stage scrolled. The project was
  restored (version 206).

- Component detach (2026-11-09): selected the Frame instance and clicked Detach
  from component. The node changed from componentInstance to frame with one
  resolved child, kept its id, and the component controls disappeared. Autosave
  stored the frame (version 207); restoring the backup returned the instance
  (version 208).

- Component update badges (2026-11-09): marked the instance signature stale;
  the Component section showed Master updated with Update. Clicking Update
  stored the current master signature (53fh1a) and removed the badge. The
  project was restored (version 211).

- Design Pages (2026-11-09): the Design section + added an active Design page
  under Design while Home and Articles Detail stayed under Pages. The project
  saved kind design at /design (version 212). A static publish emitted only
  Home and the two article routes, with no design files. The project was
  restored (version 213).

- Instance per-property reset (2026-11-09): with Fill and Border overrides, the
  Styles Overrides selector listed both. Resetting Fill left only Border
  (version 215); resetting Border removed the override container (version 216).
  The project was restored (version 217).

- Component effects (2026-11-09): a variant-root hover fade and an instance
  hover scale merged on the instance wrapper; CSS emitted opacity 0.6 and scale
  1.03 with per-property 200ms/400ms timings. Renderer tests cover the
  composition. No project mutation.

- Version history (2026-11-10): File → Version history listed the current
  document (v218) plus archived v217 with Restore. Restoring v217 kept both
  pages, closed the dialog and autosaved as v219; the history then listed v218
  and v217 again, and the snapshots compared equal apart from
  version/timestamps.

- Overlay exit/focus (2026-11-10): opening the overlay in Preview focused the
  wrapper, Escape added `wfm-overlay-closing` while keeping it open, then
  cleared both classes and set `aria-hidden=true` after the animation. The
  served static page reproduced the same focus and exit behavior.

- Redirects (2026-11-10): added `/old-page` -> `/` in Settings (version 231).
  The static publish emitted `old-page/index.html` with a zero-second meta
  refresh and canonical link; loading `/old-page/` in the browser navigated to
  `/` and rendered the published Home page.

- Scroll variants (2026-11-10): changed that Set variant effect to the Scroll
  trigger. In Preview the target was Variant B while the source was in view and
  reverted to Default after scrolling it out; a served static publish showed
  Variant B active with the source in view. The source element is the same
  `data-wfm-set-variant` hook and `webfm-variants.js` observes it.

- Set variant (2026-11-10): a Tap -> Set variant effect on a text layer targeted
  the Variant Probe overlay instance and Variant B (version 228). Preview
  switched the active variant from Default to Variant B on click, with two
  variant wrappers rendered. A static publish emitted `webfm-variants.js`; the
  served page reproduced the switch and set the crossfade duration.

- Overlays (2026-11-10): marked a Variant Probe instance as an overlay from the
  new Overlays section (version 222). A Tap -> Show overlay effect on Polygon
  (version 224) opened it in Preview with `display: flex`, `aria-hidden=false`
  and the page locked; the backdrop closed it, the first Escape closed only the
  overlay and a second Escape closed Preview. A static publish emitted
  `webfm-overlays.js`; the served page reproduced open, backdrop-close and
  Escape-close with the overlay hidden on load.

- Trigger conditions (2026-11-10): added a URL parameter rule (`promo` = `1`)
  to the Star layer's Loop effect through the new Conditions editor; autosave
  stored it (version 221). Preview without the parameter left the layer
  without `wfm-loop-met` and `animation: none`; with `?promo=1` the class and
  the loop animation appeared. A static publish emitted `webfm-conditions.js`,
  linked it from every route and gated the loop rule with `.wfm-loop-met`; the
  served published page reproduced both cases.

## Next

1. Slot Connect tool and slot property controls.
2. Overlay drag-to-place alignment.
3. Version history diff and branching.
4. Cloud/auth design discussion (deferred).

## Known limits

- Linked color styles apply to solid fills and text colors only. Gradient/image
  fills, borders, shadows and page backgrounds are not linked. Instance style
  overrides support those linked solid fills just like frames; Assets can apply
  a saved color to a selected frame or text layer, while instances use the Fill
  swatches in their own Styles section.
- Instance style overrides cover fill, border, radius, shadows, opacity/blend,
  overflow and effects. Typography is not part of an instance override (an
  instance has no text of its own), and layout stays owned by the master.
- Instance Reset clears the whole active-breakpoint style layer; the Overrides
  selector removes one style property at a time.
- Text styles cover typography only: no paragraph spacing, lists, links or
  rich-text spans. Applying a text style requires an all-text selection.
- A text style and a color style can be linked together; the color style always
  wins for color. Applying a text style clears the color link in that layer.
- Component variant children get publish class names scoped under their
  instance path (`wfm-<instance>--<child>`, nested chains included); the editor
  keeps node-id classes and inline styles.
- Component create/insert works on pages and component variants, so nested
  components can be built in the editor. Direct self-insertion is refused;
  indirect cycles rely on the renderer depth guard.
- Instances own position, size, component property values and style overrides;
  layout and typography come from the master.
- Variant defaults are edited one active variant at a time; there is no grid
  across variants, and adding a property still captures the active variant's
  value as the component-wide default.
- Page background editing is not exposed in the no-selection panel (matches
  Framer's Typography/Template panel).
- Text layers auto-rename from their content when an edit commits.
- Scroll effects reveal once and support a uniform scroll-speed offset. There
  is no sticky behavior or scroll variant.

- Page transitions run when Preview or a published document loads. Published
  routes are separate documents, so exit transitions and the View Transitions
  API are not built.
- Alignment applies to siblings whose parent uses free layout; stack/grid
  alignment follows the layout and the buttons disable. Distribution needs 3+
  layers; the extra alignment menu is not built.
- Static exports use root-absolute asset URLs (no base-path option yet).
- Extracted Framer assets carry redistribution risk (D17).
- Code components run with page privileges and are not sandboxed. Imports are
  limited to `react`, `react/jsx-runtime` and `framer`; only the primitive
  property-control subset is exposed. See docs/CODE-COMPONENTS.md.
- CMS covers collections/fields/items, single and multiple reference fields,
  dynamic pages and text/image bindings. Collection lists, filters, pagination, conditional
  visibility, rich-text formatting, localization and import/sync are not built.
  Plain-text and image bindings can be edited on the dynamic page; rich-text
  fields are edited in the CMS table.
- Custom fonts are uploaded per weight/style file. There is no subsetting,
  variable-font axis UI, family-rename propagation or fallback registration.
- Press and Drag are visual state effects (`.wfm-pressed` / `.wfm-dragging`);
  they do not move or reorder layers, and the 4px drag threshold is fixed.
- Settings covers site title, description, canonical URL, favicon and social
  image, custom head/body code and robots.txt. Redirects, analytics and
  localization are not built.

- Visual effects cover one layer blur and one backdrop blur (0-200px) plus CSS
  keyword cursors. Custom cursor images, stacked filters and other CSS filters
  are not built.

- Pages support add/switch/rename/search, page settings, duplicate and delete.
  Design pages are editor-only and never published. Arbitrary CMS pages and
  multi-page operations are not built; duplicated dynamic pages keep the same
  collection binding.

- Page templates capture a page root and its background only. Guides, CMS
  bindings, page settings and multi-page flows are not captured.

- Page settings edits name, path, any background fill, page head/body code and
  the CMS collection binding. A collection template picker is not exposed.

- Rotation is a numeric Styles field only; there is no canvas rotate handle,
  scale tool, link tool or sample-color tool.

- Blend modes are the CSS keyword list only; isolation, backdrop and custom
  composite operations are not exposed.

- Custom easing is a cubic-bezier field only; there is no visual curve editor or
  spring easing.

- Paragraph spacing splits on blank lines only; rich text spans, lists, links
  and paragraph-level styles are not built.

- Aspect ratio is edited in the Breakpoint section and enforced by canvas
  resize handles.

- Constraints apply to direct children when a free-layout frame is resized by
  its handles. Group resize does not update children, and stack/grid children
  reflow through layout instead. New layers default to Left/Top.

- Preview inspect shows outlines and layer names only; it does not expose
  spacing measurements or a full developer-inspect panel.

- Replacing a component preserves the instance box and style overrides and
  clears property values and slot content. Slots are named frames in the master
  with per-instance scene content, not Framer slot property controls: there is
  no Slot Connect tool and no max-count setting. Slot content is added from the
  instance Slots inspector (text or frame), by dragging layers from Layers onto
  a slot row, by paste, or by drawing while content is selected. Moved layers
  keep their page coordinates instead of being rebased into slot space, and
  slot content cannot be reordered by dragging inside the slot.

- Group resize uses four corner handles with Shift aspect preservation and
  snaps to page/sibling/guide targets, matching Framer's multi-selection
  chrome; resizing stack/grid children is not built.

- Scroll containers use native overflow scrolling in the editor, Preview and
  publish. Scrollbar styling, drag-to-scroll and scroll variants are not built.

- Asset folders are one flat level with a prompt rename; nested folders,
  drag/drop moves, folder templates and bulk moves are not built.

- The grid overlay is a fixed 12-column, 20px-gutter, 40px-margin aid in the
  editor only; column/gutter/margin settings, per-breakpoint grids and
  Preview/publish rendering are not built.

- Version history keeps the newest 50 whole-project snapshots, one per saved
  version. Preview shows one archived document read-only, but there is no diff,
  thumbnail, side-by-side compare, per-page history or branching, and assets
  are not archived (a deleted asset disappears from old previews). Restoring
  replaces the document wholesale and clears undo.

- Trigger conditions are all-must-pass rules owned by the first effect of a
  trigger. Framer's event history is approximated with a visited-path list in
  localStorage plus session flags for form submits and link clicks; there is no
  per-event history UI, and page transitions cannot be conditioned.

- Overlays support five placement presets with centre alignment, a pixel X/Y
  content offset, an optional dimmed backdrop, Escape-close, a fade/scale enter
  and exit animation, focus trapping, focus restore and scroll-position
  restoration. There is no drag-to-place custom alignment, and overlay triggers
  do not run on Scroll, Drag or Loop. Show overlay needs an existing overlay
  target; Close overlay can target one or the nearest overlay.

- Set variant targets component instances in the page tree; actions authored
  inside a component master do not find page instances. Every reachable variant
  renders as an absolutely positioned wrapper inside the instance box, so a
  swapped variant with a different size is clipped to the initial box instead of
  animating layout. The transition is an opacity crossfade; hover and press
  revert when the pointer leaves or releases.

- Scroll-triggered Set variant actions switch on entry and revert when the
  source leaves the viewport; there is no scroll-progress mapping or threshold
  setting.

- Redirects publish as meta-refresh pages, not HTTP status redirects, so they
  depend on client navigation. Wildcards, query-string matching and redirects
  that collide with a real page are ignored; the real page wins.
