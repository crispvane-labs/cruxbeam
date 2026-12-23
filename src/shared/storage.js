export const STORAGE_KEY = "cruxbeam_settings_v1";

export const VALID_HIGHLIGHT_STYLES = Object.freeze([
  "light-blue",
  "black-bg-white-text",
  "white-bg-black-text"
]);

export const VALID_APPEARANCE_MODES = Object.freeze([
  "auto",
  "light",
  "dark"
]);

export const MESSAGE_TYPES = Object.freeze({
  GET_SETTINGS: "CRUXBEAM_GET_SETTINGS",
  UPDATE_SETTINGS: "CRUXBEAM_UPDATE_SETTINGS",
  RESET_SETTINGS: "CRUXBEAM_RESET_SETTINGS",
  TOGGLE_ENABLED: "CRUXBEAM_TOGGLE_ENABLED",
  SETTINGS_CHANGED: "CRUXBEAM_SETTINGS_CHANGED"
});

export const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  highlightStyle: "light-blue",
  appearanceMode: "auto"
});

/**
 * Validates and normalizes untrusted or partial settings input.
 * Always returns a clean settings object with safe defaults.
 * @param {unknown} raw
 * @returns {{ enabled: boolean, highlightStyle: "light-blue"|"black-bg-white-text"|"white-bg-black-text", appearanceMode: "auto"|"light"|"dark" }}
 */
export function sanitizeSettings(raw) {
  const input = raw && typeof raw === "object" ? raw : {};

  const enabled =
    typeof input.enabled === "boolean"
      ? input.enabled
      : DEFAULT_SETTINGS.enabled;

  const highlightStyle = VALID_HIGHLIGHT_STYLES.includes(input.highlightStyle)
    ? input.highlightStyle
    : DEFAULT_SETTINGS.highlightStyle;

  const appearanceMode = VALID_APPEARANCE_MODES.includes(input.appearanceMode)
    ? input.appearanceMode
    : DEFAULT_SETTINGS.appearanceMode;

  return {
    enabled,
    highlightStyle,
    appearanceMode
  };
}

/**
 * Resolves the effective color scheme ("light" or "dark") for the Cruxbeam
 * settings/popup window given the user's appearance preference and OS dark flag.
 * @param {"auto"|"light"|"dark"} appearanceMode
 * @param {boolean} prefersDark
 * @returns {"light"|"dark"}
 */
export function resolveEffectiveTheme(appearanceMode, prefersDark) {
  if (appearanceMode === "dark") {
    return "dark";
  }
  if (appearanceMode === "light") {
    return "light";
  }
  return prefersDark ? "dark" : "light";
}

/**
 * Loads validated settings from chrome.storage.local (or an injected storage adapter for tests).
 * @param {{ get: (keys: string[]) => Promise<Record<string, unknown>> }} storageArea
 */
export async function loadSettings(storageArea = globalThis.chrome?.storage?.local) {
  if (!storageArea || typeof storageArea.get !== "function") {
    return { ...DEFAULT_SETTINGS };
  }
  const result = await storageArea.get([STORAGE_KEY]);
  return sanitizeSettings(result?.[STORAGE_KEY]);
}

// Read-modify-write operations run one at a time. Without this, two quick updates both read
// the old value and the second write silently discards the first. The queue holds no settings,
// and Chrome keeps the service worker alive while an event is being handled.
let writeQueue = Promise.resolve();

function enqueueWrite(task) {
  const run = writeQueue.then(task);
  writeQueue = run.catch(() => {});
  return run;
}

/**
 * Applies `mutate(current)` to the stored settings atomically with respect to other writes.
 * Fields with invalid values are ignored, so a malformed update cannot reset a valid preference.
 * @param {(current: ReturnType<typeof sanitizeSettings>) => unknown} mutate
 */
function updateSettings(mutate, storageArea) {
  return enqueueWrite(async () => {
    const next = await loadSettings(storageArea);
    const changes = mutate({ ...next });
    if (changes && typeof changes === "object") {
      if (typeof changes.enabled === "boolean") {
        next.enabled = changes.enabled;
      }
      if (VALID_HIGHLIGHT_STYLES.includes(changes.highlightStyle)) {
        next.highlightStyle = changes.highlightStyle;
      }
      if (VALID_APPEARANCE_MODES.includes(changes.appearanceMode)) {
        next.appearanceMode = changes.appearanceMode;
      }
    }
    if (storageArea && typeof storageArea.set === "function") {
      await storageArea.set({ [STORAGE_KEY]: next });
    }
    return next;
  });
}

/**
 * Merges and persists partial settings into chrome.storage.local.
 * @param {Record<string, unknown>} partial
 */
export function saveSettings(partial, storageArea = globalThis.chrome?.storage?.local) {
  return updateSettings(() => partial, storageArea);
}

/** Flips the crosshair on or off based on the stored value at write time. */
export function toggleEnabled(storageArea = globalThis.chrome?.storage?.local) {
  return updateSettings((current) => ({ enabled: !current.enabled }), storageArea);
}

/** Resets settings to safe defaults in chrome.storage.local. */
export function resetSettings(storageArea = globalThis.chrome?.storage?.local) {
  return updateSettings(() => DEFAULT_SETTINGS, storageArea);
}
