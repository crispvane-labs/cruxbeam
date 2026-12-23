// Runs the real observer, geometry, theme and index scripts against a small fake DOM.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(import.meta.dirname, "../..");
const KEY = "cruxbeam_settings_v1";
// Counts event-loop turns, not milliseconds: a short timer can fire before the queued frame when
// the machine is busy, which made these tests fail at random.
async function settle() {
  for (let turn = 0; turn < 10; turn += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

class FakeElement {
  constructor({ cls = "", id = "", rect = [0, 0, 0, 0], style = {}, attrs = {} } = {}, children = []) {
    Object.assign(this, { cls, id, rect, attrs, children, parentElement: null, isConnected: true, dataset: {} });
    this.style = { position: "absolute", overflowX: "visible", overflowY: "visible", ...style };
    for (const child of children) {
      child.parentElement = this;
    }
  }
  getBoundingClientRect() {
    const [left, top, width, height] = this.rect;
    return { left, top, width, height, right: left + width, bottom: top + height };
  }
  all() {
    return this.children.flatMap((child) => [child, ...child.all()]);
  }
  querySelectorAll(selector) {
    return this.all().filter((el) => {
      const target = selector.split(" ").pop();
      if (target === "canvas") return el.cls === "canvas";
      if (target.startsWith("#")) return el.id === target.slice(1);
      if (target.startsWith("[role")) return el.attrs.role === target.match(/role='(\w+)'/)[1];
      if (target.startsWith("[class")) return el.cls.includes("active-cell-border");
      return el.cls === target.slice(1).split(":")[0];
    });
  }
}

const hidden = { overflowX: "hidden", overflowY: "hidden" };
const borders = (cls, [l, t, w, h]) =>
  [[l, t, w, 2], [l, t + h - 2, w, 2], [l, t, 2, h], [l + w - 2, t, 2, h]].map(
    (rect) => new FakeElement({ cls, rect })
  );

/** 1000x500 grid at y=100 with a 21px frozen row above the scrolling pane. */
function mount({ main = [], frozen = [], bodyChildren = [], bodyBg = "rgb(255, 255, 255)", settings, slowRead } = {}) {
  const pane = (rect, extra) =>
    new FakeElement({ rect, style: hidden }, [new FakeElement({ cls: "canvas", rect }), ...extra]);
  const grid = new FakeElement({ id: "waffle-grid-container", rect: [0, 100, 1000, 500], style: { backgroundColor: "rgb(255, 255, 255)" } }, [
    new FakeElement({ cls: "grid-scrollable-wrapper", rect: [0, 100, 1000, 500], style: hidden }, [
      pane([0, 100, 1000, 21], frozen),
      pane([0, 121, 1000, 479], main)
    ])
  ]);
  const body = new FakeElement({ rect: [0, 0, 1000, 600], style: { backgroundColor: bodyBg } }, [grid, ...bodyChildren]);
  const html = new FakeElement({ rect: [0, 0, 1000, 600] }, [body]);
  const windowListeners = {};
  const env = { strips: null, style: null, destroyed: false, observed: null, windowListeners, emitStorage: null };
  const document = {
    readyState: "complete", body, documentElement: html,
    querySelectorAll: (s) => html.querySelectorAll(s),
    querySelector: (s) => html.querySelectorAll(s)[0] || null,
    getElementById: (id) => html.querySelectorAll(`#${id}`)[0] || null,
    addEventListener() {}, removeEventListener() {}
  };
  const window = {
    getComputedStyle: (el) => ({ display: "block", visibility: "visible", opacity: "1", backgroundColor: "rgba(0, 0, 0, 0)", filter: "none", ...el.style }),
    addEventListener: (name, fn) => { windowListeners[name] = fn; },
    removeEventListener() {}
  };
  const chrome = {
    runtime: { id: "x" },
    storage: {
      local: {
        // Like Chrome, supports both the promise and the callback form
        get: async (_keys, callback) => {
          const snapshot = { [KEY]: settings };
          await slowRead;
          callback?.(snapshot);
          return snapshot;
        }
      },
      onChanged: { addListener: (fn) => { env.emitStorage = (newValue) => fn({ [KEY]: { newValue } }, "local"); } }
    }
  };
  env.chrome = chrome;
  const globals = {
    __CRUXBEAM__: {
      CrosshairOverlay: class {
        render(strips) { env.strips = strips; }
        hide() { env.strips = null; }
        destroy() { env.strips = null; env.destroyed = true; }
        setVisualStyle(style) { env.style = style; }
      }
    }
  };
  class MutationObserver {
    constructor(callback) { env.mutate = callback; }
    observe(target) { env.observed = target; }
    disconnect() {}
  }
  for (const file of ["geometry", "theme", "observer", "index"]) {
    const source = fs.readFileSync(path.join(ROOT, `src/content/${file}.js`), "utf8");
    new Function("globalThis", "window", "document", "chrome", "MutationObserver", "ResizeObserver", "requestAnimationFrame", "cancelAnimationFrame", source)(
      globals, window, document, chrome, MutationObserver, undefined, (fn) => setImmediate(fn), clearImmediate
    );
  }
  env.html = html;
  env.body = body;
  return env;
}

test("crosshair spans the frozen row and leaves the active cell clear", async () => {
  const env = mount({ main: borders("active-cell-border", [300, 310, 100, 21]) });
  await settle();
  assert.deepEqual(env.strips.top, { left: 300, top: 100, width: 100, height: 210 });
  assert.deepEqual(env.strips.right, { left: 400, top: 310, width: 600, height: 21 });
});

test("a cell scrolled beneath the frozen row does not highlight the frozen row", async () => {
  const env = mount({ main: borders("active-cell-border", [300, 100, 100, 21]) });
  await settle();
  assert.equal(env.strips, null);
});

test("a cell partly beneath the frozen row is clipped to its visible part", async () => {
  const env = mount({ main: borders("active-cell-border", [300, 111, 100, 21]) });
  await settle();
  assert.equal(env.strips.left.top, 121);
  assert.equal(env.strips.left.height, 11);
});

test("separate ranges are not merged; the range holding the active cell wins", async () => {
  const env = mount({
    main: [
      ...borders("selection-border", [100, 142, 100, 21]),
      ...borders("selection-border", [300, 310, 200, 42]),
      ...borders("active-cell-border", [300, 310, 100, 21])
    ]
  });
  await settle();
  assert.deepEqual(env.strips.bottom, { left: 300, top: 352, width: 200, height: 248 });
});

test("the autofill handle alone never produces a crosshair", async () => {
  const env = mount({ main: [new FakeElement({ cls: "autofill-cover", rect: [395, 326, 8, 8] })] });
  await settle();
  assert.equal(env.strips, null);
});

test("dialogs mounted outside the grid are observed and hide the crosshair", async () => {
  const env = mount({ main: borders("active-cell-border", [300, 310, 100, 21]) });
  await settle();
  assert.equal(env.observed, env.html);
  const dialog = new FakeElement({ cls: "modal-dialog", rect: [400, 200, 300, 200], attrs: { role: "dialog" } });
  env.body.children.push(dialog);
  env.mutate();
  await settle();
  assert.equal(env.strips, null);
  env.body.children.pop();
  env.mutate();
  await settle();
  assert.ok(env.strips);
});

test("dark page chrome around a white sheet does not select the dark-sheet filter", async () => {
  const env = mount({
    main: borders("active-cell-border", [300, 310, 100, 21]),
    bodyBg: "rgb(32, 33, 36)",
    settings: { enabled: true, highlightStyle: "black-bg-white-text" }
  });
  await settle();
  assert.equal(env.style.backdropFilter, "invert(1)");
});

test("a setting changed while the first read is pending is not overwritten", async () => {
  let release;
  const env = mount({
    main: borders("active-cell-border", [300, 310, 100, 21]),
    settings: { enabled: true, highlightStyle: "light-blue" },
    slowRead: new Promise((resolve) => { release = resolve; })
  });
  env.emitStorage({ enabled: false, highlightStyle: "light-blue" });
  release();
  await settle();
  assert.equal(env.strips, null);
});

test("crosshair returns after a back/forward cache restore", async () => {
  const env = mount({ main: borders("active-cell-border", [300, 310, 100, 21]) });
  await settle();
  env.windowListeners.pagehide({ persisted: true });
  assert.equal(env.strips, null);
  env.windowListeners.pageshow({ persisted: true });
  await settle();
  assert.ok(env.strips);
});

test("overlay is removed once the extension context is invalidated", async () => {
  const env = mount({ main: borders("active-cell-border", [300, 310, 100, 21]) });
  await settle();
  env.chrome.runtime.id = undefined;
  env.mutate();
  await settle();
  assert.equal(env.strips, null);
  assert.equal(env.destroyed, true);
});

test("another range does not take over when the active cell is scrolled out of view", async () => {
  const env = mount({
    main: [
      ...borders("active-cell-border", [300, 60, 100, 21]),
      ...borders("selection-border", [300, 60, 100, 21]),
      ...borders("selection-border", [600, 310, 100, 21])
    ]
  });
  await settle();
  assert.equal(env.strips, null);
});

test("a tall range stays highlighted when only its active cell is scrolled out of view", async () => {
  const env = mount({
    main: [
      ...borders("active-cell-border", [300, 60, 100, 21]),
      ...borders("selection-border", [300, 60, 100, 340]),
      ...borders("selection-border", [600, 310, 100, 21])
    ]
  });
  await settle();
  assert.deepEqual(env.strips.left, { left: 0, top: 121, width: 300, height: 279 });
  assert.deepEqual(env.strips.bottom, { left: 300, top: 400, width: 100, height: 200 });
});

test("a frozen-row range is not mistaken for the range of a cell scrolled beneath it", async () => {
  const env = mount({
    frozen: borders("selection-border", [300, 100, 100, 21]),
    main: borders("active-cell-border", [300, 100, 100, 21])
  });
  await settle();
  assert.equal(env.strips, null);
});

test("an ARIA alert dialog hides the crosshair", async () => {
  const env = mount({
    main: borders("active-cell-border", [300, 310, 100, 21]),
    bodyChildren: [new FakeElement({ rect: [400, 200, 300, 200], attrs: { role: "alertdialog" } })]
  });
  await settle();
  assert.equal(env.strips, null);
});
