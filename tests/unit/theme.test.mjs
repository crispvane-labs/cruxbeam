import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(import.meta.dirname, "../..");
const themeSource = fs.readFileSync(path.join(ROOT, "src/content/theme.js"), "utf8");

function loadThemeApi() {
  const host = {};
  const runner = new Function("globalThis", themeSource);
  runner(host);
  return host.__CRUXBEAM__.theme;
}

const { isRgbColorDark, resolveOverlayVisualStyle } = loadThemeApi();

test("isRgbColorDark classifies light, dark, transparent, and invalid CSS colors safely", () => {
  assert.equal(isRgbColorDark("rgb(255, 255, 255)"), false);
  assert.equal(isRgbColorDark("rgb(20, 20, 20)"), true);
  assert.equal(isRgbColorDark("rgba(0, 0, 0, 0)"), false);
  assert.equal(isRgbColorDark("rgba(18, 18, 18, 1)"), true);
  assert.equal(isRgbColorDark("not-a-color"), false);
  assert.equal(isRgbColorDark(null), false);
});

test("resolveOverlayVisualStyle uses system light blue by default", () => {
  const style = resolveOverlayVisualStyle({
    highlightStyle: "light-blue",
    isCanvasDark: false
  });
  assert.equal(style.highlightStyle, "light-blue");
  assert.equal(style.backgroundColor, "rgba(26, 115, 232, 0.16)");
  assert.equal(style.backdropFilter, "none");
  assert.equal(style.boxShadow, "none");
});

test("Black Highlight / White Text uses transparent backdrop-filter invert on light sheet (never hides text)", () => {
  const style = resolveOverlayVisualStyle({
    highlightStyle: "black-bg-white-text",
    isCanvasDark: false
  });
  assert.equal(style.highlightStyle, "black-bg-white-text");
  assert.equal(style.backgroundColor, "transparent");
  assert.equal(style.backdropFilter, "invert(1) contrast(1.15)");
});

test("White Highlight / Black Text uses transparent backdrop-filter on both light and dark sheets (never hides text)", () => {
  const onLight = resolveOverlayVisualStyle({
    highlightStyle: "white-bg-black-text",
    isCanvasDark: false
  });
  assert.equal(onLight.highlightStyle, "white-bg-black-text");
  assert.equal(onLight.backgroundColor, "transparent");
  assert.equal(onLight.boxShadow, "inset 0 0 0 1.5px #000000");

  const onDark = resolveOverlayVisualStyle({
    highlightStyle: "white-bg-black-text",
    isCanvasDark: true
  });
  assert.equal(onDark.highlightStyle, "white-bg-black-text");
  assert.equal(onDark.backgroundColor, "transparent");
  assert.equal(onDark.backdropFilter, "invert(1) contrast(1.15)");
});

test("resolveOverlayVisualStyle is decoupled from settings window appearanceMode", () => {
  const a = resolveOverlayVisualStyle({ highlightStyle: "black-bg-white-text", isCanvasDark: false });
  const b = resolveOverlayVisualStyle({
    highlightStyle: "black-bg-white-text",
    appearanceMode: "dark",
    prefersDark: true,
    isCanvasDark: false
  });
  assert.deepEqual(a, b);
});
