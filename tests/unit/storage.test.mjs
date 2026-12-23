import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SETTINGS,
  STORAGE_KEY,
  loadSettings,
  resetSettings,
  resolveEffectiveTheme,
  sanitizeSettings,
  saveSettings
} from "../../src/shared/storage.js";

function createMemoryStorage(initial = {}) {
  const store = { ...initial };
  return {
    async get(keys) {
      const out = {};
      for (const key of keys) {
        if (key in store) {
          out[key] = store[key];
        }
      }
      return out;
    },
    async set(items) {
      Object.assign(store, items);
    }
  };
}

test("sanitizeSettings returns safe defaults for empty, legacy, or malformed inputs", () => {
  assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings(undefined), DEFAULT_SETTINGS);
  assert.deepEqual(
    sanitizeSettings({ enabled: "yes", highlightStyle: "monochrome", appearanceMode: "sepia" }),
    DEFAULT_SETTINGS
  );
});

test("sanitizeSettings accepts light-blue, black-bg-white-text, and white-bg-black-text", () => {
  assert.deepEqual(
    sanitizeSettings({
      enabled: false,
      highlightStyle: "black-bg-white-text",
      appearanceMode: "dark"
    }),
    {
      enabled: false,
      highlightStyle: "black-bg-white-text",
      appearanceMode: "dark"
    }
  );
  assert.deepEqual(
    sanitizeSettings({
      enabled: true,
      highlightStyle: "white-bg-black-text",
      appearanceMode: "light"
    }),
    {
      enabled: true,
      highlightStyle: "white-bg-black-text",
      appearanceMode: "light"
    }
  );
});

test("resolveEffectiveTheme honors light, dark, and auto modes for settings window", () => {
  assert.equal(resolveEffectiveTheme("light", true), "light");
  assert.equal(resolveEffectiveTheme("dark", false), "dark");
  assert.equal(resolveEffectiveTheme("auto", true), "dark");
  assert.equal(resolveEffectiveTheme("auto", false), "light");
});

test("loadSettings, saveSettings, and resetSettings persist cleanly", async () => {
  const storage = createMemoryStorage();

  const initial = await loadSettings(storage);
  assert.deepEqual(initial, DEFAULT_SETTINGS);

  const updated = await saveSettings(
    { highlightStyle: "black-bg-white-text", appearanceMode: "dark" },
    storage
  );
  assert.deepEqual(updated, {
    enabled: true,
    highlightStyle: "black-bg-white-text",
    appearanceMode: "dark"
  });

  const reloaded = await loadSettings(storage);
  assert.deepEqual(reloaded, updated);

  const reset = await resetSettings(storage);
  assert.deepEqual(reset, DEFAULT_SETTINGS);
  assert.deepEqual((await storage.get([STORAGE_KEY]))[STORAGE_KEY], DEFAULT_SETTINGS);
});

function createSlowStorage() {
  const memory = createMemoryStorage();
  const tick = () => new Promise((resolve) => setImmediate(resolve));
  return {
    get: async (keys) => { await tick(); return memory.get(keys); },
    set: async (items) => { await tick(); return memory.set(items); }
  };
}

test("concurrent updates to different settings are both kept", async () => {
  const storage = createSlowStorage();
  await Promise.all([
    saveSettings({ highlightStyle: "white-bg-black-text" }, storage),
    saveSettings({ appearanceMode: "dark" }, storage)
  ]);
  assert.deepEqual(await loadSettings(storage), { enabled: true, highlightStyle: "white-bg-black-text", appearanceMode: "dark" });
});

test("invalid fields in an update leave the stored preference alone", async () => {
  const storage = createMemoryStorage();
  const stored = { enabled: false, highlightStyle: "white-bg-black-text", appearanceMode: "dark" };
  await saveSettings(stored, storage);
  assert.deepEqual(await saveSettings({ enabled: "yes", highlightStyle: "bogus", appearanceMode: 7, extra: 1 }, storage), stored);
  assert.deepEqual(await saveSettings(null, storage), stored);
});

test("a failed write does not block later writes", async () => {
  const failing = { get: async () => ({}), set: async () => { throw new Error("quota"); } };
  await assert.rejects(saveSettings({ enabled: false }, failing));
  assert.equal((await saveSettings({ enabled: false }, createMemoryStorage())).enabled, false);
});
