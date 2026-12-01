/**
 * The Style tab property panel.
 *
 * Matches the verified Framer inspector: one section per property group for a
 * single selected layer, a layer count for a multi-selection, and the page fill
 * when nothing is selected. Every write goes through the project store so
 * autosave and undo see it; display values are resolved for the active
 * breakpoint with `resolveNodeProps`.
 */

import {
  type Asset,
  addComponentProperty,
  addInteraction,
  type Border,
  type BorderSide,
  type BorderSideValues,
  type BoxProps,
  type Breakpoint,
  type BreakpointId,
  type CmsListSettings,
  type CodeComponentNode,
  type CodeComponentPropValue,
  type CodePropertyControl,
  type Collection,
  type ColorStyle,
  type ComponentDefinition,
  type ComponentInstanceNode,
  type ComponentProperty,
  type ComponentPropertyInput,
  type ComponentPropertyValue,
  type ComponentVariant,
  componentSignature,
  componentSlotNames,
  createId,
  DEFAULT_CONSTRAINTS,
  type DeepPartial,
  type Fill,
  findComponentInstances,
  findNode,
  findParent,
  findSlotContentHost,
  type FrameNode,
  type GradientStop,
  getInstanceStyleOverrideLayer,
  hasInstanceStyleOverride,
  type ImageFit,
  type ImageNode,
  type ImageProps,
  type Interaction,
  type InteractionCondition,
  type InteractionConditionType,
  type InteractionDirection,
  type InteractionEasing,
  type InteractionEffect,
  type InteractionTrigger,
  type LayoutProps,
  type NodeId,
  type NodeConstraints,
  type NodeLocation,
  type OverlayPosition,
  type OverlaySettings,
  type PositionMode,
  type Project,
  type PropertyBinding,
  removeComponentProperty,
  removeInstancePropertyValue,
  removeInteraction,
  resolveNodeProps,
  type SceneNode,
  type SceneTarget,
  type Shadow,
  type SizeMode,
  type SizeProps,
  type SizeValue,
  type StyleProps,
  setComponentBinding,
  setComponentDefaultVariant,
  setInstancePropertyValue,
  setVariantPropertyDefault,
  type TextAlign,
  type TextProps,
  textStyleValuesFromText,
  updateInteraction,
  type VariantId,
  walkNode,
} from "@webfm/model";
import {
  customFontOptions,
  FONT_OPTIONS,
  resolveCmsItem,
  resolveFillStyles,
  resolveInstanceBox,
} from "@webfm/render";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { activeSceneOf, useProjectStore } from "../../state/project-store";
import { useCodeModules } from "../code/code-registry";
import { ensureFontLoaded } from "../fonts";
import { Icon } from "../icons";
import { useUIStore } from "../ui-store";
import "./PropertiesPanel.css";

/* ------------------------------------------------------------------ helpers */

const SYSTEM_FONT_OPTIONS = FONT_OPTIONS.filter((option) => !option.google);
const GOOGLE_FONT_OPTIONS = FONT_OPTIONS.filter((option) => option.google);
const KNOWN_FONT_FAMILIES = new Set(FONT_OPTIONS.map((option) => option.family));
const FONT_WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900];

const SIZING_OPTIONS: Array<{ value: SizeMode; label: string }> = [
  { value: "fixed", label: "Fixed" },
  { value: "relative", label: "Relative" },
  { value: "fill", label: "Fill" },
  { value: "hug", label: "Fit Content" },
  { value: "viewport", label: "Viewport" },
];

const OVERFLOW_OPTIONS = [
  { value: "clip", label: "Clip" },
  { value: "hidden", label: "Hidden" },
  { value: "visible", label: "Visible" },
  { value: "scroll", label: "Scroll" },
] as const;

const OVERFLOW_AXIS_OPTIONS = [
  { value: "", label: "Auto" },
  { value: "clip", label: "Clip" },
  { value: "hidden", label: "Hidden" },
  { value: "visible", label: "Visible" },
  { value: "scroll", label: "Scroll" },
] as const;

const BLEND_MODE_OPTIONS = [
  { value: "normal", label: "Normal" },
  { value: "multiply", label: "Multiply" },
  { value: "screen", label: "Screen" },
  { value: "overlay", label: "Overlay" },
  { value: "darken", label: "Darken" },
  { value: "lighten", label: "Lighten" },
  { value: "color-dodge", label: "Color Dodge" },
  { value: "color-burn", label: "Color Burn" },
  { value: "hard-light", label: "Hard Light" },
  { value: "soft-light", label: "Soft Light" },
  { value: "difference", label: "Difference" },
  { value: "exclusion", label: "Exclusion" },
  { value: "hue", label: "Hue" },
  { value: "saturation", label: "Saturation" },
  { value: "color", label: "Color" },
  { value: "luminosity", label: "Luminosity" },
] as const;

const CURSOR_OPTIONS = [
  { value: "auto", label: "Auto" },
  { value: "default", label: "Default" },
  { value: "pointer", label: "Pointer" },
  { value: "text", label: "Text" },
  { value: "move", label: "Move" },
  { value: "grab", label: "Grab" },
  { value: "grabbing", label: "Grabbing" },
  { value: "crosshair", label: "Crosshair" },
  { value: "not-allowed", label: "Not allowed" },
] as const;

const USER_SELECT_OPTIONS = [
  { value: "auto", label: "Auto" },
  { value: "none", label: "None" },
  { value: "text", label: "Text" },
  { value: "all", label: "All" },
] as const;

const POSITION_MODE_OPTIONS = [
  { value: "relative", label: "Relative" },
  { value: "absolute", label: "Absolute" },
  { value: "fixed", label: "Fixed" },
  { value: "sticky", label: "Sticky" },
] as const;

const BORDER_STYLE_OPTIONS = [
  { value: "solid", label: "Solid" },
  { value: "dashed", label: "Dashed" },
  { value: "dotted", label: "Dotted" },
] as const;

const ALIGN_OPTIONS = [
  { value: "start", label: "Start" },
  { value: "center", label: "Center" },
  { value: "end", label: "End" },
  { value: "stretch", label: "Stretch" },
] as const;

const JUSTIFY_OPTIONS = [
  { value: "start", label: "Start" },
  { value: "center", label: "Center" },
  { value: "end", label: "End" },
  { value: "space-between", label: "Space Between" },
  { value: "space-around", label: "Space Around" },
  { value: "space-evenly", label: "Space Evenly" },
] as const;

const TEXT_ALIGN_OPTIONS = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
  { value: "justify", label: "Justify" },
] as const;

const IMAGE_FIT_OPTIONS = [
  { value: "fill", label: "Fill" },
  { value: "fit", label: "Fit" },
  { value: "crop", label: "Crop" },
] as const;

const STYLE_PROPERTIES = [
  { id: "fill", label: "Fill" },
  { id: "border", label: "Border" },
  { id: "radius", label: "Radius" },
  { id: "shadow", label: "Shadow" },
  { id: "rotate", label: "Rotate" },
  { id: "blur", label: "Blur" },
  { id: "backdropBlur", label: "Backdrop blur" },
  { id: "opacity", label: "Opacity" },
  { id: "blendMode", label: "Blend mode" },
  { id: "overflow", label: "Overflow" },
  { id: "userSelect", label: "User Select" },
] as const;

type StyleProperty = (typeof STYLE_PROPERTIES)[number]["id"];

const DEFAULT_STYLE_PROPERTIES: StyleProperty[] = ["fill", "overflow"];

const DEFAULT_BORDER: Border = { width: 1, color: "#ffffff", style: "solid" };
const BORDER_SIDE_OPTIONS: Array<{ value: BorderSide | "all"; label: string }> = [
  { value: "all", label: "All sides" },
  { value: "top", label: "Top" },
  { value: "right", label: "Right" },
  { value: "bottom", label: "Bottom" },
  { value: "left", label: "Left" },
];
const DEFAULT_SHADOW: Shadow = { x: 0, y: 4, blur: 12, spread: 0, color: "#000000", inset: false };

function clampNumber(value: number, min?: number, max?: number): number {
  let out = value;
  if (min !== undefined) out = Math.max(min, out);
  if (max !== undefined) out = Math.min(max, out);
  return out;
}

function formatNumber(value: number | null): string {
  return value === null ? "" : String(value);
}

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

const FILL_TYPE_OPTIONS = [
  { value: "solid", label: "Solid" },
  { value: "linear-gradient", label: "Linear" },
  { value: "radial-gradient", label: "Radial" },
  { value: "image", label: "Image" },
] as const;

function defaultFillForType(type: Fill["type"]): Fill {
  switch (type) {
    case "solid":
      return { type: "solid", color: "#ffffff", opacity: 1 };
    case "linear-gradient":
      return {
        type: "linear-gradient",
        angle: 180,
        stops: [
          { color: "#ffffff", position: 0 },
          { color: "#000000", position: 100 },
        ],
      };
    case "radial-gradient":
      return {
        type: "radial-gradient",
        stops: [
          { color: "#ffffff", position: 0 },
          { color: "#000000", position: 100 },
        ],
      };
    case "image":
      return { type: "image", assetId: null, src: "", fit: "fill", positionX: 50, positionY: 50 };
  }
}

function fillSummaryText(fill: Fill, assets: Asset[]): string {
  switch (fill.type) {
    case "solid":
      return `#${displayHex(fill.color)}`;
    case "linear-gradient":
      return "Linear gradient";
    case "radial-gradient":
      return "Radial gradient";
    case "image":
      if (!fill.assetId) return "Image";
      return assets.find((asset) => asset.id === fill.assetId)?.name ?? "Missing asset";
  }
}

function shadowKey(shadow: Shadow): string {
  return `${shadow.x}:${shadow.y}:${shadow.blur}:${shadow.spread}:${shadow.color}:${
    shadow.inset ? "inset" : "outset"
  }`;
}

function shadowSummary(shadow: Shadow): string {
  return `${shadow.x} ${shadow.y} ${shadow.blur} ${shadow.spread}${shadow.inset ? " Inset" : ""}`;
}

function withCurrent<T>(options: readonly T[], current: T): T[] {
  return options.includes(current) ? [...options] : [current, ...options];
}

function numericSize(size: SizeValue): number | null {
  if (size.mode !== "fixed" && size.mode !== "relative" && size.mode !== "viewport") return null;
  return size.value ?? (size.mode === "viewport" ? 100 : 0);
}

/* ---------------------------------------------------------- component props */

/**
 * One entry in the component Properties "+" menu. The name doubles as the new
 * property's name, matching the label the designer picked.
 */
interface ComponentPropertyOption {
  name: string;
  type: "text" | "color" | "number" | "boolean";
  path: string;
  defaultValue: string | number | boolean;
  control?: "text" | "textarea";
  min?: number;
  max?: number;
  step?: number;
}

/** Properties that make sense for the node kind being edited in the master. */
function componentPropertyOptions(
  node: SceneNode,
  box: BoxProps,
  text: TextProps["text"] | null,
  image: ImageProps["image"] | null,
): ComponentPropertyOption[] {
  const options: ComponentPropertyOption[] = [];

  if (node.type === "text" && text) {
    options.push(
      {
        name: "Text content",
        type: "text",
        path: "text.content",
        defaultValue: text.content,
        control: "text",
      },
      { name: "Text color", type: "color", path: "text.color", defaultValue: text.color },
      {
        name: "Font size",
        type: "number",
        path: "text.fontSize",
        defaultValue: text.fontSize,
        min: 1,
      },
    );
  }

  if (node.type === "image" && image) {
    options.push({
      name: "Alt text",
      type: "text",
      path: "image.alt",
      defaultValue: image.alt,
      control: "text",
    });
  }

  options.push(
    { name: "Visible", type: "boolean", path: "visible", defaultValue: node.visible },
    {
      name: "Opacity",
      type: "number",
      path: "style.opacity",
      defaultValue: box.style.opacity,
      min: 0,
      max: 1,
      step: 0.05,
    },
  );

  return options;
}

/** Shapes a menu choice into the model's discriminated property input union. */
function componentPropertyInput(option: ComponentPropertyOption): ComponentPropertyInput {
  switch (option.type) {
    case "boolean":
      return {
        name: option.name,
        type: "boolean",
        defaultValue: Boolean(option.defaultValue),
      };
    case "text":
      return {
        name: option.name,
        type: "text",
        defaultValue: String(option.defaultValue),
        control: option.control ?? "text",
      };
    case "color":
      return { name: option.name, type: "color", defaultValue: String(option.defaultValue) };
    case "number":
      return {
        name: option.name,
        type: "number",
        defaultValue: Number(option.defaultValue),
        ...(option.min !== undefined ? { min: option.min } : {}),
        ...(option.max !== undefined ? { max: option.max } : {}),
        ...(option.step !== undefined ? { step: option.step } : {}),
      };
  }
}

/* ----------------------------------------------------------------- sections */

interface SectionProps {
  title: string;
  children?: ReactNode;
  placeholder?: boolean;
  add?: ReactNode;
  showAdd?: boolean;
}

function Section({ title, children, placeholder = false, add, showAdd = true }: SectionProps) {
  return (
    <section className="wfm-section">
      <div className="wfm-section__header">
        <span className="wfm-section__title">{title}</span>
        {add ??
          (showAdd ? (
            <button
              type="button"
              className="wfm-section__add"
              disabled
              title={
                placeholder
                  ? `${title} is not in this build`
                  : `Add property to ${title} — not in this build`
              }
              aria-label={
                placeholder
                  ? `${title} is not in this build`
                  : `Add property to ${title} — not in this build`
              }
            >
              <Icon name="plus" size={12} />
            </button>
          ) : null)}
      </div>
      {children ? <div className="wfm-section__body">{children}</div> : null}
    </section>
  );
}

/* ------------------------------------------------------------------- inputs */

interface NumberFieldProps {
  value: number | null;
  onCommit: (value: number) => void;
  ariaLabel: string;
  className?: string;
  disabled?: boolean;
  min?: number;
  max?: number;
  step?: number;
}

function NumberField({
  value,
  onCommit,
  ariaLabel,
  className,
  disabled = false,
  min,
  max,
  step = 1,
}: NumberFieldProps) {
  const [draft, setDraft] = useState(() => formatNumber(value));
  const focused = useRef(false);
  const cancelled = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(formatNumber(value));
  }, [value]);

  const reset = () => setDraft(formatNumber(value));

  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed.length === 0) {
      reset();
      return;
    }
    const parsed = Number.parseFloat(trimmed);
    if (!Number.isFinite(parsed)) {
      reset();
      return;
    }
    const next = clampNumber(parsed, min, max);
    setDraft(formatNumber(next));
    if (next !== value) onCommit(next);
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      className={`wfm-field wfm-field--number${className ? ` ${className}` : ""}`}
      value={draft}
      disabled={disabled}
      aria-label={ariaLabel}
      onFocus={() => {
        focused.current = true;
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        focused.current = false;
        if (cancelled.current) {
          cancelled.current = false;
          reset();
          return;
        }
        commit();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.currentTarget.blur();
        } else if (event.key === "Escape") {
          cancelled.current = true;
          event.currentTarget.blur();
        } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          // Framer's number fields step with the arrow keys; Shift steps by 10.
          event.preventDefault();
          const parsed = Number.parseFloat(draft);
          const base = Number.isFinite(parsed) ? parsed : (value ?? 0);
          const delta = event.shiftKey ? step * 10 : step;
          const next = clampNumber(
            base + (event.key === "ArrowUp" ? delta : -delta),
            min,
            max,
          );
          setDraft(formatNumber(next));
          if (next !== value) onCommit(next);
        }
      }}
    />
  );
}

interface TextCommitFieldProps {
  value: string;
  onCommit: (value: string) => void;
  ariaLabel: string;
  className?: string;
  placeholder?: string;
  textarea?: boolean;
}

function TextCommitField({
  value,
  onCommit,
  ariaLabel,
  className,
  placeholder,
  textarea = false,
}: TextCommitFieldProps) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  const cancelled = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);

  const reset = () => setDraft(value);

  const handleFocus = () => {
    focused.current = true;
  };

  const handleChange = (next: string) => setDraft(next);

  const handleBlur = () => {
    focused.current = false;
    if (cancelled.current) {
      cancelled.current = false;
      reset();
      return;
    }
    const next = draft.trim();
    if (next !== value) onCommit(next);
  };

  const handleKeyDown = (event: { key: string; currentTarget: { blur: () => void } }) => {
    if (event.key === "Enter" && !textarea) {
      event.currentTarget.blur();
    } else if (event.key === "Escape") {
      cancelled.current = true;
      event.currentTarget.blur();
    }
  };

  const fieldClass = `wfm-field${className ? ` ${className}` : ""}`;

  if (textarea) {
    return (
      <textarea
        className={fieldClass}
        value={draft}
        aria-label={ariaLabel}
        placeholder={placeholder}
        rows={3}
        onFocus={handleFocus}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
      />
    );
  }

  return (
    <input
      type="text"
      className={fieldClass}
      value={draft}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onFocus={handleFocus}
      onChange={(event) => handleChange(event.target.value)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
    />
  );
}

interface HexFieldProps {
  color: string;
  onCommit: (color: string) => void;
  ariaLabel: string;
}

