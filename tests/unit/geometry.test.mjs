import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(import.meta.dirname, "../..");
const geometrySource = fs.readFileSync(path.join(ROOT, "src/content/geometry.js"), "utf8");

function loadGeometryApi() {
  const host = {};
  const runner = new Function("globalThis", geometrySource);
  runner(host);
  return host.__CRUXBEAM__.geometry;
}

const {
  computeCrosshairStrips,
  mergeSelectionRects,
  resolveGridViewportFromCandidates
} = loadGeometryApi();

test("computeCrosshairStrips creates 4 disjoint strips leaving active cell unobstructed", () => {
  const viewport = { left: 100, top: 100, width: 800, height: 600 };
  const cell = { left: 300, top: 250, width: 100, height: 24 };

  const result = computeCrosshairStrips(viewport, cell);
  assert.equal(result.visible, true);
  assert.deepEqual(result.strips.top, { left: 300, top: 100, width: 100, height: 150 });
  assert.deepEqual(result.strips.bottom, { left: 300, top: 274, width: 100, height: 426 });
  assert.deepEqual(result.strips.left, { left: 100, top: 250, width: 200, height: 24 });
  assert.deepEqual(result.strips.right, { left: 400, top: 250, width: 500, height: 24 });
});

test("computeCrosshairStrips handles top-left edge cell (A1) with zero top and left strips", () => {
  const viewport = { left: 50, top: 80, width: 1000, height: 500 };
  const cellA1 = { left: 50, top: 80, width: 100, height: 21 };

  const result = computeCrosshairStrips(viewport, cellA1);
  assert.equal(result.visible, true);
  assert.equal(result.strips.top.height, 0);
  assert.equal(result.strips.left.width, 0);
  assert.deepEqual(result.strips.right, { left: 150, top: 80, width: 900, height: 21 });
  assert.deepEqual(result.strips.bottom, { left: 50, top: 101, width: 100, height: 479 });
});

test("computeCrosshairStrips hides crosshair when selection is scrolled outside viewport", () => {
  const viewport = { left: 100, top: 100, width: 500, height: 400 };
  const offscreenRight = { left: 650, top: 200, width: 100, height: 24 };
  const offscreenAbove = { left: 200, top: 50, width: 100, height: 24 };

  assert.deepEqual(computeCrosshairStrips(viewport, offscreenRight), { visible: false, strips: null });
  assert.deepEqual(computeCrosshairStrips(viewport, offscreenAbove), { visible: false, strips: null });
});

test("computeCrosshairStrips clamps partially visible multi-cell selection cleanly to viewport", () => {
  const viewport = { left: 100, top: 100, width: 400, height: 300 };
  const partialSelection = { left: 450, top: 80, width: 120, height: 60 };

  const result = computeCrosshairStrips(viewport, partialSelection);
  assert.equal(result.visible, true);
  assert.deepEqual(result.strips.top, { left: 450, top: 100, width: 50, height: 0 });
  assert.deepEqual(result.strips.bottom, { left: 450, top: 140, width: 50, height: 260 });
  assert.deepEqual(result.strips.left, { left: 100, top: 100, width: 350, height: 40 });
  assert.deepEqual(result.strips.right, { left: 500, top: 100, width: 0, height: 40 });
});

test("computeCrosshairStrips fails safely on invalid or zero-area rects", () => {
  assert.deepEqual(computeCrosshairStrips(null, { left: 0, top: 0, width: 10, height: 10 }), {
    visible: false,
    strips: null
  });
  assert.deepEqual(
    computeCrosshairStrips({ left: 0, top: 0, width: 0, height: 100 }, { left: 0, top: 0, width: 10, height: 10 }),
    { visible: false, strips: null }
  );
});

test("mergeSelectionRects reconstructs exact bounding box from 4 Google Sheets edge border divs", () => {
  const fourEdges = [
    { left: 200, top: 150, width: 100, height: 2 },   // top border
    { left: 200, top: 172, width: 100, height: 2 },   // bottom border
    { left: 200, top: 150, width: 2, height: 24 },    // left border
    { left: 298, top: 150, width: 2, height: 24 }     // right border
  ];

  const merged = mergeSelectionRects(fourEdges);
  assert.deepEqual(merged, {
    left: 200,
    top: 150,
    right: 300,
    bottom: 174,
    width: 100,
    height: 24
  });
});

test("resolveGridViewportFromCandidates unions 4 frozen-pane canvases clamped to container", () => {
  const container = { left: 46, top: 120, width: 1000, height: 600 };
  const frozenCanvases = [
    { left: 46, top: 120, width: 200, height: 60 },    // top-left frozen corner
    { left: 246, top: 120, width: 800, height: 60 },   // top frozen header row
    { left: 46, top: 180, width: 200, height: 540 },   // left frozen column
    { left: 246, top: 180, width: 800, height: 540 }   // main scrollable grid
  ];

  const resolved = resolveGridViewportFromCandidates(container, frozenCanvases);
  assert.deepEqual(resolved, { left: 46, top: 120, width: 1000, height: 600 });
});

test("resolveGridViewportFromCandidates falls back safely to container when no canvases exist", () => {
  const container = { left: 46, top: 120, width: 900, height: 500 };
  assert.deepEqual(resolveGridViewportFromCandidates(container, []), container);
  assert.equal(resolveGridViewportFromCandidates(null, []), null);
});

test("resolveGridViewportFromCandidates keeps frozen rows thinner than 20px (Sheets zoomed out)", () => {
  const container = { left: 0, top: 0, width: 1000, height: 600 };
  const canvases = [
    { left: 0, top: 100, width: 1000, height: 16 },
    { left: 0, top: 116, width: 1000, height: 484 }
  ];
  assert.deepEqual(resolveGridViewportFromCandidates(container, canvases), { left: 0, top: 100, width: 1000, height: 500 });
});

test("a lone tiny canvas is not mistaken for the grid", () => {
  const container = { left: 0, top: 0, width: 1000, height: 600 };
  assert.deepEqual(resolveGridViewportFromCandidates(container, [{ left: 5, top: 5, width: 10, height: 10 }]), container);
});
