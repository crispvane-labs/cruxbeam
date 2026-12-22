(() => {
  "use strict";

  const STORAGE_KEY = "cruxbeam_settings_v1";

  function readSettings() {
    return new Promise((resolve) => {
      if (!chrome?.storage?.local) {
        resolve({ enabled: true, highlightStyle: "light-blue", appearanceMode: "auto" });
        return;
      }
      chrome.storage.local.get([STORAGE_KEY], (result) => {
        const stored = result && result[STORAGE_KEY];
        resolve({
          enabled: typeof stored?.enabled === "boolean" ? stored.enabled : true,
          highlightStyle: stored?.highlightStyle === "monochrome" ? "monochrome" : "light-blue",
          appearanceMode: ["auto", "light", "dark"].includes(stored?.appearanceMode)
            ? stored.appearanceMode
            : "auto"
        });
      });
    });
  }

  async function initFoundation() {
    await readSettings();
    document.documentElement.dataset.cruxbeamReady = "true";
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initFoundation, { once: true });
  } else {
    initFoundation();
  }
})();