function HexField({ color, onCommit, ariaLabel }: HexFieldProps) {
  const [draft, setDraft] = useState(() => displayHex(color));
  const focused = useRef(false);
  const cancelled = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(displayHex(color));
  }, [color]);

  const reset = () => setDraft(displayHex(color));

  const commit = () => {
    const next = normalizeHex(draft);
    if (!next) {
      reset();
      return;
    }
    if (next !== normalizeHex(color)) onCommit(next);
  };

  return (
    <input
      type="text"
      className="wfm-pp__hex"
      value={draft}
      aria-label={ariaLabel}
      onFocus={() => {
        focused.current = true;
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        focused.current = false;
        if (cancelled.current) {
          cancelled.current = false;
          reset();
          return;
        }
        commit();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.currentTarget.blur();
        } else if (event.key === "Escape") {
          cancelled.current = true;
          event.currentTarget.blur();
        }
      }}
    />
  );
}

interface QuadFieldsProps {
  labels: readonly [string, string, string, string];
  values: readonly [number, number, number, number];
  onCommit: (index: number, value: number) => void;
  prefix: string;
}

function QuadFields({ labels, values, onCommit, prefix }: QuadFieldsProps) {
  return (
    <div className="wfm-pp__quad">
      {labels.map((label, index) => (
        <NumberField
          key={label}
          value={values[index] ?? 0}
          min={0}
          onCommit={(next) => onCommit(index, next)}
          ariaLabel={`${prefix} ${label}`}
          className="wfm-pp__quad-field"
        />
      ))}
    </div>
  );
}

/* --------------------------------------------------------------------- fill */

export interface FillRowProps {
  fill: Fill | null;
  onSet: (fill: Fill) => void;
  onClear: () => void;
  resolveAssetUrl?: (assetId: string) => string | null;
  ariaLabel?: string;
  /** Visible row label; page settings pass "Background". */
  label?: string;
  assets?: Asset[];
  /** Saved project colors offered inside the solid fill editor. */
  colorStyles?: ColorStyle[];
  onApplyColorStyle?: (style: ColorStyle) => void;
  onDetachColorStyle?: () => void;
}

interface GradientStopsEditorProps {
  stops: GradientStop[];
  ariaLabel: string;
  onChange: (stops: GradientStop[]) => void;
}

function GradientStopsEditor({ stops, ariaLabel, onChange }: GradientStopsEditorProps) {
  const update = (index: number, patch: Partial<GradientStop>) => {
    onChange(stops.map((stop, position) => (position === index ? { ...stop, ...patch } : stop)));
  };

  const remove = (index: number) => {
    if (stops.length <= 2) return;
    onChange(stops.filter((_stop, position) => position !== index));
  };

  const add = () => {
    const last = stops[stops.length - 1];
    if (!last) return;
    const previous = stops[stops.length - 2];
    // Copy the last stop at the midpoint toward 100%. When the last stop is
    // already there, use the midpoint of the last pair instead.
    let position = Math.round((last.position + 100) / 2);
    if (position <= last.position) {
      position = previous
        ? Math.round((previous.position + last.position) / 2)
        : Math.max(0, last.position - 10);
    }
    onChange([...stops, { color: last.color, position }].sort((a, b) => a.position - b.position));
  };

  return (
    <div className="wfm-pp__fill-stops">
      <span className="wfm-pp__fill-label">Stops</span>
      {stops.map((stop, index) => (
        <div key={`${stop.color}-${stop.position}`} className="wfm-pp__fill-stop">
          <input
            type="color"
            className="wfm-pp__swatch"
            value={colorInputValue(stop.color)}
            aria-label={`${ariaLabel} stop ${index + 1} color`}
            onChange={(event) => update(index, { color: event.target.value })}
          />
          <HexField
            color={stop.color}
            onCommit={(color) => update(index, { color })}
            ariaLabel={`${ariaLabel} stop ${index + 1} hex`}
          />
          <NumberField
            value={stop.position}
            min={0}
            max={100}
            onCommit={(position) => update(index, { position })}
            ariaLabel={`${ariaLabel} stop ${index + 1} position`}
            className="wfm-pp__fill-position"
          />
          <span className="wfm-pp__unit">%</span>
          <button
            type="button"
            className="wfm-remove"
            title={
              stops.length <= 2 ? "A gradient needs at least two stops" : "Remove gradient stop"
            }
            aria-label={`Remove ${ariaLabel.toLowerCase()} stop ${index + 1}`}
            disabled={stops.length <= 2}
            onClick={() => remove(index)}
          >
            <Icon name="close" size={12} />
          </button>
        </div>
      ))}
      <button type="button" className="wfm-pp__add-button" onClick={add}>
        <Icon name="plus" size={12} />
        Add stop
      </button>
    </div>
  );
}

