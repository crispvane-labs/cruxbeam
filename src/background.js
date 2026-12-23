import {
  MESSAGE_TYPES,
  loadSettings,
  resetSettings,
  saveSettings,
  toggleEnabled
} from "./shared/storage.js";

async function syncBadge(enabled) {
  if (!chrome?.action) {
    return;
  }
  try {
    await chrome.action.setBadgeText({ text: enabled ? "" : "OFF" });
    if (!enabled) {
      await chrome.action.setBadgeBackgroundColor({ color: "#000000" });
    }
  } catch {
    // The badge only mirrors a setting that is already saved, so its failure is not a save failure
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  // Persists a complete, validated settings object while keeping existing preferences
  const saved = await saveSettings({});
  await syncBadge(saved.enabled);
});

chrome.runtime.onStartup.addListener(async () => {
  const settings = await loadSettings();
  await syncBadge(settings.enabled);
});

const COMMAND_STYLE_MAP = Object.freeze({
  "style-light-blue": "light-blue",
  "style-black-white": "black-bg-white-text",
  "style-white-black": "white-bg-black-text"
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === "toggle-crosshair") {
    const updated = await toggleEnabled();
    await syncBadge(updated.enabled);
    return;
  }
  const style = COMMAND_STYLE_MAP[command];
  if (style) {
    const updated = await saveSettings({ highlightStyle: style });
    await syncBadge(updated.enabled);
  }
});

/**
 * Only Cruxbeam's own extension pages send messages. `sender.id` alone also matches our content
 * script, which runs inside the docs.google.com renderer, so the sender URL is checked as well.
 */
function isTrustedSender(sender) {
  return (
    sender?.id === chrome.runtime.id &&
    typeof sender.url === "string" &&
    sender.url.startsWith(chrome.runtime.getURL(""))
  );
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!isTrustedSender(sender)) {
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
        const settings = await toggleEnabled();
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
