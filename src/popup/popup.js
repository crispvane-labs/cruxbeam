import { MESSAGE_TYPES, loadSettings } from "../shared/storage.js";

const toggleBtn = document.getElementById("toggle-btn");

function formatButtonLabel(label, isActive) {
  const clean = label.replace(/^✓\s+/, "");
  return isActive ? `✓ ${clean}` : clean;
}

function renderToggle(enabled) {
  if (!toggleBtn) {
    return;
  }
  toggleBtn.setAttribute("aria-pressed", String(enabled));
  toggleBtn.textContent = formatButtonLabel(
    enabled ? "Crosshair Enabled" : "Crosshair Paused",
    enabled
  );
}

async function init() {
  const settings = await loadSettings();
  renderToggle(settings.enabled);

  toggleBtn?.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: MESSAGE_TYPES.TOGGLE_ENABLED }, (response) => {
      if (response?.ok && response.settings) {
        renderToggle(response.settings.enabled);
      }
    });
  });
}

init();