export function FillRow({
  fill,
  onSet,
  onClear,
  resolveAssetUrl,
  ariaLabel = "Fill",
  label = "Fill",
  assets = [],
  colorStyles = [],
  onApplyColorStyle,
  onDetachColorStyle,
}: FillRowProps) {
  const uploadAsset = useProjectStore((state) => state.uploadAsset);
  const [expanded, setExpanded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const addSolid = () => {
    onSet(defaultFillForType("solid"));
    setExpanded(true);
  };

  const clear = () => {
    onClear();
    setExpanded(false);
  };

  const changeType = (type: Fill["type"]) => {
    if (fill?.type === type) return;
    onSet(defaultFillForType(type));
    setExpanded(true);
  };

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const uploaded = await uploadAsset(file);
      if (uploaded && fill?.type === "image") {
        onSet({ ...fill, assetId: uploaded.id, src: uploaded.url });
      }
    } finally {
      setUploading(false);
    }
  };

  if (!fill) {
    return (
      <div className="wfm-row">
        <span className="wfm-row__label">{label}</span>
        <button
          type="button"
          className="wfm-style-value wfm-pp__fill-summary"
          title={`Add ${label.toLowerCase()}`}
          aria-label={`Add ${label.toLowerCase()}`}
          onClick={addSolid}
        >
          <span className="wfm-swatch wfm-pp__swatch-empty" />
          <span className="wfm-pp__value-text">{`Add ${label.toLowerCase()}`}</span>
          <Icon name="plus" size={12} />
        </button>
      </div>
    );
  }

  const imageAsset =
    fill.type === "image" && fill.assetId
      ? assets.find((asset) => asset.id === fill.assetId)
      : undefined;
  const imageAssets = assets.filter((asset) => asset.mimeType.startsWith("image/"));
  // A linked solid fill shows its style name instead of the raw hex, matching
  // Framer's Fill row.
  const linkedColorStyle =
    fill.type === "solid" && fill.styleId
      ? colorStyles.find((style) => style.id === fill.styleId)
      : undefined;
  const summaryText = linkedColorStyle?.name ?? fillSummaryText(fill, assets);

  return (
    <>
      <div className="wfm-row">
        <span className="wfm-row__label">{label}</span>
        <button
          type="button"
          className="wfm-style-value wfm-pp__fill-summary"
          title={`Edit ${label.toLowerCase()}`}
          aria-expanded={expanded}
          aria-label={`${ariaLabel}: ${summaryText}`}
          onClick={() => setExpanded((current) => !current)}
        >
          <span className="wfm-swatch" style={resolveFillStyles(fill, resolveAssetUrl)} />
          <span className="wfm-pp__value-text">{summaryText}</span>
          <Icon
            name="chevron-right"
            size={10}
            className={`wfm-pp__fill-chevron${expanded ? " is-open" : ""}`}
          />
        </button>
        <button
          type="button"
          className="wfm-remove"
          title="Remove fill"
          aria-label="Remove fill"
          onClick={clear}
        >
          <Icon name="close" size={12} />
        </button>
      </div>

      {expanded ? (
        <div className="wfm-pp__fill-editor">
          <div className="wfm-pp__fill-control">
            <span className="wfm-pp__fill-label">Type</span>
            <select
              className="wfm-select wfm-row__grow"
              value={fill.type}
              aria-label={`${ariaLabel} type`}
              onChange={(event) => changeType(event.target.value as Fill["type"])}
            >
              {FILL_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {fill.type === "solid" ? (
            <>
              <div className="wfm-pp__fill-control">
                <span className="wfm-pp__fill-label">Color</span>
                <span className="wfm-style-value">
                  <input
                    type="color"
                    className="wfm-pp__swatch"
                    value={colorInputValue(fill.color)}
                    style={{ opacity: fill.opacity }}
                    aria-label={`${ariaLabel} color`}
                    onChange={(event) => onSet({ ...fill, color: event.target.value })}
                  />
                  <HexField
                    color={fill.color}
                    onCommit={(color) => onSet({ ...fill, color })}
                    ariaLabel={`${ariaLabel} hex`}
                  />
                </span>
              </div>
              <div className="wfm-pp__fill-control">
                <span className="wfm-pp__fill-label">Opacity</span>
                <input
                  type="range"
                  className="wfm-pp__slider"
                  min={0}
                  max={1}
                  step={0.01}
                  value={fill.opacity}
                  aria-label={`${ariaLabel} opacity`}
                  onChange={(event) => onSet({ ...fill, opacity: Number(event.target.value) })}
                />
                <NumberField
                  value={fill.opacity}
                  min={0}
                  max={1}
                  onCommit={(opacity) => onSet({ ...fill, opacity })}
                  ariaLabel={`${ariaLabel} opacity value`}
                  className="wfm-pp__fill-number"
                />
              </div>

              {colorStyles.length > 0 ? (
                <div className="wfm-pp__fill-control">
                  <span className="wfm-pp__fill-label">Styles</span>
                  <div className="wfm-pp__color-styles">
                    {colorStyles.map((style) => (
                      <button
                        key={style.id}
                        type="button"
                        className={`wfm-pp__color-style${
                          fill.styleId === style.id ? " is-linked" : ""
                        }`}
                        title={`Apply ${style.name}`}
                        aria-label={`Apply ${style.name}`}
                        aria-pressed={fill.styleId === style.id}
                        onClick={() => onApplyColorStyle?.(style)}
                      >
                        <span
                          className="wfm-pp__color-style-swatch"
                          style={resolveFillStyles({
                            type: "solid",
                            color: style.color,
                            opacity: style.opacity,
                          })}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {fill.styleId ? (
                <div className="wfm-pp__fill-control">
                  <span className="wfm-pp__fill-label" />
                  <span className="wfm-pp__linked-color">
                    <Icon name="link" size={11} />
                    <span className="wfm-pp__value-text">
                      {colorStyles.find((style) => style.id === fill.styleId)?.name ??
                        "Linked color style"}
                    </span>
                    <button type="button" className="wfm-pp__detach" onClick={onDetachColorStyle}>
                      Detach
                    </button>
                  </span>
                </div>
              ) : null}
            </>
          ) : null}

          {fill.type === "linear-gradient" ? (
            <>
              <div className="wfm-pp__fill-control">
                <span className="wfm-pp__fill-label">Angle</span>
                <NumberField
                  value={fill.angle}
                  onCommit={(angle) => onSet({ ...fill, angle })}
                  ariaLabel={`${ariaLabel} angle`}
                  className="wfm-pp__fill-number"
                />
                <span className="wfm-pp__unit">deg</span>
              </div>
              <GradientStopsEditor
                stops={fill.stops}
                ariaLabel={ariaLabel}
                onChange={(stops) => onSet({ ...fill, stops })}
              />
            </>
          ) : null}

          {fill.type === "radial-gradient" ? (
            <GradientStopsEditor
              stops={fill.stops}
              ariaLabel={ariaLabel}
              onChange={(stops) => onSet({ ...fill, stops })}
            />
          ) : null}

          {fill.type === "image" ? (
            <>
              <div
                className="wfm-pp__fill-preview"
                role="img"
                aria-label={`${ariaLabel} preview`}
                style={resolveFillStyles(fill, resolveAssetUrl)}
              />
              <div className="wfm-pp__fill-control">
                <span className="wfm-pp__fill-label">Asset</span>
                <select
                  className="wfm-select wfm-row__grow"
                  value={fill.assetId ?? ""}
                  aria-label={`${ariaLabel} asset`}
                  onChange={(event) => {
                    const assetId = event.target.value || null;
                    const asset = assetId
                      ? imageAssets.find((candidate) => candidate.id === assetId)
                      : undefined;
                    onSet({
                      ...fill,
                      assetId,
                      src: asset?.url ?? (assetId ? fill.src : ""),
                    });
                  }}
                >
                  <option value="">Select image…</option>
                  {fill.assetId && !imageAsset ? (
                    <option value={fill.assetId}>Missing asset</option>
                  ) : null}
                  {imageAssets.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="wfm-pp__fill-upload"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                >
                  {uploading ? "Uploading…" : "Upload"}
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  hidden
                  aria-label={`Upload ${ariaLabel.toLowerCase()} image`}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void upload(file);
                  }}
                />
              </div>
              <div className="wfm-pp__fill-control">
                <span className="wfm-pp__fill-label">Fit</span>
                <select
                  className="wfm-select wfm-row__grow"
                  value={fill.fit}
                  aria-label={`${ariaLabel} fit`}
                  onChange={(event) => onSet({ ...fill, fit: event.target.value as ImageFit })}
                >
                  {IMAGE_FIT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="wfm-pp__fill-control">
                <span className="wfm-pp__fill-label">Position</span>
                <div className="wfm-pp__fill-position-pair">
                  <NumberField
                    value={fill.positionX}
                    min={0}
                    max={100}
                    onCommit={(positionX) => onSet({ ...fill, positionX })}
                    ariaLabel={`${ariaLabel} position X`}
                    className="wfm-pp__fill-position"
                  />
                  <span className="wfm-pp__unit">%</span>
                  <NumberField
                    value={fill.positionY}
                    min={0}
                    max={100}
                    onCommit={(positionY) => onSet({ ...fill, positionY })}
                    ariaLabel={`${ariaLabel} position Y`}
                    className="wfm-pp__fill-position"
                  />
                  <span className="wfm-pp__unit">%</span>
                </div>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/* --------------------------------------------------------------- breakpoint */

interface BreakpointSectionProps {
  nodeId: NodeId;
  box: BoxProps;
}

function BreakpointSection({ nodeId, box }: BreakpointSectionProps) {
  const updateBox = useProjectStore((state) => state.updateBox);
  const project = useProjectStore((state) => state.project);
  const activePageId = useProjectStore((state) => state.activePageId);
  const activeBreakpointId = useProjectStore((state) => state.activeBreakpointId);
  const editingComponent = useProjectStore((state) => state.editingComponent);
  const linked = box.size.aspectRatio !== null && box.size.aspectRatio !== undefined;

  const scene = activeSceneOf(project, activePageId, editingComponent);
  const parent = scene && project ? findParent(scene.root, nodeId) : null;
  const parentLayout =
    parent && project
      ? resolveNodeProps<BoxProps>(parent, activeBreakpointId, project.breakpoints).layout.mode
      : "root";
  const fallbackPositionMode: PositionMode = parentLayout === "none" ? "absolute" : "relative";
  const positionMode = box.position.mode ?? fallbackPositionMode;

  const selectedSize = useUIStore((state) => state.selectedSize);
  // Fit/Fill layers show the size they actually render at, like Framer.
  const widthNumber =
    numericSize(box.size.width) ?? (selectedSize ? Math.round(selectedSize.width) : null);
  const heightNumber =
    numericSize(box.size.height) ?? (selectedSize ? Math.round(selectedSize.height) : null);
  const ratio =
    widthNumber !== null && heightNumber !== null && widthNumber > 0 && heightNumber > 0
      ? widthNumber / heightNumber
      : null;

  // Typing a number into a Fit/Fill field fixes that axis, as Framer does.
  const fixedMode = (size: SizeValue): SizeMode =>
    size.mode === "hug" || size.mode === "fill" ? "fixed" : size.mode;

  const lockedRatio = box.size.aspectRatio ?? ratio;

  const setAspectRatio = (value: number | null) => {
    const patch: DeepPartial<SizeProps> = { aspectRatio: value };
    if (value !== null && value > 0 && widthNumber !== null) {
      patch.height = {
        mode: fixedMode(box.size.height),
        value: Math.round(widthNumber / value),
      };
    }
    updateBox(nodeId, { size: patch });
  };

  const writeSize = (axis: "width" | "height", value: number) => {
    const current = box.size[axis];
    const next: SizeValue = { mode: fixedMode(current), value };
    const patch: DeepPartial<SizeProps> = {};
    if (linked && lockedRatio !== null) {
      if (axis === "width") {
        patch.width = next;
        patch.height = {
          mode: fixedMode(box.size.height),
          value: Math.round(value / lockedRatio),
        };
      } else {
        patch.width = {
          mode: fixedMode(box.size.width),
          value: Math.round(value * lockedRatio),
        };
        patch.height = next;
      }
    } else {
      patch[axis] = next;
    }
    updateBox(nodeId, { size: patch });
  };

  const writeMode = (axis: "width" | "height", mode: SizeMode) => {
    const current = box.size[axis];
    let next: SizeValue;
    if (mode === "viewport") {
      next = { mode, value: current.mode === "viewport" ? (current.value ?? 100) : 100 };
    } else if (mode === "fixed" || mode === "relative") {
      next = { mode, value: current.value ?? (mode === "relative" ? 100 : 0) };
    } else {
      next = { mode };
    }
    updateBox(nodeId, axis === "width" ? { size: { width: next } } : { size: { height: next } });
  };

  const clearSize = (key: "minWidth" | "maxWidth" | "minHeight" | "maxHeight") => {
    updateBox(nodeId, { size: { [key]: null } });
  };

  const minMaxField = (
    label: string,
    key: "minWidth" | "maxWidth" | "minHeight" | "maxHeight",
    unit: string,
  ) => {
    const value = box.size[key];
    return (
      <span className="wfm-pp__minmax-field">
        <NumberField
          value={value ?? null}
          min={0}
          onCommit={(next) => updateBox(nodeId, { size: { [key]: next } })}
          ariaLabel={label}
          className="wfm-pp__size-value"
        />
        <span className="wfm-pp__unit">{unit}</span>
        <button
          type="button"
          className="wfm-pp__clear"
          aria-label={`Clear ${label.toLowerCase()}`}
          title={`Clear ${label.toLowerCase()}`}
          disabled={value === undefined || value === null}
          onClick={() => clearSize(key)}
        >
          <Icon name="close" size={10} />
        </button>
      </span>
    );
  };

  return (
    <Section title="Breakpoint">
      <div className="wfm-row">
        <span className="wfm-row__label">Positioning</span>
        <select
          className="wfm-select wfm-row__grow"
          value={positionMode}
          aria-label="Positioning"
          onChange={(event) =>
            updateBox(nodeId, { position: { mode: event.target.value as PositionMode } })
          }
        >
          {POSITION_MODE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="wfm-row">
        <span className="wfm-row__label">Position</span>
        <NumberField
          value={box.position.x}
          onCommit={(value) => updateBox(nodeId, { position: { x: value } })}
          ariaLabel="Position X"
        />
        <span className="wfm-pp__unit">X</span>
        <NumberField
          value={box.position.y}
          onCommit={(value) => updateBox(nodeId, { position: { y: value } })}
          ariaLabel="Position Y"
        />
        <span className="wfm-pp__unit">Y</span>
      </div>

      <div className="wfm-pp__size-group">
        <div className="wfm-row">
          <span className="wfm-row__label">Width</span>
          <NumberField
            value={widthNumber}
            disabled={widthNumber === null}
            min={0}
            onCommit={(value) => writeSize("width", value)}
            ariaLabel="Width"
            className="wfm-pp__size-value"
          />
          <select
            className="wfm-select wfm-pp__size-select"
            value={box.size.width.mode}
            aria-label="Width sizing"
            onChange={(event) => writeMode("width", event.target.value as SizeMode)}
          >
            {SIZING_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="wfm-pp__link-row">
          <button
            type="button"
            className={`wfm-link-btn${linked ? " is-active" : ""}`}
            aria-pressed={linked}
            aria-label={linked ? "Unlink width and height" : "Link width and height"}
            title={linked ? "Unlink width and height" : "Link width and height"}
            disabled={ratio === null}
            onClick={() =>
              setAspectRatio(linked ? null : ratio !== null ? Number(ratio.toFixed(4)) : null)
            }
          >
            <Icon name="link" size={14} />
          </button>
        </div>

        <div className="wfm-row">
          <span className="wfm-row__label">Height</span>
          <NumberField
            value={heightNumber}
            disabled={heightNumber === null}
            min={0}
            onCommit={(value) => writeSize("height", value)}
            ariaLabel="Height"
            className="wfm-pp__size-value"
          />
          <select
            className="wfm-select wfm-pp__size-select"
            value={box.size.height.mode}
            aria-label="Height sizing"
            onChange={(event) => writeMode("height", event.target.value as SizeMode)}
          >
            {SIZING_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="wfm-row">
          <span className="wfm-row__label">Aspect</span>
          <NumberField
            value={box.size.aspectRatio ?? null}
            min={0.01}
            step={0.01}
            onCommit={(value) => setAspectRatio(value)}
            ariaLabel="Aspect ratio"
            className="wfm-pp__size-value"
          />
          <button
            type="button"
            className="wfm-pp__clear"
            aria-label="Clear aspect ratio"
            title="Clear aspect ratio"
            disabled={!linked}
            onClick={() => setAspectRatio(null)}
          >
            <Icon name="close" size={10} />
          </button>
        </div>

        <div className="wfm-pp__minmax">
          <div className="wfm-row">
            <span className="wfm-row__label">Min</span>
            {minMaxField("Min width", "minWidth", "W")}
            {minMaxField("Min height", "minHeight", "H")}
          </div>
          <div className="wfm-row">
            <span className="wfm-row__label">Max</span>
            {minMaxField("Max width", "maxWidth", "W")}
            {minMaxField("Max height", "maxHeight", "H")}
          </div>
        </div>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------- layout */

interface LayoutSectionProps {
  nodeId: NodeId;
  layout: LayoutProps;
}

function LayoutSection({ nodeId, layout }: LayoutSectionProps) {
  const updateBox = useProjectStore((state) => state.updateBox);
  const write = (patch: DeepPartial<LayoutProps>) => updateBox(nodeId, { layout: patch });

  return (
    <Section title="Layout">
      <div className="wfm-row">
        <span className="wfm-row__label">Layout</span>
        <select
          className="wfm-select wfm-row__grow"
          value={layout.mode}
          aria-label="Layout mode"
          onChange={(event) => write({ mode: event.target.value as LayoutProps["mode"] })}
        >
          <option value="none">None</option>
          <option value="stack">Stack</option>
          <option value="grid">Grid</option>
        </select>
      </div>

      {layout.mode === "stack" ? (
        <>
          <div className="wfm-row">
            <span className="wfm-row__label">Direction</span>
            <select
              className="wfm-select wfm-row__grow"
              value={layout.direction}
              aria-label="Stack direction"
              onChange={(event) =>
                write({ direction: event.target.value as LayoutProps["direction"] })
              }
            >
              <option value="horizontal">Horizontal</option>
              <option value="vertical">Vertical</option>
            </select>
          </div>

          <div className="wfm-row">
            <span className="wfm-row__label">Gap</span>
            <NumberField
              value={layout.gap}
              min={0}
              onCommit={(value) => write({ gap: value })}
              ariaLabel="Gap"
              className="wfm-row__grow"
            />
            <span className="wfm-pp__unit">PX</span>
          </div>

          <div className="wfm-row">
            <span className="wfm-row__label">Padding</span>
            <QuadFields
              labels={["top", "right", "bottom", "left"]}
              values={[
                layout.padding.top,
                layout.padding.right,
                layout.padding.bottom,
                layout.padding.left,
              ]}
              prefix="Padding"
              onCommit={(index, value) => {
                const keys = ["top", "right", "bottom", "left"] as const;
                const key = keys[index];
                if (key) write({ padding: { [key]: value } });
              }}
            />
          </div>

          <div className="wfm-row">
            <span className="wfm-row__label">Align</span>
            <select
              className="wfm-select wfm-row__grow"
              value={layout.align}
              aria-label="Align"
              onChange={(event) => write({ align: event.target.value as LayoutProps["align"] })}
            >
              {ALIGN_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="wfm-row">
            <span className="wfm-row__label">Justify</span>
            <select
              className="wfm-select wfm-row__grow"
              value={layout.justify}
              aria-label="Justify"
              onChange={(event) => write({ justify: event.target.value as LayoutProps["justify"] })}
            >
              {JUSTIFY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="wfm-row">
            <span className="wfm-row__label">Wrap</span>
            <button
              type="button"
              className={`wfm-pp__switch${layout.wrap ? " is-on" : ""}`}
              aria-pressed={layout.wrap}
              aria-label="Wrap"
              title="Wrap"
              onClick={() => write({ wrap: !layout.wrap })}
            />
          </div>
        </>
      ) : null}

      {layout.mode === "grid" ? (
        <>
          <div className="wfm-row">
            <span className="wfm-row__label">Columns</span>
            <NumberField
              value={layout.grid.columns}
              min={1}
              onCommit={(value) => write({ grid: { columns: Math.round(value) } })}
              ariaLabel="Grid columns"
              className="wfm-row__grow"
            />
          </div>

          <div className="wfm-row">
            <span className="wfm-row__label">Rows</span>
            <NumberField
              value={layout.grid.rows}
              min={1}
              onCommit={(value) => write({ grid: { rows: Math.round(value) } })}
              ariaLabel="Grid rows"
              className="wfm-row__grow"
            />
          </div>

          <div className="wfm-row">
            <span className="wfm-row__label">Column gap</span>
            <NumberField
              value={layout.grid.columnGap}
              min={0}
              onCommit={(value) => write({ grid: { columnGap: value } })}
              ariaLabel="Column gap"
              className="wfm-row__grow"
            />
            <span className="wfm-pp__unit">PX</span>
          </div>

          <div className="wfm-row">
            <span className="wfm-row__label">Row gap</span>
            <NumberField
              value={layout.grid.rowGap}
              min={0}
              onCommit={(value) => write({ grid: { rowGap: value } })}
              ariaLabel="Row gap"
              className="wfm-row__grow"
            />
            <span className="wfm-pp__unit">PX</span>
          </div>
        </>
      ) : null}
    </Section>
  );
}

/* --------------------------------------------------------------- typography */

interface TypographySectionProps {
  node: SceneNode;
  breakpointId: BreakpointId;
  breakpoints: Breakpoint[];
}

function TypographySection({ node, breakpointId, breakpoints }: TypographySectionProps) {
  const updateText = useProjectStore((state) => state.updateText);
  const applyTextStyle = useProjectStore((state) => state.applyTextStyle);
  const project = useProjectStore((state) => state.project);

  if (node.type !== "text") {
    return (
      <Section title="Typography">
        <div className="wfm-row">
          <span className="wfm-row__label">Base</span>
          <input
            type="text"
            className="wfm-field wfm-field--number"
            value="16"
            disabled
            aria-label="Base font size — not editable for frames"
          />
          <span className="wfm-pp__unit">PX</span>
          <div className="wfm-stepper">
            <button
              type="button"
              className="wfm-stepper__button"
              disabled
              aria-label="Decrease font size — not in this build"
            >
              <Icon name="minus" size={14} />
            </button>
            <button
              type="button"
              className="wfm-stepper__button"
              disabled
              aria-label="Increase font size — not in this build"
            >
              <Icon name="plus" size={14} />
            </button>
          </div>
        </div>
      </Section>
    );
  }

  const props = resolveNodeProps<BoxProps & TextProps>(node, breakpointId, breakpoints);
  const text = props.text;
  // Uploaded families join the known set so the selected custom family does
  // not also appear as the "unknown" fallback option.
  const customFonts = customFontOptions({ fonts: project?.fonts ?? [] });
  const knownFontFamilies = new Set(KNOWN_FONT_FAMILIES);
  for (const option of customFonts) knownFontFamilies.add(option.family);
  const colorStyles = project?.colorStyles ?? [];
  const textStyles = project?.textStyles ?? [];
  const linkedColorStyle = props.colorStyleId
    ? colorStyles.find((style) => style.id === props.colorStyleId)
    : undefined;
  const linkedTextStyle = props.textStyleId
    ? textStyles.find((style) => style.id === props.textStyleId)
    : undefined;
  const lineHeightAuto = text.lineHeight === "auto";
  const lineHeightValue = text.lineHeight === "auto" ? null : text.lineHeight;

  // Detaching freezes the resolved typography at the active breakpoint, like
  // the color Detach, so later style edits cannot flow through the base.
  const detachTextStyle = (): void => {
    updateText(node.id, {
      text: textStyleValuesFromText(text),
      textStyleId: null,
    });
  };

  return (
    <Section title="Typography">
      <div className="wfm-row">
        <span className="wfm-row__label">Text style</span>
        <select
          className="wfm-select wfm-row__grow"
          value={linkedTextStyle?.id ?? ""}
          aria-label="Text style"
          onChange={(event) => {
            const nextId = event.target.value;
            if (nextId === "") {
              detachTextStyle();
            } else {
              const style = textStyles.find((candidate) => candidate.id === nextId);
              if (style) ensureFontLoaded(style.values.fontFamily);
              applyTextStyle(nextId);
            }
          }}
        >
          <option value="">None</option>
          {textStyles.map((style) => (
            <option key={style.id} value={style.id}>
              {style.name}
            </option>
          ))}
        </select>
      </div>

      {props.textStyleId ? (
        <div className="wfm-row">
          <span className="wfm-row__label" />
          <span className="wfm-pp__linked-color">
            <Icon name="link" size={11} />
            <span className="wfm-pp__value-text">
              {linkedTextStyle?.name ?? "Linked text style"}
            </span>
            <button type="button" className="wfm-pp__detach" onClick={detachTextStyle}>
              Detach
            </button>
          </span>
        </div>
      ) : null}

      <div className="wfm-row">
        <span className="wfm-row__label">Font</span>
        <select
          className="wfm-select wfm-row__grow"
          value={text.fontFamily}
          aria-label="Font family"
          onChange={(event) => {
            const family = event.target.value;
            ensureFontLoaded(family);
            updateText(node.id, { text: { fontFamily: family }, textStyleId: null });
          }}
        >
          {knownFontFamilies.has(text.fontFamily) ? null : (
            <option value={text.fontFamily}>{text.fontFamily}</option>
          )}
          <optgroup label="System">
            {SYSTEM_FONT_OPTIONS.map((option) => (
              <option key={option.family} value={option.family}>
                {option.family}
              </option>
            ))}
          </optgroup>
          {customFonts.length > 0 ? (
            <optgroup label="Custom">
              {customFonts.map((option) => (
                <option key={option.family} value={option.family}>
                  {option.family}
                </option>
              ))}
            </optgroup>
          ) : null}
          <optgroup label="Google Fonts">
            {GOOGLE_FONT_OPTIONS.map((option) => (
              <option key={option.family} value={option.family}>
                {option.family}
              </option>
            ))}
          </optgroup>
        </select>
      </div>

      <div className="wfm-row">
        <span className="wfm-row__label">Base</span>
        <NumberField
          value={text.fontSize}
          min={1}
          max={512}
          onCommit={(value) =>
            updateText(node.id, { text: { fontSize: value }, textStyleId: null })
          }
          ariaLabel="Font size"
        />
        <span className="wfm-pp__unit">PX</span>
        <div className="wfm-stepper">
          <button
            type="button"
            className="wfm-stepper__button"
            aria-label="Decrease font size"
            onClick={() =>
              updateText(node.id, {
                text: { fontSize: Math.max(1, text.fontSize - 1) },
                textStyleId: null,
              })
            }
          >
            <Icon name="minus" size={14} />
          </button>
          <button
            type="button"
            className="wfm-stepper__button"
            aria-label="Increase font size"
            onClick={() =>
              updateText(node.id, { text: { fontSize: text.fontSize + 1 }, textStyleId: null })
            }
          >
            <Icon name="plus" size={14} />
          </button>
        </div>
      </div>

      <div className="wfm-row">
        <span className="wfm-row__label">Weight</span>
        <select
          className="wfm-select wfm-row__grow"
          value={text.fontWeight}
          aria-label="Font weight"
          onChange={(event) =>
            updateText(node.id, {
              text: { fontWeight: Number(event.target.value) },
              textStyleId: null,
            })
          }
        >
          {withCurrent(FONT_WEIGHTS, text.fontWeight).map((weight) => (
            <option key={weight} value={weight}>
              {weight}
            </option>
          ))}
        </select>
      </div>

      <div className="wfm-row">
        <span className="wfm-row__label">Line height</span>
        <select
          className="wfm-select wfm-pp__unit-select"
          value={lineHeightAuto ? "auto" : "px"}
          aria-label="Line height unit"
          onChange={(event) => {
            if (event.target.value === "auto") {
              updateText(node.id, { text: { lineHeight: "auto" }, textStyleId: null });
            } else {
              updateText(node.id, {
                text: { lineHeight: lineHeightValue ?? Math.round(text.fontSize * 1.5) },
                textStyleId: null,
              });
            }
          }}
        >
          <option value="auto">Auto</option>
          <option value="px">PX</option>
        </select>
        {lineHeightAuto ? null : (
          <NumberField
            value={lineHeightValue}
            min={1}
            onCommit={(value) =>
              updateText(node.id, { text: { lineHeight: value }, textStyleId: null })
            }
            ariaLabel="Line height"
            className="wfm-row__grow"
          />
        )}
      </div>

      <div className="wfm-row">
        <span className="wfm-row__label">Letter spacing</span>
        <NumberField
          value={text.letterSpacing}
          onCommit={(value) =>
            updateText(node.id, { text: { letterSpacing: value }, textStyleId: null })
          }
          ariaLabel="Letter spacing"
          className="wfm-row__grow"
        />
        <span className="wfm-pp__unit">PX</span>
      </div>

      <div className="wfm-row">
        <span className="wfm-row__label">Paragraph</span>
        <NumberField
          value={text.paragraphSpacing ?? 0}
          min={0}
          onCommit={(value) =>
            updateText(node.id, { text: { paragraphSpacing: value }, textStyleId: null })
          }
          ariaLabel="Paragraph spacing"
          className="wfm-row__grow"
        />
        <span className="wfm-pp__unit">PX</span>
      </div>

      <div className="wfm-row">
        <span className="wfm-row__label">Color</span>
        <span className="wfm-style-value">
          <input
            type="color"
            className="wfm-pp__swatch"
            value={colorInputValue(text.color)}
            aria-label="Text color"
            onChange={(event) =>
              updateText(node.id, {
                text: { color: event.target.value },
                colorStyleId: null,
                textStyleId: null,
              })
            }
          />
          <HexField
            color={text.color}
            onCommit={(color) =>
              updateText(node.id, { text: { color }, colorStyleId: null, textStyleId: null })
            }
            ariaLabel="Text color hex"
          />
        </span>
      </div>

      {colorStyles.length > 0 ? (
        <div className="wfm-row">
          <span className="wfm-row__label">Styles</span>
          <div className="wfm-pp__color-styles">
            {colorStyles.map((style) => (
              <button
                key={style.id}
                type="button"
                className={`wfm-pp__color-style${
                  props.colorStyleId === style.id ? " is-linked" : ""
                }`}
                title={`Apply ${style.name}`}
                aria-label={`Apply ${style.name}`}
                aria-pressed={props.colorStyleId === style.id}
                onClick={() =>
                  updateText(node.id, {
                    text: { color: style.color },
                    colorStyleId: style.id,
                  })
                }
              >
                <span
                  className="wfm-pp__color-style-swatch"
                  style={resolveFillStyles({
                    type: "solid",
                    color: style.color,
                    opacity: style.opacity,
                  })}
                />
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {props.colorStyleId ? (
        <div className="wfm-row">
          <span className="wfm-row__label" />
          <span className="wfm-pp__linked-color">
            <Icon name="link" size={11} />
            <span className="wfm-pp__value-text">
              {linkedColorStyle?.name ?? "Linked color style"}
            </span>
            <button
              type="button"
              className="wfm-pp__detach"
              onClick={() =>
                // Freeze the resolved color at this breakpoint, like the fill
                // Detach, so later style edits cannot flow through the base.
                updateText(node.id, { text: { color: text.color }, colorStyleId: null })
              }
            >
              Detach
            </button>
          </span>
        </div>
      ) : null}

      <div className="wfm-row">
        <span className="wfm-row__label">Align</span>
        <select
          className="wfm-select wfm-row__grow"
          value={text.align}
          aria-label="Text alignment"
          onChange={(event) =>
            updateText(node.id, { text: { align: event.target.value as TextAlign }, textStyleId: null })
          }
        >
          {TEXT_ALIGN_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="wfm-row">
        <span className="wfm-row__label">Style</span>
        <div className="wfm-pp__toggles">
          <button
            type="button"
            className={`wfm-pp__text-toggle${text.italic ? " is-active" : ""}`}
            aria-pressed={text.italic}
            aria-label="Italic"
            title="Italic"
            onClick={() =>
              updateText(node.id, { text: { italic: !text.italic }, textStyleId: null })
            }
          >
            I
          </button>
          <button
            type="button"
            className={`wfm-pp__text-toggle${
              text.textDecoration === "underline" ? " is-active" : ""
            }`}
            aria-pressed={text.textDecoration === "underline"}
            aria-label="Underline"
            title="Underline"
            onClick={() =>
              updateText(node.id, {
                text: {
                  textDecoration: text.textDecoration === "underline" ? "none" : "underline",
                },
                textStyleId: null,
              })
            }
          >
            U
          </button>
          <button
            type="button"
            className={`wfm-pp__text-toggle${
              text.textTransform === "uppercase" ? " is-active" : ""
            }`}
            aria-pressed={text.textTransform === "uppercase"}
            aria-label="Uppercase"
            title="Uppercase"
            onClick={() =>
              updateText(node.id, {
                text: {
                  textTransform: text.textTransform === "uppercase" ? "none" : "uppercase",
                },
                textStyleId: null,
              })
            }
          >
            AA
          </button>
        </div>
      </div>
    </Section>
  );
}

/* -------------------------------------------------------------------- image */

interface ImageSectionProps {
  node: ImageNode;
  project: Project;
  breakpointId: BreakpointId;
}

function ImageSection({ node, project, breakpointId }: ImageSectionProps) {
  const updateImage = useProjectStore((state) => state.updateImage);
  const updateBox = useProjectStore((state) => state.updateBox);
  const uploadAsset = useProjectStore((state) => state.uploadAsset);
  const fileRef = useRef<HTMLInputElement>(null);

  const props = resolveNodeProps<BoxProps & ImageProps>(node, breakpointId, project.breakpoints);
  const image = props.image;
  const asset = image.assetId
    ? project.assets.find((candidate) => candidate.id === image.assetId)
    : undefined;
  const src = asset?.url ?? image.src;
  const intrinsic =
    asset?.width !== undefined &&
    asset.width > 0 &&
    asset.height !== undefined &&
    asset.height > 0
      ? { width: asset.width, height: asset.height }
      : null;

  const replaceImage = async (file: File) => {
    const uploaded = await uploadAsset(file);
    if (uploaded) {
      updateImage(node.id, { image: { assetId: uploaded.id, src: uploaded.url } });
    }
  };

  return (
    <Section title="Image">
      <div className="wfm-pp__image-preview">
        {src ? <img src={src} alt={image.alt || node.name} /> : <span>No image</span>}
      </div>

      <button type="button" className="wfm-path-button" onClick={() => fileRef.current?.click()}>
        <Icon name="image" size={14} />
        <span>Replace</span>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        aria-label="Replace image"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void replaceImage(file);
        }}
      />

      {intrinsic ? (
        <button
          type="button"
          className="wfm-path-button"
          title={`Set ${intrinsic.width} × ${intrinsic.height}`}
          onClick={() =>
            updateBox(node.id, {
              size: {
                width: { mode: "fixed", value: intrinsic.width },
                height: { mode: "fixed", value: intrinsic.height },
              },
            })
          }
        >
          <Icon name="image" size={14} />
          <span>Intrinsic size</span>
        </button>
      ) : null}

      <div className="wfm-row">
        <span className="wfm-row__label">Alt</span>
        <TextCommitField
          value={image.alt}
          onCommit={(alt) => updateImage(node.id, { image: { alt } })}
          ariaLabel="Image alt text"
          className="wfm-row__grow"
        />
      </div>

      <div className="wfm-row">
        <span className="wfm-row__label">Fit</span>
        <select
          className="wfm-select wfm-row__grow"
          value={image.fit}
          aria-label="Image fit"
          onChange={(event) =>
            updateImage(node.id, {
              image: { fit: event.target.value as ImageProps["image"]["fit"] },
            })
          }
        >
          {IMAGE_FIT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="wfm-row">
        <span className="wfm-row__label">Position</span>
        <NumberField
          value={image.positionX}
          min={0}
          max={100}
          onCommit={(value) => updateImage(node.id, { image: { positionX: value } })}
          ariaLabel="Image position X"
        />
        <span className="wfm-pp__unit">X</span>
        <NumberField
          value={image.positionY}
          min={0}
          max={100}
          onCommit={(value) => updateImage(node.id, { image: { positionY: value } })}
          ariaLabel="Image position Y"
        />
        <span className="wfm-pp__unit">Y</span>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------- styles */

interface StylePropertiesMenuProps {
  visible: StyleProperty[];
  onToggle: (property: StyleProperty) => void;
}

function StylePropertiesMenu({ visible, onToggle }: StylePropertiesMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        wrapper.current &&
        event.target instanceof Node &&
        !wrapper.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <span className="wfm-pp__menu-wrap" ref={wrapper}>
      <button
        type="button"
        className="wfm-section__add"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Add property"
        title="Add property"
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="plus" size={14} />
      </button>
      {open ? (
        <div className="wfm-pp__prop-menu" role="menu">
          {STYLE_PROPERTIES.map((property) => (
            <button
              key={property.id}
              type="button"
              role="menuitemcheckbox"
              aria-checked={visible.includes(property.id)}
              className="wfm-pp__prop-item"
              onClick={() => {
                onToggle(property.id);
                setOpen(false);
              }}
            >
              <span className="wfm-pp__prop-check">
                {visible.includes(property.id) ? <Icon name="check" size={12} /> : null}
              </span>
              {property.label}
            </button>
          ))}
        </div>
      ) : null}
    </span>
  );
}

interface OpacityControlProps {
  opacity: number;
  onChange: (opacity: number) => void;
}

function OpacityControl({ opacity, onChange }: OpacityControlProps) {
  const percent = Math.round(opacity * 100);
  const [draft, setDraft] = useState(percent);
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(percent);
  }, [percent]);

  const commit = (value: number) => {
    const next = clampNumber(Math.round(value), 0, 100);
    setDraft(next);
    if (next !== percent) onChange(next / 100);
  };

  return (
    <div className="wfm-row">
      <span className="wfm-row__label">Opacity</span>
      <input
        type="range"
        className="wfm-pp__slider"
        min={0}
        max={100}
        value={draft}
        aria-label="Opacity"
        onFocus={() => {
          focused.current = true;
        }}
        onChange={(event) => setDraft(Number(event.target.value))}
        onPointerUp={() => commit(draft)}
        onKeyUp={() => commit(draft)}
        onBlur={() => {
          focused.current = false;
          commit(draft);
        }}
      />
      <NumberField
        value={draft}
        min={0}
        max={100}
        onCommit={commit}
        ariaLabel="Opacity percent"
        className="wfm-pp__opacity-number"
      />
      <span className="wfm-pp__unit">%</span>
    </div>
  );
}

interface BorderControlProps {
  border: Border | null;
  onChange: (border: Border) => void;
}

function BorderControl({ border, onChange }: BorderControlProps) {
  const value = border ?? DEFAULT_BORDER;
  const [side, setSide] = useState<BorderSide | "all">("all");
  const override = side === "all" ? undefined : value.sides?.[side];
  const effective: BorderSideValues = {
    width: override?.width ?? value.width,
    color: override?.color ?? value.color,
    style: override?.style ?? value.style,
  };

  const write = (patch: Partial<BorderSideValues>) => {
    if (side === "all") {
      onChange({ ...value, ...patch });
      return;
    }
    onChange({
      ...value,
      sides: {
        ...value.sides,
        [side]: { ...(value.sides?.[side] ?? {}), ...patch },
      },
    });
  };

  const resetSide = () => {
    if (side === "all" || !value.sides?.[side]) return;
    const sides = { ...value.sides };
    delete sides[side];
    const next: Border = { ...value };
    if (Object.keys(sides).length > 0) next.sides = sides;
    else delete next.sides;
    onChange(next);
  };

  return (
    <>
      <div className="wfm-row">
        <span className="wfm-row__label">Border</span>
        <NumberField
          value={effective.width}
          min={0}
          onCommit={(width) => write({ width })}
          ariaLabel="Border width"
          className="wfm-row__grow"
        />
        <select
          className="wfm-select wfm-pp__unit-select"
          value={effective.style}
          aria-label="Border style"
          onChange={(event) => write({ style: event.target.value as Border["style"] })}
        >
          {BORDER_STYLE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="wfm-row">
        <span className="wfm-row__label">Color</span>
        <span className="wfm-style-value">
          <input
            type="color"
            className="wfm-pp__swatch"
            value={colorInputValue(effective.color)}
            aria-label="Border color"
            onChange={(event) => write({ color: event.target.value })}
          />
          <HexField
            color={effective.color}
            onCommit={(color) => write({ color })}
            ariaLabel="Border color hex"
          />
        </span>
      </div>

      <div className="wfm-row">
        <span className="wfm-row__label">Sides</span>
        <select
          className="wfm-select wfm-row__grow"
          value={side}
          aria-label="Border side"
          onChange={(event) => setSide(event.target.value as BorderSide | "all")}
        >
          {BORDER_SIDE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="wfm-remove"
          disabled={side === "all" || !override}
          title="Reset side border"
          aria-label="Reset side border"
          onClick={resetSide}
        >
          <Icon name="close" size={12} />
        </button>
      </div>
    </>
  );
}

interface RadiusControlProps {
  radius: StyleProps["radius"];
  onCommit: (index: number, value: number) => void;
}

function RadiusControl({ radius, onCommit }: RadiusControlProps) {
  return (
    <div className="wfm-row">
      <span className="wfm-row__label">Radius</span>
      <QuadFields
        labels={["top left", "top right", "bottom right", "bottom left"]}
        values={[radius.topLeft, radius.topRight, radius.bottomRight, radius.bottomLeft]}
        prefix="Radius"
        onCommit={onCommit}
      />
    </div>
  );
}

interface ShapeControlProps {
  clip: NonNullable<StyleProps["clip"]>;
  onChange: (clip: NonNullable<StyleProps["clip"]>) => void;
}

function ShapeControl({ clip, onChange }: ShapeControlProps) {
  if (clip.type === "polygon") {
    return (
      <div className="wfm-row">
        <span className="wfm-row__label">Sides</span>
        <NumberField
          value={clip.sides}
          ariaLabel="Polygon sides"
          min={3}
          max={64}
          onCommit={(value) => onChange({ ...clip, sides: Math.round(value) })}
        />
      </div>
    );
  }
  return (
    <>
      <div className="wfm-row">
        <span className="wfm-row__label">Points</span>
        <NumberField
          value={clip.points}
          ariaLabel="Star points"
          min={3}
          max={64}
          onCommit={(value) => onChange({ ...clip, points: Math.round(value) })}
        />
      </div>
      <div className="wfm-row">
        <span className="wfm-row__label">Ratio</span>
        <NumberField
          value={Math.round(clip.innerRadius * 100)}
          ariaLabel="Star ratio"
          min={5}
          max={100}
          onCommit={(value) => onChange({ ...clip, innerRadius: value / 100 })}
        />
      </div>
    </>
  );
}

interface ShadowControlProps {
  shadows: Shadow[];
  onAdd: () => void;
  onRemove: (index: number) => void;
}

function ShadowControl({ shadows, onAdd, onRemove }: ShadowControlProps) {
  return (
    <>
      {shadows.map((shadow, index) => (
        <div className="wfm-pp__shadow-row" key={shadowKey(shadow)}>
          <span className="wfm-style-value">
            <span className="wfm-swatch" style={{ background: shadow.color }} />
            <span className="wfm-pp__value-text">{shadowSummary(shadow)}</span>
          </span>
          <button
            type="button"
            className="wfm-remove"
            title="Remove shadow"
            aria-label="Remove shadow"
            onClick={() => onRemove(index)}
          >
            <Icon name="close" size={12} />
          </button>
        </div>
      ))}
      <button type="button" className="wfm-pp__add-button" onClick={onAdd}>
        <Icon name="plus" size={12} />
        Add shadow
      </button>
    </>
  );
}

const STYLE_OVERRIDE_LABELS: Partial<Record<keyof StyleProps, string>> = {
  fill: "Fill",
  border: "Border",
  radius: "Radius",
  shadows: "Shadow",
  opacity: "Opacity",
  overflow: "Overflow",
  overflowX: "Overflow X",
  overflowY: "Overflow Y",
  blendMode: "Blend mode",
  rotate: "Rotate",
  clip: "Clip",
  blur: "Blur",
  backdropBlur: "Backdrop blur",
  cursor: "Cursor",
  userSelect: "User select",
};

interface StylesSectionProps {
  nodeId: NodeId;
  style: StyleProps;
  project: Project;
  /** Overrides the default `updateBox` write, e.g. for instance style overrides. */
  writeStyle?: (patch: DeepPartial<StyleProps>) => void;
  /** True when the layer has style overrides at the active breakpoint. */
  overridden?: boolean;
  /** Top-level properties overridden at the active breakpoint. */
  overriddenKeys?: Array<keyof StyleProps>;
  /** Clears the active breakpoint's overrides; omitted for regular layers. */
  onReset?: () => void;
  /** Removes one style property from the active override layer. */
  onResetProperty?: (property: keyof StyleProps) => void;
}

function StylesSection({
  nodeId,
  style,
  project,
  writeStyle,
  overridden = false,
  overriddenKeys = [],
  onReset,
  onResetProperty,
}: StylesSectionProps) {
  const updateBox = useProjectStore((state) => state.updateBox);
  const [visibility, setVisibility] = useState<Record<string, StyleProperty[]>>({});
  const visible = visibility[nodeId] ?? DEFAULT_STYLE_PROPERTIES;

  const write =
    writeStyle ?? ((patch: DeepPartial<StyleProps>) => updateBox(nodeId, { style: patch }));
  const resolveAssetUrl = (assetId: string) =>
    project.assets.find((asset) => asset.id === assetId)?.url ?? null;

  const toggleProperty = (property: StyleProperty) => {
    setVisibility((current) => {
      const currentVisible = current[nodeId] ?? DEFAULT_STYLE_PROPERTIES;
      const next = currentVisible.includes(property)
        ? currentVisible.filter((candidate) => candidate !== property)
        : [...currentVisible, property];
      return { ...current, [nodeId]: next };
    });
  };

  return (
    <Section
      title="Styles"
      add={
        <span className="wfm-pp__styles-actions">
          {overridden ? <span className="wfm-pp__override-badge">Overridden</span> : null}
          {onReset ? (
            <button
              type="button"
              className="wfm-remove wfm-pp__property-reset"
              disabled={!overridden}
              title={
                overridden
                  ? "Reset style overrides at this breakpoint"
                  : "No style overrides at this breakpoint"
              }
              aria-label="Reset style overrides"
              onClick={onReset}
            >
              <Icon name="close" size={12} />
            </button>
          ) : null}
          <StylePropertiesMenu visible={visible} onToggle={toggleProperty} />
        </span>
      }
    >
      {onResetProperty && overriddenKeys.length > 0 ? (
        <div className="wfm-row">
          <span className="wfm-row__label">Overrides</span>
          <select
            className="wfm-select wfm-row__grow"
            value=""
            aria-label="Reset style property"
            onChange={(event) => {
              const property = event.target.value as keyof StyleProps;
              if (property) onResetProperty(property);
            }}
          >
            <option value="">Reset property…</option>
            {overriddenKeys.map((property) => (
              <option key={property} value={property}>
                {STYLE_OVERRIDE_LABELS[property] ?? property}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {visible.includes("fill") ? (
        <FillRow
          fill={style.fill}
          onSet={(fill) => {
            // Editing a solid fill manually detaches it from its color style.
            // The current color and opacity are kept.
            if (fill.type === "solid") write({ fill: { ...fill, styleId: null } });
            else write({ fill });
          }}
          onClear={() => write({ fill: null })}
          resolveAssetUrl={resolveAssetUrl}
          assets={project.assets}
          colorStyles={project.colorStyles}
          onApplyColorStyle={(colorStyle) =>
            write({
              fill: {
                type: "solid",
                color: colorStyle.color,
                opacity: colorStyle.opacity,
                styleId: colorStyle.id,
              },
            })
          }
          onDetachColorStyle={() => {
            if (style.fill?.type === "solid") {
              write({ fill: { ...style.fill, styleId: null } });
            }
          }}
        />
      ) : null}

      {visible.includes("border") ? (
        <BorderControl border={style.border} onChange={(border) => write({ border })} />
      ) : null}

      {visible.includes("radius") ? (
        <RadiusControl
          radius={style.radius}
          onCommit={(index, value) => {
            const keys = ["topLeft", "topRight", "bottomRight", "bottomLeft"] as const;
            const key = keys[index];
            if (key) write({ radius: { [key]: value } });
          }}
        />
      ) : null}

      {style.clip ? (
        <ShapeControl clip={style.clip} onChange={(clip) => write({ clip })} />
      ) : null}

      {visible.includes("shadow") ? (
        <ShadowControl
          shadows={style.shadows}
          onAdd={() => write({ shadows: [...style.shadows, DEFAULT_SHADOW] })}
          onRemove={(index) =>
            write({ shadows: style.shadows.filter((_shadow, position) => position !== index) })
          }
        />
      ) : null}

      {visible.includes("rotate") ? (
        <div className="wfm-row">
          <span className="wfm-row__label">Rotate</span>
          <NumberField
            value={style.rotate ?? 0}
            onCommit={(value) => write({ rotate: value })}
            ariaLabel="Rotate"
          />
          <span className="wfm-pp__unit">deg</span>
        </div>
      ) : null}

      {visible.includes("blur") ? (
        <div className="wfm-row">
          <span className="wfm-row__label">Blur</span>
          <NumberField
            value={style.blur ?? 0}
            min={0}
            max={200}
            onCommit={(value) => write({ blur: value })}
            ariaLabel="Blur"
          />
          <span className="wfm-pp__unit">PX</span>
        </div>
      ) : null}

      {visible.includes("backdropBlur") ? (
        <div className="wfm-row">
          <span className="wfm-row__label">Backdrop blur</span>
          <NumberField
            value={style.backdropBlur ?? 0}
            min={0}
            max={200}
            onCommit={(value) => write({ backdropBlur: value })}
            ariaLabel="Backdrop blur"
          />
          <span className="wfm-pp__unit">PX</span>
        </div>
      ) : null}

      {visible.includes("opacity") ? (
        <OpacityControl opacity={style.opacity} onChange={(opacity) => write({ opacity })} />
      ) : null}

      {visible.includes("blendMode") ? (
        <div className="wfm-row">
          <span className="wfm-row__label">Blend mode</span>
          <select
            className="wfm-select wfm-row__grow"
            value={style.blendMode ?? "normal"}
            aria-label="Blend mode"
            onChange={(event) => write({ blendMode: event.target.value })}
          >
            {BLEND_MODE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {visible.includes("overflow") ? (
        <>
          <div className="wfm-row">
            <span className="wfm-row__label">Overflow</span>
            <select
              className="wfm-select wfm-row__grow"
              value={style.overflow}
              aria-label="Overflow"
              onChange={(event) =>
                write({ overflow: event.target.value as StyleProps["overflow"] })
              }
            >
              {OVERFLOW_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="wfm-row">
            <span className="wfm-row__label">Overflow X</span>
            <select
              className="wfm-select wfm-row__grow"
              value={style.overflowX ?? ""}
              aria-label="Overflow X"
              onChange={(event) =>
                write({
                  overflowX: event.target.value
                    ? (event.target.value as StyleProps["overflow"])
                    : null,
                })
              }
            >
              {OVERFLOW_AXIS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="wfm-row">
            <span className="wfm-row__label">Overflow Y</span>
            <select
              className="wfm-select wfm-row__grow"
              value={style.overflowY ?? ""}
              aria-label="Overflow Y"
              onChange={(event) =>
                write({
                  overflowY: event.target.value
                    ? (event.target.value as StyleProps["overflow"])
                    : null,
                })
              }
            >
              {OVERFLOW_AXIS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </>
      ) : null}

      {visible.includes("userSelect") ? (
        <div className="wfm-row">
          <span className="wfm-row__label">User Select</span>
          <select
            className="wfm-select wfm-row__grow"
            value={style.userSelect ?? "auto"}
            aria-label="User select"
            onChange={(event) =>
              write({ userSelect: event.target.value as StyleProps["userSelect"] })
            }
          >
            {USER_SELECT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </Section>
  );
}

/* -------------------------------------------------------------- page level */

/** Verified: with nothing selected, Framer shows page Typography then Template. */
function PageDefaultsPanel() {
  return (
    <>
      <Section title="Typography">
        <div className="wfm-row">
          <span className="wfm-row__label">Base</span>
          <span className="wfm-style-value" style={{ width: 61, flex: "none" }}>
            <span className="wfm-pp__value-text">16</span>
            <span className="wfm-pp__unit">PX</span>
          </span>
          <span className="wfm-stepper">
            <button
              type="button"
              className="wfm-stepper__button"
              disabled
              title="Page typography is not in this build"
            >
              <Icon name="minus" size={12} />
            </button>
            <button
              type="button"
              className="wfm-stepper__button"
              disabled
              title="Page typography is not in this build"
            >
              <Icon name="plus" size={12} />
            </button>
          </span>
        </div>
      </Section>
      <Section title="Template" placeholder />
    </>
  );
}

/* -------------------------------------------------------------- components */

interface ComponentPropertyMenuProps {
  options: ComponentPropertyOption[];
  onAdd: (option: ComponentPropertyOption) => void;
}

/** The purple "+" menu that adds a property and binds it to the selected node. */
function ComponentPropertyMenu({ options, onAdd }: ComponentPropertyMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        wrapper.current &&
        event.target instanceof Node &&
        !wrapper.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <span className="wfm-pp__menu-wrap" ref={wrapper}>
      <button
        type="button"
        className="wfm-section__add wfm-pp__component-add"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Add property"
        title="Add property"
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="plus" size={14} />
      </button>
      {open ? (
        <div className="wfm-pp__prop-menu wfm-pp__component-menu" role="menu">
          {options.length === 0 ? (
            <span className="wfm-pp__prop-empty">No more properties for this layer</span>
          ) : (
            options.map((option) => (
              <button
                key={option.path}
                type="button"
                role="menuitem"
                className="wfm-pp__prop-item"
                onClick={() => {
                  onAdd(option);
                  setOpen(false);
                }}
              >
                {option.name}
              </button>
            ))
          )}
        </div>
      ) : null}
    </span>
  );
}

interface ComponentPropertiesSectionProps {
  component: ComponentDefinition;
  node: SceneNode;
  project: Project;
  breakpointId: BreakpointId;
  variantId: VariantId | null;
}

/**
 * Properties bound to the selected node while editing a component master.
 * Adding a property runs one history recipe that creates it and binds it.
 */
function ComponentPropertiesSection({
  component,
  node,
  project,
  breakpointId,
  variantId,
}: ComponentPropertiesSectionProps) {
  const applyRecipe = useProjectStore((state) => state.applyRecipe);
  const variant =
    component.variants.find((candidate) => candidate.id === variantId) ?? null;

  const box = resolveNodeProps<BoxProps>(node, breakpointId, project.breakpoints);
  const text =
    node.type === "text"
      ? resolveNodeProps<BoxProps & TextProps>(node, breakpointId, project.breakpoints).text
      : null;
  const image =
    node.type === "image"
      ? resolveNodeProps<BoxProps & ImageProps>(node, breakpointId, project.breakpoints).image
      : null;

  const rows = component.bindings
    .filter((binding) => binding.nodeId === node.id)
    .map((binding) => ({
      binding,
      property: component.properties.find((property) => property.id === binding.propertyId) ?? null,
    }))
    .filter(
      (row): row is { binding: PropertyBinding; property: ComponentProperty } =>
        row.property !== null,
    );

  // The model forbids duplicate property names; hide options already taken.
  const options = componentPropertyOptions(node, box, text, image).filter(
    (option) => !component.properties.some((property) => property.name === option.name),
  );

  const addProperty = (option: ComponentPropertyOption) => {
    applyRecipe("Add component property", (draft) => {
      const propertyId = addComponentProperty(draft, {
        componentId: component.id,
        property: componentPropertyInput(option),
      });
      setComponentBinding(draft, {
        componentId: component.id,
        binding: { propertyId, nodeId: node.id, path: option.path },
      });
    });
  };

  const removeProperty = (propertyId: string) => {
    applyRecipe("Remove component property", (draft) => {
      removeComponentProperty(draft, { componentId: component.id, propertyId });
    });
  };

  return (
    <Section
      title="Properties"
      add={<ComponentPropertyMenu options={options} onAdd={addProperty} />}
    >
      {rows.length === 0 ? (
        <p className="wfm-pp__note">No properties bound to this layer.</p>
      ) : (
        <div className="wfm-pp__property-list">
          {rows.map(({ binding, property }) => {
            const variantDefault = variant?.propertyDefaults?.[property.id];
            const hasVariantDefault = variantDefault !== undefined;
            const coalesceKey = `wfm-variant-default:${variantId ?? "none"}:${property.id}`;
            const writeDefault = (next: ComponentPropertyValue, coalesce = false): void => {
              if (variantId === null) return;
              applyRecipe(
                "Set variant property default",
                (draft) => {
                  setVariantPropertyDefault(draft, {
                    componentId: component.id,
                    variantId,
                    propertyId: property.id,
                    value: next,
                  });
                },
                coalesce ? coalesceKey : undefined,
              );
            };
            const clearDefault = (): void => {
              if (variantId === null) return;
              applyRecipe("Reset variant property default", (draft) => {
                setVariantPropertyDefault(draft, {
                  componentId: component.id,
                  variantId,
                  propertyId: property.id,
                  value: null,
                });
              });
            };
            return (
              <div key={property.id} className="wfm-pp__property-row">
                <div className="wfm-pp__property-head">
                  <span className="wfm-pp__property-name" title={property.name}>
                    {property.name}
                  </span>
                  <span className="wfm-pp__property-hint">
                    {property.type} · {binding.path}
                  </span>
                  {hasVariantDefault ? (
                    <span className="wfm-pp__override-badge">Variant</span>
                  ) : null}
                  {hasVariantDefault ? (
                    <button
                      type="button"
                      className="wfm-remove wfm-pp__property-reset"
                      title="Reset to component default"
                      aria-label={`Reset ${property.name} to the component default`}
                      onClick={clearDefault}
                    >
                      <Icon name="close" size={12} />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="wfm-remove wfm-pp__property-remove"
                    title="Remove property"
                    aria-label={`Remove ${property.name}`}
                    onClick={() => removeProperty(property.id)}
                  >
                    <Icon name="close" size={12} />
                  </button>
                </div>
                <div className="wfm-row wfm-pp__variant-default">
                  <span className="wfm-row__label">Default</span>
                  <PropertyValueControl
                    component={component}
                    property={property}
                    value={variantDefault ?? property.defaultValue}
                    write={writeDefault}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}

interface InstanceNumberFieldProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  ariaLabel: string;
  onChange: (value: number) => void;
}

/** A number control that keeps intermediate keystrokes local to the input. */
function InstanceNumberField({
  value,
  min,
  max,
  step,
  ariaLabel,
  onChange,
}: InstanceNumberFieldProps) {
  const [draft, setDraft] = useState(() => String(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(String(value));
  }, [value]);

  return (
    <input
      type="number"
      className="wfm-field wfm-row__grow wfm-pp__property-number"
      value={draft}
      min={min}
      max={max}
      step={step}
      aria-label={ariaLabel}
      onFocus={() => {
        focused.current = true;
      }}
      onChange={(event) => {
        const raw = event.target.value;
        setDraft(raw);
        const parsed = Number.parseFloat(raw);
        if (!Number.isFinite(parsed)) return;
        const next = clampNumber(parsed, min, max);
        if (next !== value) onChange(next);
      }}
      onBlur={() => {
        focused.current = false;
        setDraft(String(value));
      }}
    />
  );
}

interface PropertyValueControlProps {
  component: ComponentDefinition;
  property: ComponentProperty;
  value: ComponentPropertyValue;
  write: (value: ComponentPropertyValue, coalesce?: boolean) => void;
}

/** Shared value editor for component-wide defaults, variant defaults and instances. */
function PropertyValueControl({
  component,
  property,
  value,
  write,
}: PropertyValueControlProps) {
  switch (property.type) {
    case "text":
      return (
        <input
          type="text"
          className="wfm-field wfm-row__grow"
          value={String(value)}
          aria-label={property.name}
          onChange={(event) => write(event.target.value, true)}
        />
      );
    case "number":
      return (
        <InstanceNumberField
          value={Number(value)}
          min={property.min}
          max={property.max}
          step={property.step}
          ariaLabel={property.name}
          onChange={(next) => write(next, true)}
        />
      );
    case "boolean":
      return (
        <button
          type="button"
          className={`wfm-pp__switch${value ? " is-on" : ""}`}
          aria-pressed={Boolean(value)}
          aria-label={property.name}
          title={property.name}
          onClick={() => write(!value)}
        />
      );
    case "color":
      return (
        <span className="wfm-style-value">
          <input
            type="color"
            className="wfm-pp__swatch"
            value={colorInputValue(String(value))}
            aria-label={`${property.name} color`}
            onChange={(event) => write(event.target.value, true)}
          />
          <HexField
            color={String(value)}
            onCommit={(color) => write(color)}
            ariaLabel={`${property.name} hex`}
          />
        </span>
      );
    case "enum":
      return (
        <select
          className="wfm-select wfm-row__grow"
          value={String(value)}
          aria-label={property.name}
          onChange={(event) => write(event.target.value)}
        >
          {withCurrent(property.options, String(value)).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
    case "variant":
      return (
        <select
          className="wfm-select wfm-row__grow"
          value={String(value)}
          aria-label={property.name}
          onChange={(event) => write(event.target.value)}
        >
          {component.variants.map((variant) => (
            <option key={variant.id} value={variant.id}>
              {variant.name}
            </option>
          ))}
        </select>
      );
  }
}

interface InstancePropertyRowProps {
  component: ComponentDefinition;
  node: ComponentInstanceNode;
  property: ComponentProperty;
  variant: ComponentVariant | null;
  target: SceneTarget;
}

/**
 * One instance value control. Writes never touch the project directly: they
 * pass through applyRecipe against the active scene target, and text/number
 * keystrokes coalesce into a single undo entry per instance/property.
 */
function InstancePropertyRow({
  component,
  node,
  property,
  variant,
  target,
}: InstancePropertyRowProps) {
  const applyRecipe = useProjectStore((state) => state.applyRecipe);
  const overridden = Object.hasOwn(node.propertyValues, property.id);
  const value =
    node.propertyValues[property.id] ??
    variant?.propertyDefaults?.[property.id] ??
    property.defaultValue;
  const coalesceKey = `wfm-instance-property:${node.id}:${property.id}`;

  const write = (next: ComponentPropertyValue, coalesce = false) => {
    applyRecipe(
      "Update instance property",
      (draft) => {
        setInstancePropertyValue(draft, { ...target, nodeId: node.id }, property.id, next);
      },
      coalesce ? coalesceKey : undefined,
    );
  };

  const reset = () => {
    applyRecipe("Reset instance property", (draft) => {
      removeInstancePropertyValue(draft, { ...target, nodeId: node.id }, property.id);
    });
  };

  const control = (
    <PropertyValueControl
      component={component}
      property={property}
      value={value}
      write={write}
    />
  );

  return (
    <div className={`wfm-row wfm-pp__instance-property${overridden ? " is-overridden" : ""}`}>
      <span className="wfm-row__label" title={property.name}>
        {property.name}
      </span>
      {control}
      {overridden ? (
        <button
          type="button"
          className="wfm-remove wfm-pp__property-reset"
          title="Reset to default"
          aria-label={`Reset ${property.name} to default`}
          onClick={reset}
        >
          <Icon name="close" size={12} />
        </button>
      ) : null}
    </div>
  );
}

/** The collection a selected layer binds against, from its nearest list ancestor. */
function nearestListCollection(
  project: Project,
  root: SceneNode,
  nodeId: NodeId,
): Collection | null {
  let parent = findParent(root, nodeId);
  while (parent) {
    if (parent.type === "frame" && parent.cmsList) {
      const { collectionId } = parent.cmsList;
      return (
        project.collections.find(
          (collection) => collection.id === collectionId,
        ) ?? null
      );
    }
    parent = findParent(root, parent.id);
  }
  return null;
}

/** Turns a frame into a collection list/repeater and edits its limit. */
function CollectionListSection({ node, project }: { node: FrameNode; project: Project }) {
  const setNodeCmsList = useProjectStore((state) => state.setNodeCmsList);
  if (project.collections.length === 0) return null;
  const list = node.cmsList ?? null;
  const limit = list?.limit ?? 0;
  const write = (patch: Partial<CmsListSettings>): void => {
    if (!list) return;
    setNodeCmsList(node.id, { ...list, ...patch });
  };

  return (
    <Section title="Collection list" showAdd={false}>
      <div className="wfm-row">
        <span className="wfm-row__label">Collection</span>
        <select
          className="wfm-select wfm-row__grow"
          aria-label="Collection list collection"
          value={list?.collectionId ?? ""}
          onChange={(event) => {
            const collectionId = event.target.value;
            setNodeCmsList(
              node.id,
              collectionId ? { collectionId, limit: list?.limit ?? null } : null,
            );
          }}
        >
          <option value="">None</option>
          {project.collections.map((collection) => (
            <option key={collection.id} value={collection.id}>
              {collection.name}
            </option>
          ))}
        </select>
      </div>
      {list ? (
        <>
          <div className="wfm-row">
            <span className="wfm-row__label">Limit</span>
            <NumberField
              value={limit}
              onCommit={(nextLimit) =>
                write({ limit: nextLimit > 0 ? Math.trunc(nextLimit) : null })
              }
              ariaLabel="Collection list limit"
              min={0}
              max={1000}
            />
            <span className="wfm-pp__unit">0 = all</span>
          </div>
          <p className="wfm-pp__note">
            Children repeat once per item in collection order. Bind text and image
            layers in the subtree to this collection's fields.
          </p>
        </>
      ) : (
        <p className="wfm-pp__note">
          Choose a collection to repeat this frame's children once per item.
        </p>
      )}
    </Section>
  );
}

/**
 * Marks a frame in a component as a named slot. Instances show the master's
 * default children until they add their own content, which replaces them.
 */
function SlotSection({ node }: { node: FrameNode }) {
  const makeSlot = useProjectStore((state) => state.makeSlot);
  const renameSlot = useProjectStore((state) => state.renameSlot);
  const removeSlot = useProjectStore((state) => state.removeSlot);

  return (
    <Section title="Slot" showAdd={false}>
      {node.slotName ? (
        <>
          <div className="wfm-row">
            <span className="wfm-row__label">Name</span>
            <TextCommitField
              value={node.slotName}
              onCommit={(name) => renameSlot(node.id, name)}
              ariaLabel="Slot name"
              className="wfm-row__grow"
            />
          </div>
          <p className="wfm-pp__note">
            Instances can replace this frame's content. The same slot name in another
            variant shares instance content.
          </p>
          <button
            type="button"
            className="wfm-pp__add-button"
            onClick={() => removeSlot(node.id)}
          >
            Remove slot
          </button>
        </>
      ) : (
        <>
          <button type="button" className="wfm-pp__add-button" onClick={() => makeSlot(node.id)}>
            Make slot
          </button>
          <p className="wfm-pp__note">
            Slot content is editable per instance. Master children act as the default.
          </p>
        </>
      )}
    </Section>
  );
}

/**
 * Instance-side slot controls: one block per slot declared by the master, with
 * its current content, add buttons and a reset that restores the defaults.
 */
function InstanceSlotsSection({
  node,
  component,
}: {
  node: ComponentInstanceNode;
  component: ComponentDefinition;
}) {
  const addSlotContent = useProjectStore((state) => state.addSlotContent);
  const removeSlotContent = useProjectStore((state) => state.removeSlotContent);
  const clearSlotContent = useProjectStore((state) => state.clearSlotContent);
  const select = useProjectStore((state) => state.select);
  const slotNames = componentSlotNames(component);
  if (slotNames.length === 0) return null;

  return (
    <Section title="Slots" showAdd={false}>
      {slotNames.map((slotName) => {
        const content = node.slotContents?.[slotName];
        const hasContent = content !== undefined;
        return (
          <div className="wfm-pp__slot" key={slotName}>
            <div className="wfm-row">
              <span className="wfm-row__label">Slot</span>
              <span className="wfm-style-value wfm-row__grow">
                <span className="wfm-pp__value-text">{slotName}</span>
              </span>
              {hasContent ? (
                <button
                  type="button"
                  className="wfm-pp__detach"
                  onClick={() => clearSlotContent(node.id, slotName)}
                >
                  Reset
                </button>
              ) : null}
            </div>
            {hasContent ? (
              content.length > 0 ? (
                <div className="wfm-pp__slot-list">
                  {content.map((child) => (
                    <div className="wfm-row wfm-pp__slot-item" key={child.id}>
                      <span className="wfm-row__label wfm-row__grow">{child.name}</span>
                      <button
                        type="button"
                        className="wfm-pp__detach"
                        onClick={() => select(child.id)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="wfm-pp__detach"
                        aria-label={`Remove ${child.name} from ${slotName}`}
                        onClick={() => removeSlotContent(node.id, slotName, child.id)}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="wfm-pp__note">Empty. The master defaults are hidden.</p>
              )
            ) : (
              <p className="wfm-pp__note">Showing the master's default content.</p>
            )}
            <div className="wfm-pp__slot-add-row">
              <button
                type="button"
                className="wfm-pp__add-button"
                onClick={() => addSlotContent(node.id, slotName, "text")}
              >
                Add text
              </button>
              <button
                type="button"
                className="wfm-pp__add-button"
                onClick={() => addSlotContent(node.id, slotName, "frame")}
              >
                Add frame
              </button>
            </div>
          </div>
        );
      })}
    </Section>
  );
}

/**
 * Inspector for a selected component instance. The master owns layout and
 * appearance; the instance owns placement, the variant choice and sparse style
 * overrides layered over the master's resolved style.
 */
interface InstanceInspectorProps {
  node: ComponentInstanceNode;
  project: Project;
  breakpointId: BreakpointId;
  target: SceneTarget;
}

function InstanceInspector({ node, project, breakpointId, target }: InstanceInspectorProps) {
  const setInstanceVariant = useProjectStore((state) => state.setInstanceVariant);
  const replaceComponentInstance = useProjectStore((state) => state.replaceComponentInstance);
  const unlinkComponentInstance = useProjectStore((state) => state.unlinkComponentInstance);
  const syncComponentInstance = useProjectStore((state) => state.syncComponentInstance);
  const enterComponent = useProjectStore((state) => state.enterComponent);
  const updateInstanceStyle = useProjectStore((state) => state.updateInstanceStyle);
  const resetInstanceStyle = useProjectStore((state) => state.resetInstanceStyle);
  const resetInstanceStyleProperty = useProjectStore(
    (state) => state.resetInstanceStyleProperty,
  );

  const component =
    project.components.find((candidate) => candidate.id === node.componentId) ?? null;
  const missing = component === null;
  const replacementComponents = project.components.filter(
    (candidate) => candidate.id !== node.componentId,
  );
  const variantId: VariantId | null = component
    ? (component.variants.find((variant) => variant.id === node.variantId)?.id ??
      component.variants.find((variant) => variant.id === component.defaultVariantId)?.id ??
      component.variants[0]?.id ??
      null)
    : null;
  const box = resolveNodeProps<BoxProps>(node, breakpointId, project.breakpoints);
  const effectiveBox = resolveInstanceBox(project, node, breakpointId);
  const effectiveStyle = (effectiveBox ?? box).style;
  const overridden = hasInstanceStyleOverride(node, breakpointId, project.breakpoints);
  const overrideLayer = getInstanceStyleOverrideLayer(node, breakpointId, project.breakpoints);
  const overriddenKeys = overrideLayer
    ? (Object.keys(overrideLayer) as Array<keyof StyleProps>)
    : [];
  const outdated =
    component !== null &&
    node.componentSignature !== undefined &&
    node.componentSignature !== componentSignature(component);

  const editMain = () => {
    if (!component) return;
    enterComponent(component.id, variantId ?? component.defaultVariantId, node.id);
  };

  return (
    <>
      <Section title="Component">
        <div className="wfm-row">
          <span className="wfm-row__label">Main</span>
          <span className="wfm-style-value">
            <span className="wfm-pp__value-text">
              {component ? component.name : "Missing component"}
            </span>
          </span>
        </div>
        <div className="wfm-row">
          <span className="wfm-row__label">Variant</span>
          <select
            className="wfm-select wfm-row__grow"
            value={variantId ?? ""}
            aria-label="Instance variant"
            disabled={missing || variantId === null}
            onChange={(event) => setInstanceVariant(node.id, event.target.value)}
          >
            {component?.variants.map((variant) => (
              <option key={variant.id} value={variant.id}>
                {variant.name}
              </option>
            ))}
          </select>
        </div>
        <div className="wfm-row">
          <span className="wfm-row__label">Replace</span>
          <select
            className="wfm-select wfm-row__grow"
            value=""
            aria-label="Replace component"
            disabled={replacementComponents.length === 0}
            onChange={(event) => {
              const next = event.target.value;
              if (next) replaceComponentInstance(node.id, next);
            }}
          >
            <option value="">
              {replacementComponents.length === 0 ? "No other components" : "Replace with…"}
            </option>
            {replacementComponents.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name}
              </option>
            ))}
          </select>
        </div>
        {outdated ? (
          <div className="wfm-row">
            <span className="wfm-pp__override-badge">Master updated</span>
            <span className="wfm-row__grow" />
            <button
              type="button"
              className="wfm-pp__detach"
              onClick={() => syncComponentInstance(node.id)}
            >
              Update
            </button>
          </div>
        ) : null}
        <button
          type="button"
          className="wfm-pp__add-button"
          disabled={missing}
          onClick={() => unlinkComponentInstance(node.id)}
        >
          Detach from component
        </button>
        <button type="button" className="wfm-pp__add-button" disabled={missing} onClick={editMain}>
          Edit main component
        </button>
      </Section>
      {component ? <InstanceSlotsSection node={node} component={component} /> : null}
      <Section title="Template" placeholder />
      <BreakpointSection nodeId={node.id} box={box} />
      <ConstraintsSection node={node} />
      {component && component.properties.length > 0 ? (
        <Section title="Properties" showAdd={false}>
          {component.properties.map((property) => (
            <InstancePropertyRow
              key={property.id}
              component={component}
              node={node}
              property={property}
              variant={
                component.variants.find((candidate) => candidate.id === variantId) ?? null
              }
              target={target}
            />
          ))}
        </Section>
      ) : null}
      <OverlaysSection node={node} target={target} project={project} />
      <CursorSection
        nodeId={node.id}
        style={effectiveStyle}
        writeStyle={(patch) => updateInstanceStyle(node.id, patch)}
      />
      <EffectsSection node={node} target={target} />
      <StylesSection
        nodeId={node.id}
        style={effectiveStyle}
        project={project}
        writeStyle={(patch) => updateInstanceStyle(node.id, patch)}
        overridden={overridden}
        overriddenKeys={overriddenKeys}
        onReset={() => resetInstanceStyle(node.id)}
        onResetProperty={(property) => resetInstanceStyleProperty(node.id, property)}
      />
    </>
  );
}

/**
 * Inspector shown with nothing selected while editing a component. Page
 * typography and template do not apply to a component variant.
 */
interface ComponentModePanelProps {
  component: ComponentDefinition;
  variant: ComponentVariant;
  project: Project;
}

function ComponentModePanel({ component, variant, project }: ComponentModePanelProps) {
  const setEditingVariant = useProjectStore((state) => state.setEditingVariant);
  const addComponentVariant = useProjectStore((state) => state.addComponentVariant);
  const applyRecipe = useProjectStore((state) => state.applyRecipe);
  const instanceCount = findComponentInstances(project, component.id).length;

  const setDefaultVariant = (variantId: VariantId) => {
    applyRecipe("Set default variant", (draft) => {
      setComponentDefaultVariant(draft, { componentId: component.id, variantId });
    });
  };

  return (
    <Section title="Component">
      <div className="wfm-row">
        <span className="wfm-row__label">Main</span>
        <span className="wfm-style-value">
          <span className="wfm-pp__value-text">{component.name}</span>
        </span>
      </div>
      <div className="wfm-row">
        <span className="wfm-row__label">Variant</span>
        <select
          className="wfm-select wfm-row__grow"
          value={variant.id}
          aria-label="Editing variant"
          onChange={(event) => setEditingVariant(event.target.value)}
        >
          {component.variants.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {candidate.name}
            </option>
          ))}
        </select>
      </div>
      <button type="button" className="wfm-pp__add-button" onClick={() => addComponentVariant()}>
        Add variant
      </button>
      <div className="wfm-row">
        <span className="wfm-row__label">Instances</span>
        <span className="wfm-style-value">
          <span className="wfm-pp__value-text">{instanceCount}</span>
        </span>
      </div>
      <div className="wfm-pp__variant-list">
        {component.variants.map((candidate) => (
          <div
            key={candidate.id}
            className={`wfm-pp__variant-item${candidate.id === variant.id ? " is-active" : ""}`}
          >
            <span className="wfm-pp__variant-dot" aria-hidden="true" />
            <span className="wfm-pp__variant-name">{candidate.name}</span>
            {candidate.id === component.defaultVariantId ? (
              <span className="wfm-pp__default-badge">Default</span>
            ) : (
              <button
                type="button"
                className="wfm-pp__variant-default"
                title={`Set ${candidate.name} as the default variant`}
                onClick={() => setDefaultVariant(candidate.id)}
              >
                Set default
              </button>
            )}
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ effects */

interface EffectOption<T extends string> {
  value: T;
  label: string;
}

const EFFECT_TRIGGERS: ReadonlyArray<EffectOption<InteractionTrigger>> = [
  { value: "appear", label: "Appear" },
  { value: "scroll", label: "Scroll" },
  { value: "hover", label: "Hover" },
  { value: "tap", label: "Tap" },
  { value: "press", label: "Press" },
  { value: "drag", label: "Drag" },
  { value: "loop", label: "Loop" },
];

const EFFECT_KINDS: ReadonlyArray<EffectOption<InteractionEffect>> = [
  { value: "fade", label: "Fade" },
  { value: "slide", label: "Slide" },
  { value: "scale", label: "Scale" },
  { value: "show-overlay", label: "Show overlay" },
  { value: "close-overlay", label: "Close overlay" },
  { value: "set-variant", label: "Set variant" },
];

const EFFECT_DIRECTIONS: ReadonlyArray<EffectOption<InteractionDirection>> = [
  { value: "up", label: "Up" },
  { value: "down", label: "Down" },
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
];

const EFFECT_EASINGS: ReadonlyArray<EffectOption<InteractionEasing>> = [
  { value: "ease", label: "Ease" },
  { value: "linear", label: "Linear" },
  { value: "ease-in", label: "Ease In" },
  { value: "ease-out", label: "Ease Out" },
  { value: "ease-in-out", label: "Ease In Out" },
  { value: "cubic-bezier", label: "Custom" },
];

function parseCubicBezier(value: string): [number, number, number, number] | null {
  const parts = value.split(",").map((entry) => Number(entry.trim()));
  if (parts.length !== 4 || !parts.every(Number.isFinite)) return null;
  const x1 = parts[0]!;
  const x2 = parts[2]!;
  if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) return null;
  return parts as [number, number, number, number];
}

/** Framer's defaults: Appear and Scroll fade, Hover and Tap scale. */
const EFFECT_DEFAULTS: Record<InteractionTrigger, InteractionEffect> = {
  appear: "fade",
  scroll: "fade",
  hover: "scale",
  tap: "scale",
  press: "scale",
  drag: "scale",
  loop: "scale",
};

const MAX_EFFECT_TIME = 10000;

const OVERLAY_POSITIONS: ReadonlyArray<EffectOption<OverlayPosition>> = [
  { value: "center", label: "Center" },
  { value: "top", label: "Top" },
  { value: "bottom", label: "Bottom" },
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
];

const OVERLAY_EFFECTS: ReadonlyArray<EffectOption<OverlaySettings["effect"]>> = [
  { value: "fade", label: "Fade" },
  { value: "scale", label: "Scale" },
];

const DEFAULT_OVERLAY: OverlaySettings = {
  position: "center",
  offsetX: 0,
  offsetY: 0,
  backdrop: true,
  closeOnEscape: true,
  effect: "fade",
  duration: 300,
  easing: "ease",
  customEasing: [0.4, 0, 0.2, 1],
};

interface OverlaysSectionProps {
  node: SceneNode;
  target: SceneTarget;
  project: Project;
}

/**
 * Page-root layers can become modal overlays: hidden until a Show overlay
 * effect opens them, with a backdrop and enter animation.
 */
function OverlaysSection({ node, target, project }: OverlaysSectionProps) {
  const setNodeOverlay = useProjectStore((state) => state.setNodeOverlay);
  if (!("pageId" in target)) return null;
  const page = project.pages.find((candidate) => candidate.id === target.pageId);
  const isPageRootChild =
    page?.root.children.some((child) => child.id === node.id) ?? false;
  if (!page || !isPageRootChild) {
    return (
      <Section title="Overlays" showAdd={false}>
        <p className="wfm-pp__note">Only page layers can be overlays.</p>
      </Section>
    );
  }

  const overlay = node.overlay ?? null;
  const write = (patch: Partial<OverlaySettings>): void => {
    setNodeOverlay(node.id, { ...DEFAULT_OVERLAY, ...overlay, ...patch });
  };

  return (
    <Section title="Overlays" showAdd={false}>
      <div className="wfm-row">
        <button
          type="button"
          className="wfm-dialog__button"
          onClick={() => setNodeOverlay(node.id, overlay ? null : { ...DEFAULT_OVERLAY })}
        >
          {overlay ? "Remove overlay" : "Make overlay"}
        </button>
      </div>
      {overlay ? (
        <>
          <div className="wfm-row">
            <span className="wfm-row__label">Placement</span>
            <select
              className="wfm-select wfm-row__grow"
              value={overlay.position}
              aria-label="Overlay placement"
              onChange={(event) =>
                write({ position: event.target.value as OverlayPosition })
              }
            >
              {OVERLAY_POSITIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="wfm-row">
            <span className="wfm-row__label">Offset</span>
            <NumberField
              value={overlay.offsetX ?? 0}
              onCommit={(offsetX) => write({ offsetX })}
              ariaLabel="Overlay offset X"
              min={-2000}
              max={2000}
            />
            <span className="wfm-pp__unit">X</span>
            <NumberField
              value={overlay.offsetY ?? 0}
              onCommit={(offsetY) => write({ offsetY })}
              ariaLabel="Overlay offset Y"
              min={-2000}
              max={2000}
            />
            <span className="wfm-pp__unit">Y</span>
          </div>
          <div className="wfm-row">
            <span className="wfm-row__label">Backdrop</span>
            <select
              className="wfm-select wfm-row__grow"
              value={overlay.backdrop ? "on" : "off"}
              aria-label="Overlay backdrop"
              onChange={(event) => write({ backdrop: event.target.value === "on" })}
            >
              <option value="on">On</option>
              <option value="off">Off</option>
            </select>
          </div>
          <div className="wfm-row">
            <span className="wfm-row__label">Close on Escape</span>
            <select
              className="wfm-select wfm-row__grow"
              value={overlay.closeOnEscape ? "on" : "off"}
              aria-label="Overlay close on Escape"
              onChange={(event) => write({ closeOnEscape: event.target.value === "on" })}
            >
              <option value="on">On</option>
              <option value="off">Off</option>
            </select>
          </div>
          <div className="wfm-row">
            <span className="wfm-row__label">Enter</span>
            <select
              className="wfm-select wfm-row__grow"
              value={overlay.effect}
              aria-label="Overlay enter effect"
              onChange={(event) =>
                write({ effect: event.target.value as OverlaySettings["effect"] })
              }
            >
              {OVERLAY_EFFECTS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <NumberField
              value={overlay.duration}
              min={0}
              max={MAX_EFFECT_TIME}
              onCommit={(value) => write({ duration: Math.round(value) })}
              ariaLabel="Overlay duration"
              className="wfm-pp__effect-number"
            />
            <span className="wfm-pp__unit">ms</span>
          </div>
          <div className="wfm-row">
            <span className="wfm-row__label">Easing</span>
            <select
              className="wfm-select wfm-row__grow"
              value={overlay.easing}
              aria-label="Overlay easing"
              onChange={(event) =>
                write({
                  easing: event.target.value as InteractionEasing,
                  ...(event.target.value === "cubic-bezier"
                    ? { customEasing: overlay.customEasing ?? [0.4, 0, 0.2, 1] }
                    : {}),
                })
              }
            >
              {EFFECT_EASINGS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </>
      ) : (
        <p className="wfm-pp__note">
          Overlays are hidden until a Show overlay effect opens them.
        </p>
      )}
    </Section>
  );
}

interface CursorSectionProps {
  nodeId: NodeId;
  style: StyleProps;
  /** Overrides the default `updateBox` write, e.g. for instance style overrides. */
  writeStyle?: (patch: DeepPartial<StyleProps>) => void;
}

function CursorSection({ nodeId, style, writeStyle }: CursorSectionProps) {
  const updateBox = useProjectStore((state) => state.updateBox);
  const write =
    writeStyle ?? ((patch: DeepPartial<StyleProps>) => updateBox(nodeId, { style: patch }));

  return (
    <Section title="Cursor" showAdd={false}>
      <div className="wfm-row">
        <select
          className="wfm-select wfm-row__grow"
          value={style.cursor ?? "auto"}
          aria-label="Cursor"
          onChange={(event) => write({ cursor: event.target.value })}
        >
          {CURSOR_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </Section>
  );
}

const CONDITION_TYPES: ReadonlyArray<EffectOption<InteractionConditionType>> = [
  { value: "cookie", label: "Cookie" },
  { value: "url-param", label: "URL parameter" },
  { value: "visited-page", label: "Visited page" },
  { value: "form-submitted", label: "Form submitted" },
  { value: "link-clicked", label: "Link clicked" },
];

interface ConditionsEditorProps {
  conditions: InteractionCondition[];
  onChange(conditions: InteractionCondition[]): void;
}

/**
 * Trigger-level rules for one effect group. Every rule must pass before the
 * trigger fires; incomplete rules simply do not pass yet.
 */
function ConditionsEditor({ conditions, onChange }: ConditionsEditorProps) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        wrapper.current &&
        event.target instanceof Node &&
        !wrapper.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const add = (type: InteractionConditionType): void => {
    onChange([...conditions, { id: createId("condition"), type }]);
    setOpen(false);
  };

  const update = (id: string, patch: Partial<InteractionCondition>): void => {
    onChange(
      conditions.map((condition) =>
        condition.id === id ? { ...condition, ...patch } : condition,
      ),
    );
  };

  return (
    <div className="wfm-pp__conditions" ref={wrapper}>
      <div className="wfm-row wfm-pp__conditions-head">
        <span className="wfm-row__label wfm-pp__effect-label">Conditions</span>
        <button
          type="button"
          className="wfm-section__add"
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label="Add condition"
          title="Add condition"
          onClick={() => setOpen((value) => !value)}
        >
          <Icon name="plus" size={12} />
        </button>
        {open ? (
          <div className="wfm-pp__prop-menu" role="menu">
            {CONDITION_TYPES.map((option) => (
              <button
                key={option.value}
                type="button"
                role="menuitem"
                className="wfm-pp__prop-item"
                onClick={() => add(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {conditions.length === 0 ? (
        <p className="wfm-pp__note">Always runs.</p>
      ) : (
        conditions.map((condition) => (
          <div key={condition.id} className="wfm-row wfm-pp__condition">
            <select
              className="wfm-select wfm-pp__condition-type"
              value={condition.type}
              aria-label="Condition type"
              onChange={(event) =>
                update(condition.id, {
                  type: event.target.value as InteractionConditionType,
                })
              }
            >
              {CONDITION_TYPES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {condition.type === "cookie" || condition.type === "url-param" ? (
              <>
                <TextCommitField
                  value={condition.name ?? ""}
                  onCommit={(value) => update(condition.id, { name: value })}
                  ariaLabel="Condition name"
                  className="wfm-pp__condition-field"
                  placeholder={condition.type === "cookie" ? "session" : "utm_campaign"}
                />
                <TextCommitField
                  value={condition.value ?? ""}
                  onCommit={(value) => update(condition.id, { value })}
                  ariaLabel="Condition value"
                  className="wfm-pp__condition-field"
                  placeholder="Any value"
                />
              </>
            ) : null}
            {condition.type === "visited-page" ? (
              <TextCommitField
                value={condition.path ?? ""}
                onCommit={(value) => update(condition.id, { path: value })}
                ariaLabel="Visited page"
                className="wfm-pp__condition-field"
                placeholder="/pricing"
              />
            ) : null}
            {condition.type === "form-submitted" || condition.type === "link-clicked" ? (
              <span className="wfm-pp__note wfm-row__grow">
                {condition.type === "form-submitted"
                  ? "After a form submit"
                  : "After a link click"}
              </span>
            ) : null}
            <button
              type="button"
              className="wfm-remove wfm-pp__effect-remove"
              title="Remove condition"
              aria-label="Remove condition"
              onClick={() =>
                onChange(conditions.filter((candidate) => candidate.id !== condition.id))
              }
            >
              <Icon name="close" size={12} />
            </button>
          </div>
        ))
      )}
    </div>
  );
}

interface EffectsAddMenuProps {
  onAdd: (trigger: InteractionTrigger) => void;
}

function EffectsAddMenu({ onAdd }: EffectsAddMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        wrapper.current &&
        event.target instanceof Node &&
        !wrapper.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <span className="wfm-pp__menu-wrap" ref={wrapper}>
      <button
        type="button"
        className="wfm-section__add"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Add effect"
        title="Add effect"
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="plus" size={14} />
      </button>
      {open ? (
        <div className="wfm-pp__prop-menu" role="menu">
          {EFFECT_TRIGGERS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitem"
              className="wfm-pp__prop-item"
              onClick={() => {
                onAdd(option.value);
                setOpen(false);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
    </span>
  );
}

interface EffectsSectionProps {
  node: SceneNode;
  target: SceneTarget;
}

/**
 * Ordered Appear/Scroll/Hover/Tap/Loop effects for one node. Every write goes
 * through `applyRecipe` so undo, autosave and the publish CSS see it. Number
 * fields commit on blur/Enter, so a typed duration is one history entry.
 */
function EffectsSection({ node, target }: EffectsSectionProps) {
  const applyRecipe = useProjectStore((state) => state.applyRecipe);
  const project = useProjectStore((state) => state.project);
  const interactions = node.interactions ?? [];
  const location: NodeLocation = { ...target, nodeId: node.id };
  const page =
    project && "pageId" in target
      ? project.pages.find((candidate) => candidate.id === target.pageId)
      : null;
  const overlayOptions = page ? page.root.children.filter((child) => child.overlay) : [];
  const instanceOptions: ComponentInstanceNode[] = [];
  if (page) {
    walkNode(page.root, (candidate) => {
      if (candidate.type === "componentInstance") instanceOptions.push(candidate);
    });
  }

  const addEffect = (trigger: InteractionTrigger) => {
    applyRecipe("Add effect", (draft) => {
      addInteraction(draft, location, {
        trigger,
        effect: EFFECT_DEFAULTS[trigger],
        direction: "down",
        duration: trigger === "loop" ? 2000 : 300,
        delay: 0,
        easing: "ease",
        ...(trigger === "scroll" ? { scrollSpeed: 0 } : {}),
      });
    });
  };

  const updateEffect = (interactionId: string, patch: Partial<Omit<Interaction, "id">>) => {
    applyRecipe("Update effect", (draft) => {
      updateInteraction(draft, location, interactionId, patch);
    });
  };

  const removeEffect = (interactionId: string) => {
    applyRecipe("Remove effect", (draft) => {
      removeInteraction(draft, location, interactionId);
    });
  };

  return (
    <Section title="Effects" add={<EffectsAddMenu onAdd={addEffect} />}>
      {interactions.length === 0 ? (
        <p className="wfm-pp__note">No effects yet. Use + to add an appear, scroll, hover, tap, press, drag or loop effect.</p>
      ) : (
        <div className="wfm-pp__effect-list">
          {interactions.map((interaction) => (
            <div key={interaction.id} className="wfm-pp__effect">
              <div className="wfm-row wfm-pp__effect-row">
                <select
                  className="wfm-select wfm-pp__effect-trigger"
                  value={interaction.trigger}
                  aria-label="Effect trigger"
                  onChange={(event) =>
                    updateEffect(interaction.id, {
                      trigger: event.target.value as InteractionTrigger,
                    })
                  }
                >
                  {EFFECT_TRIGGERS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <select
                  className="wfm-select wfm-pp__effect-kind"
                  value={interaction.effect}
                  aria-label="Effect"
                  onChange={(event) => {
                    const effect = event.target.value as InteractionEffect;
                    if (effect === "show-overlay") {
                      const targetNodeId =
                        interaction.targetNodeId ?? overlayOptions[0]?.id;
                      if (!targetNodeId) return;
                      updateEffect(interaction.id, { effect, targetNodeId });
                      return;
                    }
                    if (effect === "close-overlay") {
                      updateEffect(interaction.id, { effect, targetNodeId: null });
                      return;
                    }
                    if (effect === "set-variant") {
                      const instance = instanceOptions[0];
                      if (!instance) return;
                      const component = project?.components.find(
                        (candidate) => candidate.id === instance.componentId,
                      );
                      const targetVariantId =
                        instance.variantId ??
                        component?.defaultVariantId ??
                        component?.variants[0]?.id;
                      if (!targetVariantId) return;
                      updateEffect(interaction.id, {
                        effect,
                        targetNodeId: instance.id,
                        targetVariantId,
                      });
                      return;
                    }
                    updateEffect(interaction.id, { effect });
                  }}
                >
                  {EFFECT_KINDS.map((option) => (
                    <option
                      key={option.value}
                      value={option.value}
                      disabled={
                        (option.value === "show-overlay" && overlayOptions.length === 0) ||
                        (option.value === "set-variant" && instanceOptions.length === 0)
                      }
                    >
                      {option.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="wfm-remove wfm-pp__effect-remove"
                  title="Remove effect"
                  aria-label="Remove effect"
                  onClick={() => removeEffect(interaction.id)}
                >
                  <Icon name="close" size={12} />
                </button>
              </div>
              <div className="wfm-row wfm-pp__effect-row wfm-pp__effect-row--params">
                {interaction.effect === "slide" ? (
                  <label className="wfm-pp__effect-control">
                    <span className="wfm-row__label wfm-pp__effect-label">Direction</span>
                    <select
                      className="wfm-select wfm-pp__effect-direction"
                      value={interaction.direction}
                      aria-label="Slide direction"
                      onChange={(event) =>
                        updateEffect(interaction.id, {
                          direction: event.target.value as InteractionDirection,
                        })
                      }
                    >
                      {EFFECT_DIRECTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <div className="wfm-pp__effect-control">
                  <span className="wfm-row__label wfm-pp__effect-label">Duration</span>
                  <NumberField
                    value={interaction.duration}
                    min={0}
                    max={MAX_EFFECT_TIME}
                    onCommit={(value) =>
                      updateEffect(interaction.id, { duration: Math.round(value) })
                    }
                    ariaLabel="Effect duration"
                    className="wfm-pp__effect-number"
                  />
                  <span className="wfm-pp__unit">ms</span>
                </div>
                {interaction.trigger === "scroll" ? (
                  <div className="wfm-pp__effect-control">
                    <span className="wfm-row__label wfm-pp__effect-label">Speed</span>
                    <NumberField
                      value={interaction.scrollSpeed ?? 0}
                      min={-2}
                      max={2}
                      step={0.1}
                      onCommit={(value) =>
                        updateEffect(interaction.id, { scrollSpeed: value })
                      }
                      ariaLabel="Scroll speed"
                      className="wfm-pp__effect-number"
                    />
                  </div>
                ) : null}
                <div className="wfm-pp__effect-control">
                  <span className="wfm-row__label wfm-pp__effect-label">Delay</span>
                  <NumberField
                    value={interaction.delay}
                    min={0}
                    max={MAX_EFFECT_TIME}
                    onCommit={(value) => updateEffect(interaction.id, { delay: Math.round(value) })}
                    ariaLabel="Effect delay"
                    className="wfm-pp__effect-number"
                  />
                  <span className="wfm-pp__unit">ms</span>
                </div>
                <label className="wfm-pp__effect-control wfm-pp__effect-control--grow">
                  <span className="wfm-row__label wfm-pp__effect-label">Easing</span>
                  <select
                    className="wfm-select wfm-pp__effect-easing"
                    value={interaction.easing}
                    aria-label="Effect easing"
                    onChange={(event) =>
                      updateEffect(interaction.id, {
                        easing: event.target.value as InteractionEasing,
                      })
                    }
                  >
                    {EFFECT_EASINGS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {interaction.effect === "show-overlay" ||
              interaction.effect === "close-overlay" ? (
                <div className="wfm-row wfm-pp__effect-row">
                  <span className="wfm-row__label wfm-pp__effect-label">Overlay</span>
                  <select
                    className="wfm-select wfm-row__grow"
                    value={interaction.targetNodeId ?? ""}
                    aria-label="Overlay target"
                    onChange={(event) => {
                      const targetNodeId = event.target.value || null;
                      if (interaction.effect === "show-overlay" && !targetNodeId) return;
                      updateEffect(interaction.id, { targetNodeId });
                    }}
                  >
                    {interaction.effect === "close-overlay" ? (
                      <option value="">Nearest overlay</option>
                    ) : null}
                    {overlayOptions.map((overlay) => (
                      <option key={overlay.id} value={overlay.id}>
                        {overlay.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              {interaction.effect === "set-variant" ? (
                <>
                  <div className="wfm-row wfm-pp__effect-row">
                    <span className="wfm-row__label wfm-pp__effect-label">Instance</span>
                    <select
                      className="wfm-select wfm-row__grow"
                      value={interaction.targetNodeId ?? ""}
                      aria-label="Variant target"
                      onChange={(event) => {
                        const targetNodeId = event.target.value || null;
                        const instance = instanceOptions.find(
                          (candidate) => candidate.id === targetNodeId,
                        );
                        if (!instance) return;
                        const component = project?.components.find(
                          (candidate) => candidate.id === instance.componentId,
                        );
                        const targetVariantId =
                          instance.variantId ??
                          component?.defaultVariantId ??
                          component?.variants[0]?.id;
                        if (!targetVariantId) return;
                        updateEffect(interaction.id, { targetNodeId, targetVariantId });
                      }}
                    >
                      {instanceOptions.map((instance) => (
                        <option key={instance.id} value={instance.id}>
                          {instance.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {(() => {
                    const instance = instanceOptions.find(
                      (candidate) => candidate.id === interaction.targetNodeId,
                    );
                    const component = instance
                      ? project?.components.find(
                          (candidate) => candidate.id === instance.componentId,
                        )
                      : null;
                    if (!component) return null;
                    return (
                      <div className="wfm-row wfm-pp__effect-row">
                        <span className="wfm-row__label wfm-pp__effect-label">Variant</span>
                        <select
                          className="wfm-select wfm-row__grow"
                          value={interaction.targetVariantId ?? ""}
                          aria-label="Variant"
                          onChange={(event) =>
                            updateEffect(interaction.id, {
                              targetVariantId: event.target.value,
                            })
                          }
                        >
                          {component.variants.map((variant) => (
                            <option key={variant.id} value={variant.id}>
                              {variant.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })()}
                </>
              ) : null}
              {interaction.effect === "set-variant" &&
              !["appear", "hover", "tap", "press", "scroll"].includes(interaction.trigger) ? (
                <p className="wfm-pp__note">
                  Set variant effects run on Appear, Scroll, Hover, Tap and Press.
                </p>
              ) : null}
              {(interaction.effect === "show-overlay" ||
                interaction.effect === "close-overlay") &&
              !["appear", "hover", "tap", "press"].includes(interaction.trigger) ? (
                <p className="wfm-pp__note">
                  Overlay effects run on Appear, Hover, Tap and Press.
                </p>
              ) : null}
              {interaction.easing === "cubic-bezier" ? (
                <div className="wfm-row wfm-pp__effect-row">
                  <label className="wfm-pp__effect-control wfm-pp__effect-control--grow">
                    <span className="wfm-row__label wfm-pp__effect-label">Bezier</span>
                    <TextCommitField
                      value={(interaction.customEasing ?? [0.4, 0, 0.2, 1]).join(", ")}
                      onCommit={(value) => {
                        const custom = parseCubicBezier(value);
                        if (custom) updateEffect(interaction.id, { customEasing: custom });
                      }}
                      ariaLabel="Custom easing"
                      className="wfm-pp__effect-bezier"
                      placeholder="0.4, 0, 0.2, 1"
                    />
                  </label>
                </div>
              ) : null}
              {interactions.find(
                (candidate) => candidate.trigger === interaction.trigger,
              )?.id === interaction.id ? (
                <ConditionsEditor
                  conditions={interaction.conditions ?? []}
                  onChange={(conditions) => updateEffect(interaction.id, { conditions })}
                />
              ) : null}
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

/* ------------------------------------------------------- code component props */

function stringPropValue(value: CodeComponentPropValue | undefined): string {
  if (typeof value === "string") return value;
  if (value === undefined) return "";
  return String(value);
}

interface CodeEnumEntry {
  value: string;
  label: string;
  raw: string | number;
}

/** Select entries keep numbers writable even though `<option>` values are strings. */
function codeEnumEntries(control: CodePropertyControl, current: string): CodeEnumEntry[] {
  const options = control.options ?? [];
  const titles = control.optionTitles ?? [];
  const entries: CodeEnumEntry[] = options.map((option, index) => ({
    value: String(option),
    label: titles[index] ?? String(option),
    raw: option,
  }));
  if (!entries.some((entry) => entry.value === current)) {
    entries.unshift({ value: current, label: current, raw: current });
  }
  return entries;
}

interface CodePropertiesSectionProps {
  node: CodeComponentNode;
  project: Project;
}

/**
 * Controls parsed from the selected code component's `addPropertyControls`.
 * Values layer the module defaults, then each control's default, then the
 * layer's own sparse overrides; writes go through the project store so undo and
 * autosave cover them like any other inspector edit.
 */
function CodePropertiesSection({ node, project }: CodePropertiesSectionProps) {
  const definition = project.codeComponents.find(
    (candidate) => candidate.id === node.codeComponentId,
  );
  const modules = useCodeModules(definition ? [definition] : []);
  const setProperty = useProjectStore((state) => state.setCodeComponentProperty);
  const clearProperty = useProjectStore((state) => state.clearCodeComponentProperty);

  const status = (text: string, error = false): ReactNode => (
    <p className={`wfm-pp__code-status${error ? " is-error" : ""}`}>{text}</p>
  );
  const statusSection = (text: string, error = false) => (
    <Section title="Properties" showAdd={false}>
      {status(text, error)}
    </Section>
  );

  if (!definition) return statusSection("Missing code component.", true);

  const moduleState = modules[definition.id];
  if (!moduleState || moduleState.status === "compiling") return statusSection("Compiling…");
  if (moduleState.status === "error") {
    return statusSection(moduleState.errors?.join("\n") ?? "Compile error", true);
  }
  if (!moduleState.Component) return statusSection("No component export.", true);

  const controls = moduleState.controls ?? definition.controls ?? [];
  if (controls.length === 0) return statusSection("No property controls.");

  // Module defaults, then control defaults, then the layer's overrides.
  const defaults: Record<string, CodeComponentPropValue> = {
    ...(moduleState.defaultProps ?? definition.defaultProps ?? {}),
  };
  for (const control of controls) {
    if (control.defaultValue !== undefined) defaults[control.name] = control.defaultValue;
  }
  const values: Record<string, CodeComponentPropValue> = {
    ...defaults,
    ...node.propertyValues,
  };

  return (
    <Section title="Properties" showAdd={false}>
      {controls.map((control) => {
        const value = values[control.name];
        const overridden = node.propertyValues[control.name] !== undefined;
        const label = control.title ?? control.name;
        const write = (next: CodeComponentPropValue): void =>
          setProperty(node.id, control.name, next);

        let field: ReactNode;
        switch (control.type) {
          case "string":
            field = (
              <TextCommitField
                value={stringPropValue(value)}
                onCommit={write}
                ariaLabel={label}
                className="wfm-row__grow"
                textarea={control.textarea}
              />
            );
            break;
          case "image":
          case "link":
            field = (
              <TextCommitField
                value={stringPropValue(value)}
                onCommit={write}
                ariaLabel={label}
                className="wfm-row__grow"
                placeholder="URL"
              />
            );
            break;
          case "number":
            field = (
              <NumberField
                value={typeof value === "number" ? value : null}
                onCommit={write}
                ariaLabel={label}
                className="wfm-row__grow"
                min={control.min}
                max={control.max}
                step={control.step}
              />
            );
            break;
          case "boolean":
            field = (
              <button
                type="button"
                className={`wfm-pp__switch${value ? " is-on" : ""}`}
                aria-pressed={Boolean(value)}
                aria-label={label}
                title={label}
                onClick={() => write(!value)}
              />
            );
            break;
          case "color":
            field = (
              <span className="wfm-style-value">
                <input
                  type="color"
                  className="wfm-pp__swatch"
                  value={colorInputValue(stringPropValue(value))}
                  aria-label={`${label} color`}
                  onChange={(event) => write(event.target.value)}
                />
                <HexField
                  color={stringPropValue(value)}
                  onCommit={write}
                  ariaLabel={`${label} hex`}
                />
              </span>
            );
            break;
          case "enum": {
            const current = stringPropValue(value);
            const entries = codeEnumEntries(control, current);
            field = (
              <select
                className="wfm-select wfm-row__grow"
                value={current}
                aria-label={label}
                onChange={(event) => {
                  const entry = entries.find((candidate) => candidate.value === event.target.value);
                  write(entry ? entry.raw : event.target.value);
                }}
              >
                {entries.map((entry) => (
                  <option key={entry.value} value={entry.value}>
                    {entry.label}
                  </option>
                ))}
              </select>
            );
            break;
          }
        }

        return (
          <div
            key={control.name}
            className={`wfm-row wfm-pp__instance-property${
              control.type === "string" && control.textarea ? " wfm-pp__code-row" : ""
            }${overridden ? " is-overridden" : ""}`}
          >
            <span className="wfm-row__label" title={label}>
              {label}
            </span>
            {field}
            {overridden ? <span className="wfm-pp__override-badge">Override</span> : null}
            {overridden ? (
              <button
                type="button"
                className="wfm-remove wfm-pp__property-reset"
                title="Reset to default"
                aria-label={`Reset ${label} to default`}
                onClick={() => clearProperty(node.id, control.name)}
              >
                <Icon name="close" size={12} />
              </button>
            ) : null}
          </div>
        );
      })}
    </Section>
  );
}

/* ---------------------------------------------------------------------- cms */

interface CmsBindingSectionProps {
  node: SceneNode;
  collection: Collection;
  mode: "text" | "image";
}

/**
 * Binds a text or image layer on a dynamic page to a collection field. The
 * renderer resolves the binding for the previewed item; bound content is edited
 * in the CMS view, not on the canvas.
 */
function CmsBindingSection({ node, collection, mode }: CmsBindingSectionProps) {
  const setNodeCmsBinding = useProjectStore((state) => state.setNodeCmsBinding);
  const setCollectionItemValue = useProjectStore((state) => state.setCollectionItemValue);
  const project = useProjectStore((state) => state.project);
  const activePageId = useProjectStore((state) => state.activePageId);
  const editingComponent = useProjectStore((state) => state.editingComponent);
  const cmsItemId = useUIStore((state) => state.cmsItemId);
  const fields = collection.fields.filter((field) =>
    mode === "image" ? field.type === "image" : field.type !== "image",
  );
  const boundFieldId =
    node.cmsBinding?.collectionId === collection.id ? node.cmsBinding.fieldId : "";
  const boundField = fields.find((field) => field.id === boundFieldId) ?? null;
  const page = project
    ? (activeSceneOf(project, activePageId, editingComponent)?.page ?? null)
    : null;
  const item =
    project &&
    page &&
    node.cmsBinding &&
    page.collectionId === node.cmsBinding.collectionId
      ? resolveCmsItem(project, page, cmsItemId)
      : null;
  const images =
    project?.assets.filter((asset) => asset.mimeType.startsWith("image/")) ?? [];
  const currentImageId =
    item && boundField && typeof item.values[boundField.id] === "string"
      ? String(item.values[boundField.id])
      : "";
  const currentImage = images.find((asset) => asset.id === currentImageId) ?? null;

  return (
    <Section title="CMS">
      <div className="wfm-row">
        <span className="wfm-row__label">CMS {mode}</span>
        <select
          className="wfm-select wfm-row__grow"
          value={boundFieldId}
          aria-label={`CMS ${mode}`}
          onChange={(event) => {
            const fieldId = event.target.value;
            setNodeCmsBinding(
              node.id,
              fieldId.length === 0 ? null : { collectionId: collection.id, fieldId },
            );
          }}
        >
          <option value="">None</option>
          {fields.map((field) => (
            <option key={field.id} value={field.id}>
              {field.name}
            </option>
          ))}
        </select>
      </div>
      {mode === "image" && boundField && item ? (
        <div className="wfm-row">
          <span className="wfm-row__label">Image</span>
          <span className="wfm-style-value">
            {currentImage ? (
              <img className="wfm-pp__cms-thumb" src={currentImage.url} alt="" />
            ) : null}
            <select
              className="wfm-select wfm-row__grow"
              value={currentImageId}
              aria-label="CMS image value"
              onChange={(event) =>
                setCollectionItemValue(
                  collection.id,
                  item.id,
                  boundField.id,
                  event.target.value.length === 0 ? null : event.target.value,
                )
              }
            >
              <option value="">None</option>
              {images.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.name}
                </option>
              ))}
            </select>
          </span>
        </div>
      ) : null}
      {fields.length === 0 ? (
        <p className="wfm-pp__cms-note">This collection has no {mode} fields.</p>
      ) : null}
      {boundFieldId.length > 0 ? (
        <p className="wfm-pp__cms-note">
          {mode === "image"
            ? "Choose an image to update this item; the CMS table also edits it."
            : "Double-click the text on the canvas to edit this item, or use the CMS view."}
        </p>
      ) : null}
    </Section>
  );
}

/* ------------------------------------------------------------------- panel */

function MultipleSelectionPanel({ count }: { count: number }) {
  return (
    <section className="wfm-section">
      <div className="wfm-section__header">
        <span className="wfm-section__title">{count} layers selected</span>
      </div>
    </section>
  );
}

const HORIZONTAL_CONSTRAINTS: ReadonlyArray<{
  value: NodeConstraints["horizontal"];
  label: string;
}> = [
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
  { value: "left-right", label: "Left & Right" },
  { value: "center", label: "Center" },
  { value: "scale", label: "Scale" },
];

const VERTICAL_CONSTRAINTS: ReadonlyArray<{
  value: NodeConstraints["vertical"];
  label: string;
}> = [
  { value: "top", label: "Top" },
  { value: "bottom", label: "Bottom" },
  { value: "top-bottom", label: "Top & Bottom" },
  { value: "center", label: "Center" },
  { value: "scale", label: "Scale" },
];

function ConstraintsSection({ node }: { node: SceneNode }) {
  const project = useProjectStore((state) => state.project);
  const activePageId = useProjectStore((state) => state.activePageId);
  const activeBreakpointId = useProjectStore((state) => state.activeBreakpointId);
  const editingComponent = useProjectStore((state) => state.editingComponent);
  const updateBox = useProjectStore((state) => state.updateBox);
  if (!project) return null;
  const scene = activeSceneOf(project, activePageId, editingComponent);
  const parent = scene ? findParent(scene.root, node.id) : null;
  if (!scene || !parent) return null;
  const parentBox = resolveNodeProps<BoxProps>(parent, activeBreakpointId, project.breakpoints);
  if (parentBox.layout.mode !== "none") return null;
  const box = resolveNodeProps<BoxProps>(node, activeBreakpointId, project.breakpoints);
  const value = box.constraints ?? DEFAULT_CONSTRAINTS;
  const write = (patch: Partial<NodeConstraints>): void => {
    updateBox(node.id, { constraints: { ...value, ...patch } }, activeBreakpointId);
  };

  return (
    <Section title="Constraints">
      <div className="wfm-row">
        <span className="wfm-row__label">Horizontal</span>
        <select
          className="wfm-select wfm-row__grow"
          value={value.horizontal}
          aria-label="Horizontal constraint"
          onChange={(event) =>
            write({ horizontal: event.target.value as NodeConstraints["horizontal"] })
          }
        >
          {HORIZONTAL_CONSTRAINTS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div className="wfm-row">
        <span className="wfm-row__label">Vertical</span>
        <select
          className="wfm-select wfm-row__grow"
          value={value.vertical}
          aria-label="Vertical constraint"
          onChange={(event) =>
            write({ vertical: event.target.value as NodeConstraints["vertical"] })
          }
        >
          {VERTICAL_CONSTRAINTS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </Section>
  );
}

interface NodeInspectorProps {
  node: SceneNode;
  project: Project;
  breakpointId: BreakpointId;
  component: ComponentDefinition | null;
  target: SceneTarget;
  collection: Collection | null;
  /** True when the selected frame is per-instance slot content. */
  slotContent: boolean;
}

function NodeInspector({
  node,
  project,
  breakpointId,
  component,
  target,
  collection,
  slotContent,
}: NodeInspectorProps) {
  const box = resolveNodeProps<BoxProps>(node, breakpointId, project.breakpoints);

  return (
    <>
      {node.type === "codeComponent" ? (
        <CodePropertiesSection node={node} project={project} />
      ) : null}
      <Section title="Template" placeholder />
      <BreakpointSection nodeId={node.id} box={box} />
      <ConstraintsSection node={node} />
      {component && node.type === "frame" && !slotContent ? (
        <SlotSection node={node} />
      ) : null}
      {collection !== null && node.type === "text" ? (
        <CmsBindingSection node={node} collection={collection} mode="text" />
      ) : null}
      {collection !== null && node.type === "image" ? (
        <CmsBindingSection node={node} collection={collection} mode="image" />
      ) : null}
      {node.type === "image" ? (
        <ImageSection node={node} project={project} breakpointId={breakpointId} />
      ) : null}
      <LayoutSection nodeId={node.id} layout={box.layout} />
      {node.type === "frame" ? (
        <CollectionListSection node={node} project={project} />
      ) : null}
      <TypographySection
        node={node}
        breakpointId={breakpointId}
        breakpoints={project.breakpoints}
      />
      <OverlaysSection node={node} target={target} project={project} />
      <CursorSection nodeId={node.id} style={box.style} />
      <EffectsSection node={node} target={target} />
      <StylesSection nodeId={node.id} style={box.style} project={project} />
      {component ? (
        <ComponentPropertiesSection
          component={component}
          node={node}
          project={project}
          breakpointId={breakpointId}
          variantId={target.variantId ?? component.defaultVariantId}
        />
      ) : null}
      <Section title="Code overrides" placeholder />
    </>
  );
}

export function PropertiesPanel() {
  const project = useProjectStore((state) => state.project);
  const activePageId = useProjectStore((state) => state.activePageId);
  const activeBreakpointId = useProjectStore((state) => state.activeBreakpointId);
  const editingComponent = useProjectStore((state) => state.editingComponent);
  const selection = useProjectStore((state) => state.selection);

  const scene = activeSceneOf(project, activePageId, editingComponent);
  if (!project || !scene) return null;

  if (selection.length > 1) {
    return <MultipleSelectionPanel count={selection.length} />;
  }

  const selectedId = selection[0];
  const node = selectedId ? findNode(scene.root, selectedId) : null;
  const pageCollection =
    scene.kind === "page" && scene.page?.collectionId
      ? (project.collections.find(
          (candidate) => candidate.id === scene.page?.collectionId,
        ) ?? null)
      : null;
  // A layer inside a collection list binds against the list's collection even
  // when it sits on an ordinary page.
  const listCollection = selectedId
    ? nearestListCollection(project, scene.root, selectedId)
    : null;
  const cmsCollection = listCollection ?? pageCollection;

  if (!node) {
    if (scene.kind === "component" && scene.component && scene.variant) {
      return (
        <ComponentModePanel component={scene.component} variant={scene.variant} project={project} />
      );
    }
    return <PageDefaultsPanel />;
  }

  if (node.type === "componentInstance") {
    return (
      <InstanceInspector
        node={node}
        project={project}
        breakpointId={activeBreakpointId}
        target={scene.target}
      />
    );
  }

  return (
    <NodeInspector
      node={node}
      project={project}
      breakpointId={activeBreakpointId}
      component={scene.kind === "component" ? scene.component : null}
      target={scene.target}
      collection={cmsCollection}
      slotContent={selectedId ? findSlotContentHost(scene.root, selectedId) !== null : false}
    />
  );
}
