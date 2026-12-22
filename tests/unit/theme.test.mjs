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

const { resolveEffectiveTheme, isRgbColorDark, resolveOverlayVisualStyle } = loadThemeApi();

test("resolveEffectiveTheme honors light, dark, and auto modes", () => {
  assert.equal(resolveEffectiveTheme("light", true), "light");
  assert.equal(resolveEffectiveTheme("dark", false), "dark");
  assert.equal(resolveEffectiveTheme("auto", true), "dark");
  assert.equal(resolveEffectiveTheme("auto", false), "light");
});

test("isRgbColorDark classifies light, dark, transparent, and invalid CSS colors safely", () => {
  assert.equal(isRgbColorDark("rgb(255, 255, 255)"), false);
  assert.equal(isRgbColorDark("rgb(20, 20, 20)"), true);
  assert.equal(isRgbColorDark("rgba(0, 0, 0, 0)"), false);
  assert.equal(isRgbColorDark("rgba(18, 18, 18, 1)"), true);
  assert.equal(isRgbColorDark("not-a-color"), false);
  assert.equal(isRgbColorDark(null), false);
});

test("resolveOverlayVisualStyle uses system light blue with normal blend by default", () => {
  const style = resolveOverlayVisualStyle({
    highlightStyle: "light-blue",
    appearanceMode: "auto",
    prefersDark: false,
    isCanvasDark: false
  });
  assert.equal(style.highlightStyle, "light-blue");
  assert.equal(style.backgroundColor, "rgba(26, 115, 232, 0.16)");
  assert.equal(style.mixBlendMode, "normal");
  assert.equal(style.boxShadow, "none");
});

test("resolveOverlayVisualStyle Light Mode monochrome produces black bg / white text on light sheet", () => {
  const style = resolveOverlayVisualStyle({
    highlightStyle: "monochrome",
    appearanceMode: "light",
    prefersDark: true,
    isCanvasDark: false
  });
  assert.equal(style.highlightStyle, "monochrome");
  assert.equal(style.effectiveTheme, "light");
  assert.equal(style.backgroundColor, "#ffffff");
  assert.equal(style.mixBlendMode, "difference");
});

test("resolveOverlayVisualStyle Dark Mode monochrome produces white bg / black text on dark sheet", () => {
  const style = resolveOverlayVisualStyle({
    highlightStyle: "monochrome",
    appearanceMode: "dark",
    prefersDark: false,
    isCanvasDark: true
  });
  assert.equal(style.highlightStyle, "monochrome");
  assert.equal(style.effectiveTheme, "dark");
  assert.equal(style.backgroundColor, "#ffffff");
  assert.equal(style.mixBlendMode, "difference");
});

test("resolveOverlayVisualStyle Dark Mode monochrome preserves white bg / black text on light sheet", () => {
  const style = resolveOverlayVisualStyle({
    highlightStyle: "monochrome",
    appearanceMode: "dark",
    prefersDark: false,
    isCanvasDark: false
  });
  assert.equal(style.highlightStyle, "monochrome");
  assert.equal(style.effectiveTheme, "dark");
  assert.equal(style.backgroundColor, "#ffffff");
  assert.equal(style.mixBlendMode, "darken");
  assert.equal(style.boxShadow, "inset 0 0 0 1.5px #000000");
});

test("resolveOverlayVisualStyle Auto mode reacts to OS prefersDark", () => {
  const autoLight = resolveOverlayVisualStyle({
    highlightStyle: "monochrome",
    appearanceMode: "auto",
    prefersDark: false,
    isCanvasDark: false
  });
  const autoDark = resolveOverlayVisualStyle({
    highlightStyle: "monochrome",
    appearanceMode: "auto",
    prefersDark: true,
    isCanvasDark: true
  });
  assert.equal(autoLight.effectiveTheme, "light");
  assert.equal(autoDark.effectiveTheme, "dark");
});
