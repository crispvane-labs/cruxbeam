// Runs the real popup script against a minimal fake DOM.
import assert from "node:assert/strict";
import test from "node:test";

const KEY = "cruxbeam_settings_v1";
const BASE = { enabled: true, highlightStyle: "light-blue", appearanceMode: "auto" };
let loads = 0;

async function settle() {
  for (let turn = 0; turn < 10; turn += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

class FakeElement {
  constructor() {
    Object.assign(this, { attrs: {}, dataset: {}, handlers: {}, children: [], textContent: "", value: "" });
    this.classList = { add() {}, remove() {} };
  }
  setAttribute(name, value) { this.attrs[name] = value; }
  addEventListener(name, fn) { this.handlers[name] = fn; }
  appendChild(child) { this.children.push(child); }
  querySelector() { return null; }
  focus() {}
}

async function openPopup({ respond, read = async () => ({ [KEY]: BASE }), commands = [], onCreateTab, onOpenFirefoxShortcuts }) {
  const elements = {};
  const styleButton = Object.assign(new FakeElement(), { dataset: { style: "white-bg-black-text" } });
  let onChanged = () => {};
  globalThis.document = {
    documentElement: new FakeElement(),
    getElementById: (id) => (elements[id] ??= new FakeElement()),
    querySelectorAll: (selector) => (selector === "[data-style]" ? [styleButton] : []),
    createElement: () => new FakeElement(),
    addEventListener() {}
  };
  globalThis.window = { matchMedia: () => ({ matches: false, addEventListener() {} }) };
  const change = (newValue) => onChanged({ [KEY]: { newValue } }, "local");
  globalThis.chrome = {
    runtime: { sendMessage: (message) => respond(message, change) },
    commands: { getAll: async () => commands },
    tabs: onCreateTab ? { create: onCreateTab } : undefined,
    storage: { local: { get: () => read(change) }, onChanged: { addListener: (fn) => { onChanged = fn; } } }
  };
  globalThis.browser = onOpenFirefoxShortcuts
    ? { commands: { getAll: async () => commands, openShortcutSettings: onOpenFirefoxShortcuts } }
    : undefined;
  loads += 1;
  await import(`../../src/popup/popup.js?load=${loads}`);
  await settle();
  return { elements, styleButton };
}

test("a save error is cleared by the next successful change", async () => {
  let ok = false;
  const { elements, styleButton } = await openPopup({ respond: async () => ({ ok, settings: BASE }) });
  await styleButton.handlers.click();
  await settle();
  assert.match(elements["status-note"].textContent, /Could not save/);
  ok = true;
  await styleButton.handlers.click();
  await settle();
  assert.equal(elements["status-note"].textContent, "Shortcuts: Unassigned");
});

test("Shortcut Mapping opens Chrome shortcuts page and uses Firefox openShortcutSettings when present", async () => {
  let openedUrl = null;
  const chromePopup = await openPopup({
    respond: async () => ({ ok: true, settings: BASE }),
    onCreateTab: async ({ url }) => { openedUrl = url; }
  });
  await chromePopup.elements["shortcut-mapping-btn"].handlers.click();
  await settle();
  assert.equal(openedUrl, "chrome://extensions/shortcuts");

  let firefoxOpened = false;
  const ffPopup = await openPopup({
    respond: async () => ({ ok: true, settings: BASE }),
    onOpenFirefoxShortcuts: async () => { firefoxOpened = true; }
  });
  await ffPopup.elements["shortcut-mapping-btn"].handlers.click();
  await settle();
  assert.equal(firefoxOpened, true);
});

test("a late reply does not overwrite a newer change from the keyboard shortcut", async () => {
  const { elements, styleButton } = await openPopup({
    respond: async (_message, change) => {
      const saved = { ...BASE, highlightStyle: "white-bg-black-text" };
      change(saved);
      change({ ...saved, enabled: false });
      return { ok: true, settings: saved };
    }
  });
  await styleButton.handlers.click();
  await settle();
  assert.equal(elements["toggle-btn"].attrs["aria-pressed"], "false");
  assert.equal(styleButton.attrs["aria-pressed"], "true");
});

test("a change made while the popup is loading is not lost", async () => {
  const { elements } = await openPopup({
    respond: async () => ({ ok: true }),
    read: async (change) => {
      change({ ...BASE, enabled: false });
      return { [KEY]: BASE };
    }
  });
  assert.equal(elements["toggle-btn"].attrs["aria-pressed"], "false");
});
