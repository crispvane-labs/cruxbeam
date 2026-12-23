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
