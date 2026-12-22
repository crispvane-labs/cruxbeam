import {
  DEFAULT_SETTINGS,
  MESSAGE_TYPES,
  loadSettings,
  resetSettings,
  saveSettings
} from "./shared/storage.js";

async function syncBadge(enabled) {
  if (!chrome?.action) {
    return;
  }
  await chrome.action.setBadgeText({ text: enabled ? "" : "OFF" });
  if (!enabled) {
    await chrome.action.setBadgeBackgroundColor({ color: "#000000" });
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await loadSettings();
  const saved = await saveSettings({ ...DEFAULT_SETTINGS, ...existing });
  await syncBadge(saved.enabled);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-crosshair") {
    return;
  }
  const current = await loadSettings();
  const updated = await saveSettings({ enabled: !current.enabled });
  await syncBadge(updated.enabled);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!sender || sender.id !== chrome.runtime.id) {
    return false;
  }
  if (!message || typeof message.type !== "string") {
    return false;
  }

  (async () => {
    switch (message.type) {
      case MESSAGE_TYPES.GET_SETTINGS: {
        const settings = await loadSettings();
        sendResponse({ ok: true, settings });
        break;
      }
      case MESSAGE_TYPES.UPDATE_SETTINGS: {
        const settings = await saveSettings(message.payload);
        await syncBadge(settings.enabled);
        sendResponse({ ok: true, settings });
        break;
      }
      case MESSAGE_TYPES.TOGGLE_ENABLED: {
        const current = await loadSettings();
        const settings = await saveSettings({ enabled: !current.enabled });
        await syncBadge(settings.enabled);
        sendResponse({ ok: true, settings });
        break;
      }
      case MESSAGE_TYPES.RESET_SETTINGS: {
        const settings = await resetSettings();
        await syncBadge(settings.enabled);
        sendResponse({ ok: true, settings });
        break;
      }
      default:
        sendResponse({ ok: false, error: "UNKNOWN_MESSAGE_TYPE" });
    }
  })().catch(() => {
    sendResponse({ ok: false, error: "INTERNAL_ERROR" });
  });

  return true;
});
