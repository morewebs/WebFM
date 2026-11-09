import { describe, expect, it } from "vitest";
import { evaluateCodeComponent, resolveCodeProps } from "./evaluate";

const COMPILED_CARD = `
const React = require("react");
const { addPropertyControls, ControlType } = require("framer");

function Card(props) {
  return React.createElement("div", null, props.title || "Untitled");
}

addPropertyControls(Card, {
  title: { type: ControlType.String, title: "Title", defaultValue: "Hello" },
  wide: { type: ControlType.Boolean, defaultValue: false },
  size: { type: ControlType.Enum, options: ["s", "m", "l"], optionTitles: ["Small", "Medium", "Large"], defaultValue: "m" },
});

module.exports = { default: Card };
`;

describe("code component evaluator", () => {
  it("evaluates a compiled module and reads its property controls", () => {
    const evaluated = evaluateCodeComponent(COMPILED_CARD);
    expect(typeof evaluated.Component).toBe("function");
    expect(evaluated.controls).toEqual([
      { name: "title", type: "string", title: "Title", defaultValue: "Hello" },
      { name: "wide", type: "boolean", title: "wide", defaultValue: false },
      {
        name: "size",
        type: "enum",
        title: "size",
        defaultValue: "m",
        options: ["s", "m", "l"],
        optionTitles: ["Small", "Medium", "Large"],
      },
    ]);
  });

  it("keeps primitive defaultProps and replaces control defaults with layer values", () => {
    const compiled = `
      function Button(props) { return null; }
      Button.defaultProps = { label: "Go", count: 2, nested: { x: 1 } };
      module.exports = { default: Button };
    `;
    const evaluated = evaluateCodeComponent(compiled);
    expect(evaluated.defaultProps).toEqual({ label: "Go", count: 2 });
    expect(
      resolveCodeProps(
        { defaultProps: { label: "A", count: 1 }, controls: [] },
        undefined,
        { count: 5 },
      ),
    ).toEqual({ label: "A", count: 5 });
  });

  it("prefers layer values over control defaults", () => {
    const evaluated = evaluateCodeComponent(COMPILED_CARD);
    expect(resolveCodeProps(undefined, evaluated.controls, { title: "Layer" })).toMatchObject({
      title: "Layer",
    });
  });

  it("rejects unsupported imports and missing component exports", () => {
    expect(() =>
      evaluateCodeComponent(
        `require("framer-motion"); module.exports = { default: function C() { return null; } };`,
      ),
    ).toThrow(/not available in code components/);
    expect(() => evaluateCodeComponent("module.exports = { helper: 1 };")).toThrow(
      /must export one React component/,
    );
  });

  it("accepts a single named function export", () => {
    const evaluated = evaluateCodeComponent(
      "module.exports = { Badge: function Badge(props) { return null; } };",
    );
    expect(typeof evaluated.Component).toBe("function");
  });
});
