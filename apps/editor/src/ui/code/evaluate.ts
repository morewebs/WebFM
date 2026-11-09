/**
 * Evaluates the CommonJS output of the server's esbuild transform with the
 * editor's React. This module is DOM-free so it can be unit tested in Node; the
 * registry adds the compile cache and React mount.
 *
 * Framer code components import `addPropertyControls` and `ControlType` from
 * "framer" and a React component from "react". Both are supplied here; any
 * other package import fails with a readable message instead of a bare
 * module-resolution error.
 */

import type {
  CodeComponent,
  CodeComponentPropValue,
  CodeControlType,
  CodePropertyControl,
} from "@webfm/model";
import { createElement, Fragment, type ComponentType, type ReactElement } from "react";
import * as React from "react";

/** Framer's ControlType runtime values; unsupported types are ignored. */
export const ControlType = {
  Array: "array",
  Boolean: "boolean",
  Border: "border",
  BorderRadius: "borderradius",
  BoxShadow: "boxshadow",
  Color: "color",
  ComponentInstance: "componentinstance",
  Cursor: "cursor",
  Date: "date",
  Enum: "enum",
  EventHandler: "eventhandler",
  File: "file",
  Font: "font",
  Gap: "gap",
  Image: "responsiveimage",
  Link: "link",
  Number: "number",
  Object: "object",
  Padding: "padding",
  ResponsiveImage: "responsiveimage",
  String: "string",
  TrackingId: "trackingid",
  Transition: "transition",
} as const;

/** The subset of Framer's API that WebFM supports at runtime. */
export class CodeComponentRuntimeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CodeComponentRuntimeError";
  }
}

function isPrimitive(value: unknown): value is CodeComponentPropValue {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

function primitiveProps(value: unknown): Record<string, CodeComponentPropValue> {
  if (value === null || typeof value !== "object") return {};
  const props: Record<string, CodeComponentPropValue> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (isPrimitive(entry)) props[key] = entry;
  }
  return props;
}

const CONTROL_TYPES: Record<string, CodeControlType> = {
  boolean: "boolean",
  string: "string",
  number: "number",
  color: "color",
  enum: "enum",
  segmentedenum: "enum",
  image: "image",
  responsiveimage: "image",
  link: "link",
};

function normalizeControl(
  name: string,
  descriptor: unknown,
  defaults: Record<string, CodeComponentPropValue>,
): CodePropertyControl | null {
  if (descriptor === null || typeof descriptor !== "object") return null;
  const record = descriptor as Record<string, unknown>;
  const type = typeof record.type === "string" ? CONTROL_TYPES[record.type] : undefined;
  if (!type) return null;

  const defaultValue = isPrimitive(record.defaultValue)
    ? record.defaultValue
    : defaults[name];
  const options = Array.isArray(record.options)
    ? record.options.filter(
        (value): value is string | number =>
          typeof value === "string" || typeof value === "number",
      )
    : undefined;
  const optionTitles = Array.isArray(record.optionTitles)
    ? record.optionTitles.filter((value): value is string => typeof value === "string")
    : undefined;

  return {
    name,
    type,
    title: typeof record.title === "string" ? record.title : name,
    ...(defaultValue !== undefined ? { defaultValue } : {}),
    ...(options && options.length > 0 ? { options } : {}),
    ...(optionTitles && optionTitles.length > 0 ? { optionTitles } : {}),
    ...(typeof record.min === "number" ? { min: record.min } : {}),
    ...(typeof record.max === "number" ? { max: record.max } : {}),
    ...(typeof record.step === "number" ? { step: record.step } : {}),
    ...(record.displayTextArea === true ? { textarea: true } : {}),
  };
}

function controlsFor(
  component: ComponentType<Record<string, unknown>>,
  defaults: Record<string, CodeComponentPropValue>,
): CodePropertyControl[] {
  const raw = (component as { __webfmControls?: Record<string, unknown> }).__webfmControls;
  if (!raw) return [];
  return Object.entries(raw)
    .map(([name, descriptor]) => normalizeControl(name, descriptor, defaults))
    .filter((control): control is CodePropertyControl => control !== null);
}

function addPropertyControls(component: unknown, controls: Record<string, unknown>): void {
  if (typeof component === "function" || (typeof component === "object" && component !== null)) {
    (component as { __webfmControls?: Record<string, unknown> }).__webfmControls = controls;
  }
}

function jsx(type: unknown, props: unknown, key?: unknown): ReactElement {
  const base = (props ?? {}) as Record<string, unknown>;
  return createElement(
    type as ComponentType<Record<string, unknown>>,
    key === undefined || key === null ? base : { ...base, key },
  );
}

const jsxRuntime = { Fragment, jsx, jsxs: jsx };

const framerModule = { addPropertyControls, ControlType };

function findExportedComponent(moduleExports: Record<string, unknown>): unknown {
  if (typeof moduleExports.default === "function") return moduleExports.default;
  const functions = Object.values(moduleExports).filter(
    (value): value is (...args: unknown[]) => unknown => typeof value === "function",
  );
  return functions.length === 1 ? functions[0] : undefined;
}

export interface EvaluatedCodeComponent {
  Component: ComponentType<Record<string, unknown>>;
  controls: CodePropertyControl[];
  defaultProps: Record<string, CodeComponentPropValue>;
}

/**
 * Runs the compiled module. The compiled source is the CommonJS output of
 * esbuild, so `require` is the only host API it receives.
 */
export function evaluateCodeComponent(compiled: string): EvaluatedCodeComponent {
  const runtimeRequire = (id: string): unknown => {
    switch (id) {
      case "react":
        return React;
      case "react/jsx-runtime":
        return jsxRuntime;
      case "framer":
        return framerModule;
      default:
        throw new CodeComponentRuntimeError(
          `The module "${id}" is not available in code components. ` +
            'Supported imports are "react", "react/jsx-runtime" and "framer".',
        );
    }
  };

  const module = { exports: {} as Record<string, unknown> };
  const factory = new Function("require", "module", "exports", compiled) as (
    require: (id: string) => unknown,
    module: { exports: Record<string, unknown> },
    exports: Record<string, unknown>,
  ) => void;
  factory(runtimeRequire, module, module.exports);

  const candidate = findExportedComponent(module.exports);
  if (typeof candidate !== "function") {
    throw new CodeComponentRuntimeError(
      "The code file must export one React component (a default export or a single named export).",
    );
  }

  const Component = candidate as ComponentType<Record<string, unknown>>;
  const rawDefaults = (Component as { defaultProps?: unknown }).defaultProps;
  const defaultProps = primitiveProps(rawDefaults);
  return { Component, controls: controlsFor(Component, defaultProps), defaultProps };
}

/**
 * Resolved props for a code component layer: the module's defaultProps, then
 * each control's defaultValue, then the layer's own values.
 */
export function resolveCodeProps(
  definition: Pick<CodeComponent, "controls" | "defaultProps"> | undefined,
  controls: CodePropertyControl[] | undefined,
  values: Record<string, CodeComponentPropValue>,
): Record<string, CodeComponentPropValue> {
  const effectiveControls = controls ?? definition?.controls ?? [];
  const props: Record<string, CodeComponentPropValue> = {
    ...(definition?.defaultProps ?? {}),
  };
  for (const control of effectiveControls) {
    if (control.defaultValue !== undefined && props[control.name] === undefined) {
      props[control.name] = control.defaultValue;
    }
  }
  return { ...props, ...values };
}
