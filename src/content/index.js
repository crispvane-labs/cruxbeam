((root) => {
  "use strict";

  const STORAGE_KEY = "cruxbeam_settings_v1";

  function normalizeSettings(raw) {
    const stored = raw && typeof raw === "object" ? raw : {};
    return {
      enabled: typeof stored.enabled === "boolean" ? stored.enabled : true,
      highlightStyle: stored.highlightStyle === "monochrome" ? "monochrome" : "light-blue",
      appearanceMode: ["auto", "light", "dark"].includes(stored.appearanceMode)
        ? stored.appearanceMode
        : "auto"
    };
  }

  function readSettings() {
    return new Promise((resolve) => {
      if (!chrome?.storage?.local) {
        resolve(normalizeSettings(null));
        return;
      }
      chrome.storage.local.get([STORAGE_KEY], (result) => {
        resolve(normalizeSettings(result?.[STORAGE_KEY]));
      });
    });
  }

  async function initCrosshair() {
    const ns = root.__CRUXBEAM__;
    if (!ns?.geometry || !ns?.CrosshairOverlay || !ns?.SheetsObserver) {
      return;
    }

    const overlay = new ns.CrosshairOverlay();
    const observer = new ns.SheetsObserver({ overlay, geometry: ns.geometry });

    function applySettings(settings) {
      if (settings.enabled) {
        observer.start();
      } else {
        observer.stop();
      }
    }

    const initial = await readSettings();
    applySettings(initial);

    if (chrome?.storage?.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== "local" || !changes[STORAGE_KEY]) {
          return;
        }
        applySettings(normalizeSettings(changes[STORAGE_KEY].newValue));
      });
    }

    document.documentElement.dataset.cruxbeamReady = "true";
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCrosshair, { once: true });
  } else {
    initCrosshair();
  }
})(globalThis);
