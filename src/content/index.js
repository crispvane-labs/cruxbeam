((root) => {
  "use strict";

  const STORAGE_KEY = "cruxbeam_settings_v1";
  const VALID_STYLES = ["light-blue", "black-bg-white-text", "white-bg-black-text"];

  function normalizeSettings(raw) {
    const stored = raw && typeof raw === "object" ? raw : {};
    return {
      enabled: typeof stored.enabled === "boolean" ? stored.enabled : true,
      highlightStyle: VALID_STYLES.includes(stored.highlightStyle)
        ? stored.highlightStyle
        : "light-blue"
    };
  }

  /**
   * After the extension is updated, reloaded, disabled or removed, this script keeps running
   * in already-open tabs but loses its extension APIs and can no longer be switched off.
   */
  function isExtensionContextAlive() {
    try {
      return Boolean(chrome?.runtime?.id);
    } catch {
      return false;
    }
  }

  async function readSettings() {
    try {
      const result = await chrome.storage.local.get([STORAGE_KEY]);
      return normalizeSettings(result?.[STORAGE_KEY]);
    } catch {
      return normalizeSettings(null);
    }
  }

  function readCanvasLayers() {
    const layers = [];
    let el =
      document.querySelector("#waffle-grid-container canvas") ||
      document.getElementById("waffle-grid-container") ||
      document.querySelector(".grid-container") ||
      document.body;
    for (; el; el = el.parentElement) {
      const { backgroundColor, filter } = window.getComputedStyle(el);
      layers.push({ backgroundColor, filter });
    }
    return layers;
  }

  async function initCrosshair() {
    const ns = root.__CRUXBEAM__;
    if (!ns?.geometry || !ns?.theme || !ns?.CrosshairOverlay || !ns?.SheetsObserver) {
      return;
    }

    const overlay = new ns.CrosshairOverlay();
    let currentSettings = null;
    let settingsVersion = 0;

    // Re-evaluated on every frame that redraws, so a sheet that switches between light and
    // dark after load does not keep a filter chosen for the old surface.
    function refreshVisualStyle() {
      overlay.setVisualStyle(
        ns.theme.resolveOverlayVisualStyle({
          highlightStyle: currentSettings.highlightStyle,
          isCanvasDark: ns.theme.isCanvasDisplayedDark(readCanvasLayers())
        })
      );
    }

    const observer = new ns.SheetsObserver({
      overlay,
      geometry: ns.geometry,
      beforeUpdate() {
        if (!isExtensionContextAlive()) {
          shutDown();
          return false;
        }
        refreshVisualStyle();
        return true;
      }
    });

    function shutDown() {
      observer.stop();
      overlay.destroy();
    }

    function applyState() {
      if (currentSettings.enabled) {
        observer.start();
      } else {
        observer.stop();
      }
    }

    async function loadAndApply() {
      const version = settingsVersion;
      const loaded = await readSettings();
      // A change event that arrived while reading is newer than what was read
      if (version === settingsVersion) {
        currentSettings = loaded;
      }
      applyState();
    }

    // Subscribe before the first read so a change made during start-up is not lost
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local" || !changes[STORAGE_KEY]) {
        return;
      }
      settingsVersion += 1;
      currentSettings = normalizeSettings(changes[STORAGE_KEY].newValue);
      applyState();
    });

    window.addEventListener("pagehide", shutDown);
    // Back/forward cache restores this script without re-running it
    window.addEventListener("pageshow", (event) => {
      if (event.persisted && isExtensionContextAlive()) {
        loadAndApply();
      }
    });

    await loadAndApply();
    document.documentElement.dataset.cruxbeamReady = "true";
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCrosshair, { once: true });
  } else {
    initCrosshair();
  }
})(globalThis);
