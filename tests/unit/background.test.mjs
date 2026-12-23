import assert from "node:assert/strict";
import test from "node:test";

const ID = "cruxbeamtestid";
const KEY = "cruxbeam_settings_v1";
const listeners = {};
const event = (name) => ({ addListener: (fn) => { listeners[name] = fn; } });
const tick = () => new Promise((resolve) => setImmediate(resolve));
let store = {};
let badge = null;

globalThis.chrome = {
  runtime: {
    id: ID,
    getURL: (p) => `chrome-extension://${ID}/${p}`,
    onInstalled: event("installed"),
    onStartup: event("startup"),
    onMessage: event("message")
  },
  commands: { onCommand: event("command") },
  action: {
    setBadgeText: async ({ text }) => { badge = text; },
    setBadgeBackgroundColor: async () => {}
  },
  storage: {
    local: {
      get: async () => { await tick(); return structuredClone(store); },
      set: async (items) => { await tick(); Object.assign(store, structuredClone(items)); }
    }
  }
};
await import("../../src/background.js");

const popup = { id: ID, url: `chrome-extension://${ID}/src/popup/popup.html` };
const send = (message, sender = popup) =>
  new Promise((resolve) => {
    if (listeners.message(message, sender, resolve) === false) {
      resolve("REJECTED");
    }
  });

test("onMessage accepts only Cruxbeam's own extension pages", async () => {
  store = {};
  const message = { type: "CRUXBEAM_UPDATE_SETTINGS", payload: { enabled: false } };
  const contentScript = { id: ID, url: "https://docs.google.com/spreadsheets/d/x/edit", tab: { id: 1 } };
  assert.equal(await send(message, contentScript), "REJECTED");
  assert.equal(await send(message, { ...popup, id: "otherextension" }), "REJECTED");
  assert.equal(await send(message, { id: ID }), "REJECTED");
  assert.equal(await send(message, null), "REJECTED");
  assert.deepEqual(store, {});
  assert.equal((await send(message)).settings.enabled, false);
});

test("two rapid shortcut presses cancel out instead of losing one", async () => {
  store = {};
  await Promise.all([listeners.command("toggle-crosshair"), listeners.command("toggle-crosshair")]);
  assert.equal(store[KEY].enabled, true);
});

test("style shortcut commands update highlightStyle", async () => {
  store = {};
  await listeners.command("style-black-white");
  assert.equal(store[KEY].highlightStyle, "black-bg-white-text");
  await listeners.command("style-white-black");
  assert.equal(store[KEY].highlightStyle, "white-bg-black-text");
  await listeners.command("style-light-blue");
  assert.equal(store[KEY].highlightStyle, "light-blue");
});

test("browser start-up restores the OFF badge from storage", async () => {
  store = { [KEY]: { enabled: false, highlightStyle: "light-blue", appearanceMode: "auto" } };
  badge = null;
  await listeners.startup();
  assert.equal(badge, "OFF");
});

test("install or update keeps existing preferences", async () => {
  store = { [KEY]: { enabled: false, highlightStyle: "white-bg-black-text", appearanceMode: "dark" } };
  const before = structuredClone(store);
  await listeners.installed();
  assert.deepEqual(store, before);
});

test("a toolbar badge failure does not report a saved change as failed", async () => {
  store = {};
  const original = chrome.action.setBadgeText;
  chrome.action.setBadgeText = async () => { throw new Error("no toolbar"); };
  try {
    const response = await send({ type: "CRUXBEAM_UPDATE_SETTINGS", payload: { enabled: false } });
    assert.equal(response.ok, true);
    assert.equal(store[KEY].enabled, false);
  } finally {
    chrome.action.setBadgeText = original;
  }
});
