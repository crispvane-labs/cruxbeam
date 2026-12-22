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

  function detectSheetCanvasDark(isRgbColorDark) {
    const candidates = [
      document.getElementById("waffle-grid-container"),
      document.querySelector(".grid-container"),
      document.body,
      document.documentElement
    ];
    for (const el of candidates) {
      if (!el) continue;
      const style = window.getComputedStyle(el);
      if (style.filter && style.filter.includes("invert(")) {
        return true;
      }
      if (isRgbColorDark(style.backgroundColor)) {
        return true;
      }
    }
    return false;
  }

  async function initCrosshair() {
    const ns = root.__CRUXBEAM__;
    if (!ns?.geometry || !ns?.theme || !ns?.CrosshairOverlay || !ns?.SheetsObserver) {
      return;
    }

    const overlay = new ns.CrosshairOverlay();
    const observer = new ns.SheetsObserver({ overlay, geometry: ns.geometry });
    const darkMediaQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;

    let currentSettings = await readSettings();

    function applyState() {
      const prefersDark = Boolean(darkMediaQuery?.matches);
      const isCanvasDark = detectSheetCanvasDark(ns.theme.isRgbColorDark);
      const visualStyle = ns.theme.resolveOverlayVisualStyle({
        highlightStyle: currentSettings.highlightStyle,
        appearanceMode: currentSettings.appearanceMode,
        prefersDark,
        isCanvasDark
      });

      overlay.setVisualStyle(visualStyle);
      if (currentSettings.enabled) {
        observer.start();
      } else {
        observer.stop();
      }
    }

    applyState();

    if (darkMediaQuery && typeof darkMediaQuery.addEventListener === "function") {
      darkMediaQuery.addEventListener("change", () => {
        if (currentSettings.appearanceMode === "auto") {
          applyState();
        }
      });
    }

    if (chrome?.storage?.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== "local" || !changes[STORAGE_KEY]) {
          return;
        }
        currentSettings = normalizeSettings(changes[STORAGE_KEY].newValue);
        applyState();
      });
    }

    window.addEventListener("pagehide", () => {
      observer.stop();
      overlay.destroy();
    });

    document.documentElement.dataset.cruxbeamReady = "true";
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCrosshair, { once: true });
  } else {
    initCrosshair();
  }
})(globalThis);
