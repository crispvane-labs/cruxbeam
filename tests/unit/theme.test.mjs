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

const { isCanvasDisplayedDark, isRgbColorDark, resolveOverlayVisualStyle } = loadThemeApi();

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
  assert.equal(style.backdropFilter, "invert(1)");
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
  assert.match(onDark.backdropFilter, /^invert\(1\) /);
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

test("isCanvasDisplayedDark judges the sheet surface, not the page behind it", () => {
  const white = { backgroundColor: "rgb(255, 255, 255)", filter: "none" };
  const dark = { backgroundColor: "rgb(32, 33, 36)", filter: "none" };
  const clear = { backgroundColor: "rgba(0, 0, 0, 0)", filter: "none" };
  assert.equal(isCanvasDisplayedDark([clear, white, dark]), false);
  assert.equal(isCanvasDisplayedDark([clear, dark, white]), true);
  assert.equal(isCanvasDisplayedDark([]), false);
  assert.equal(isCanvasDisplayedDark([white, { ...clear, filter: "invert(1) hue-rotate(180deg)" }]), true);
  assert.equal(isCanvasDisplayedDark([dark, { ...clear, filter: "invert(1)" }]), false);
  assert.equal(isCanvasDisplayedDark([white, { ...clear, filter: "invert(0)" }]), false);
});

// Applies a CSS filter chain to a grey level the way browsers do, clamping after each step
function applyFilter(chain, level) {
  let value = level;
  for (const [, name, arg] of chain.matchAll(/(\w+)\(([\d.]+)\)/g)) {
    const k = Number(arg);
    if (name === "invert") value = value * (1 - k) + (1 - value) * k;
    else if (name === "brightness") value *= k;
    else if (name === "contrast") value = (value - 0.5) * k + 0.5;
    else assert.fail(`Unhandled filter: ${name}`);
    value = Math.min(1, Math.max(0, value));
  }
  return value;
}

function contrastRatio(a, b) {
  const lum = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [low, high] = [lum(a), lum(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

test("high-contrast filters on a white sheet keep every grey text shade legible", () => {
  for (const highlightStyle of ["black-bg-white-text", "white-bg-black-text"]) {
    const { backdropFilter } = resolveOverlayVisualStyle({ highlightStyle, isCanvasDark: false });
    const surface = applyFilter(backdropFilter, 1);
    assert.ok(Math.abs(surface - (highlightStyle === "white-bg-black-text" ? 1 : 0)) < 0.002);
    for (let text = 0; text <= 0xe0; text += 1) {
      const before = contrastRatio(1, text / 255);
      const after = contrastRatio(surface, applyFilter(backdropFilter, text / 255));
      // Above 7:1 (WCAG AAA) a small drop is not visible; below it, contrast must hold within 5%
      assert.ok(after >= Math.min(before, 7) * 0.95, `${highlightStyle} grey ${text}: ${before} -> ${after}`);
    }
  }
});

test("Black Highlight on a dark sheet never reduces readable text contrast", () => {
  const { backdropFilter } = resolveOverlayVisualStyle({ highlightStyle: "black-bg-white-text", isCanvasDark: true });
  for (const surface of [0, 0x12, 0x20]) {
    for (let text = 0x60; text <= 0xff; text += 1) {
      const before = contrastRatio(surface / 255, text / 255);
      const after = contrastRatio(applyFilter(backdropFilter, surface / 255), applyFilter(backdropFilter, text / 255));
      assert.ok(after >= before, `surface ${surface} text ${text}: ${before} -> ${after}`);
    }
  }
});

test("White Highlight on a dark sheet gives a near-white band and never reduces readable text contrast", () => {
  const { backdropFilter } = resolveOverlayVisualStyle({ highlightStyle: "white-bg-black-text", isCanvasDark: true });
  for (const surface of [0, 0x12, 0x20, 0x24]) {
    const band = applyFilter(backdropFilter, surface / 255);
    assert.ok(band >= 0.94, `surface ${surface} became ${band}`);
    for (let text = 0x40; text <= 0xff; text += 1) {
      const before = contrastRatio(surface / 255, text / 255);
      const after = contrastRatio(band, applyFilter(backdropFilter, text / 255));
      assert.ok(after >= Math.min(before, 7), `surface ${surface} text ${text}: ${before} -> ${after}`);
    }
  }
});

test("overlay CSS builder rejects declaration-breaking values safely", () => {
  const overlaySource = fs.readFileSync(path.join(ROOT, "src/content/overlay.js"), "utf8");
  const host = {};
  new Function("globalThis", overlaySource)(host);
  const overlay = new host.__CRUXBEAM__.CrosshairOverlay();
  const css = overlay.buildCss({
    backgroundColor: "red; } body { display: none",
    backdropFilter: "url(https://evil.example/x)",
    boxShadow: "none"
  });
  assert.equal(css.includes("evil.example"), false);
  assert.equal(css.includes("body { display: none"), false);
  assert.equal(css.includes("rgba(26, 115, 232, 0.16)"), true);
});
