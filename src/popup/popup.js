import { MESSAGE_TYPES, loadSettings, resolveEffectiveTheme } from "../shared/storage.js";

const toggleBtn = document.getElementById("toggle-btn");
const styleButtons = Array.from(document.querySelectorAll("[data-style]"));
const modeButtons = Array.from(document.querySelectorAll("[data-mode]"));
const darkMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

const STYLE_LABELS = {
  "light-blue": "System Light Blue",
  monochrome: "High-Contrast Monochrome"
};

const MODE_LABELS = {
  auto: "Auto mode",
  light: "Light mode",
  dark: "Dark mode"
};

let currentSettings = null;

function formatButtonLabel(label, isActive) {
  const clean = label.replace(/^✓\s+/, "");
  return isActive ? `✓ ${clean}` : clean;
}

function applyPopupTheme(appearanceMode) {
  const effective = resolveEffectiveTheme(appearanceMode, darkMediaQuery.matches);
  document.documentElement.dataset.theme = effective;
}

function render(settings) {
  currentSettings = settings;
  applyPopupTheme(settings.appearanceMode);

  if (toggleBtn) {
    toggleBtn.setAttribute("aria-pressed", String(settings.enabled));
    toggleBtn.textContent = formatButtonLabel(
      settings.enabled ? "Crosshair Enabled" : "Crosshair Paused",
      settings.enabled
    );
  }

  for (const btn of styleButtons) {
    const key = btn.dataset.style;
    const active = settings.highlightStyle === key;
    btn.setAttribute("aria-pressed", String(active));
    btn.textContent = formatButtonLabel(STYLE_LABELS[key], active);
  }

  for (const btn of modeButtons) {
    const key = btn.dataset.mode;
    const active = settings.appearanceMode === key;
    btn.setAttribute("aria-pressed", String(active));
    btn.textContent = formatButtonLabel(MODE_LABELS[key], active);
  }
}

function sendUpdate(payload) {
  chrome.runtime.sendMessage(
    { type: MESSAGE_TYPES.UPDATE_SETTINGS, payload },
    (response) => {
      if (response?.ok && response.settings) {
        render(response.settings);
      }
    }
  );
}

async function init() {
  const settings = await loadSettings();
  render(settings);

  toggleBtn?.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: MESSAGE_TYPES.TOGGLE_ENABLED }, (response) => {
      if (response?.ok && response.settings) {
        render(response.settings);
      }
    });
  });

  for (const btn of styleButtons) {
    btn.addEventListener("click", () => {
      sendUpdate({ highlightStyle: btn.dataset.style });
    });
  }

  for (const btn of modeButtons) {
    btn.addEventListener("click", () => {
      sendUpdate({ appearanceMode: btn.dataset.mode });
    });
  }

  darkMediaQuery.addEventListener("change", () => {
    if (currentSettings?.appearanceMode === "auto") {
      applyPopupTheme("auto");
    }
  });
}

init();
