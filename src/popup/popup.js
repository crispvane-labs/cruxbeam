import {
  MESSAGE_TYPES,
  STORAGE_KEY,
  loadSettings,
  resolveEffectiveTheme,
  sanitizeSettings
} from "../shared/storage.js";
import { HELP_TOPICS, formatButtonLabel, searchHelpTopics } from "./help-search.js";

const navHelp = document.getElementById("nav-help");
const navSettings = document.getElementById("nav-settings");
const panelHelp = document.getElementById("panel-help");
const panelSettings = document.getElementById("panel-settings");

const toggleBtn = document.getElementById("toggle-btn");
const styleButtons = Array.from(document.querySelectorAll("[data-style]"));
const modeButtons = Array.from(document.querySelectorAll("[data-mode]"));
const shortcutMappingBtn = document.getElementById("shortcut-mapping-btn");
const resetBtn = document.getElementById("reset-btn");
const statusNote = document.getElementById("status-note");

const helpSearchInput = document.getElementById("help-search-input");
const helpListView = document.getElementById("help-list-view");
const helpDetailView = document.getElementById("help-detail-view");
const helpBackBtn = document.getElementById("help-back-btn");
const helpDetailTitle = document.getElementById("help-detail-title");
const helpDetailBody = document.getElementById("help-detail-body");
const helpStatus = document.getElementById("help-status");

const darkMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

const STYLE_LABELS = {
  "light-blue": "System Light Blue",
  "black-bg-white-text": "Black Highlight / White Text",
  "white-bg-black-text": "White Highlight / Black Text"
};

const MODE_LABELS = {
  auto: "Auto mode",
  light: "Light mode",
  dark: "Dark mode"
};

const DEFAULT_SHORTCUT_NOTE = "Shortcuts: Unassigned";
let shortcutNote = DEFAULT_SHORTCUT_NOTE;

async function refreshShortcutSummary() {
  const api = globalThis.browser?.commands ?? globalThis.chrome?.commands;
  if (!api || typeof api.getAll !== "function") {
    shortcutNote = DEFAULT_SHORTCUT_NOTE;
    if (statusNote) {
      statusNote.textContent = shortcutNote;
    }
    return;
  }
  try {
    const commands = await api.getAll();
    const assigned = Array.isArray(commands)
      ? commands
          .filter((cmd) => cmd && typeof cmd.shortcut === "string" && cmd.shortcut.trim() !== "")
          .map((cmd) => cmd.shortcut.trim())
      : [];
    shortcutNote = assigned.length > 0
      ? `Shortcuts: ${assigned.join(", ")}`
      : DEFAULT_SHORTCUT_NOTE;
  } catch {
    shortcutNote = DEFAULT_SHORTCUT_NOTE;
  }
  if (statusNote) {
    statusNote.textContent = shortcutNote;
  }
}

async function openShortcutMapping() {
  if (shortcutMappingBtn) {
    shortcutMappingBtn.classList.add("is-selected");
    shortcutMappingBtn.textContent = formatButtonLabel("Shortcut Mapping", true);
    setTimeout(() => {
      shortcutMappingBtn.classList.remove("is-selected");
      shortcutMappingBtn.textContent = formatButtonLabel("Shortcut Mapping", false);
    }, 1200);
  }

  try {
    if (typeof globalThis.browser?.commands?.openShortcutSettings === "function") {
      await globalThis.browser.commands.openShortcutSettings();
      return;
    }
    const isFirefox = typeof navigator === "object" && /Firefox/i.test(navigator.userAgent || "");
    if (!isFirefox && typeof globalThis.chrome?.tabs?.create === "function") {
      await globalThis.chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
      return;
    }
  } catch {
    // Fall through to manual guidance below
  }

  if (statusNote) {
    const isFirefox = typeof navigator === "object" && /Firefox/i.test(navigator.userAgent || "");
    statusNote.textContent = isFirefox
      ? "Open about:addons → ⚙ → Manage Extension Shortcuts"
      : "Open chrome://extensions/shortcuts to assign keys";
  }
}

let currentSettings = null;
let settingsVersion = 0;
let activeTab = "settings";
let activeHelpTopicId = null;

function applyPopupTheme(appearanceMode) {
  const effective = resolveEffectiveTheme(appearanceMode, darkMediaQuery.matches);
  document.documentElement.dataset.theme = effective;
}

function renderTabs() {
  const isHelp = activeTab === "help";

  navHelp?.setAttribute("aria-selected", String(isHelp));
  navSettings?.setAttribute("aria-selected", String(!isHelp));
  // Roving tabindex: Tab reaches the selected tab, arrow keys move between tabs
  navHelp?.setAttribute("tabindex", isHelp ? "0" : "-1");
  navSettings?.setAttribute("tabindex", isHelp ? "-1" : "0");

  if (navHelp) {
    navHelp.textContent = formatButtonLabel("Help", isHelp);
  }
  if (navSettings) {
    navSettings.textContent = formatButtonLabel("Settings", !isHelp);
  }

  if (panelHelp) {
    panelHelp.hidden = !isHelp;
  }
  if (panelSettings) {
    panelSettings.hidden = isHelp;
  }
}

function renderSettings(settings) {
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

function showHelpList(query = "") {
  activeHelpTopicId = null;
  if (helpDetailView) helpDetailView.hidden = true;
  if (helpListView) {
    helpListView.hidden = false;
    helpListView.textContent = "";
    const matches = searchHelpTopics(query, HELP_TOPICS);
    if (helpStatus) {
      helpStatus.textContent = query.trim()
        ? `${matches.length} Help ${matches.length === 1 ? "topic" : "topics"} found`
        : "";
    }
    if (matches.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No matching Help topics found.";
      helpListView.appendChild(empty);
      return;
    }
    for (const topic of matches) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "action-btn help-topic-btn";
      btn.dataset.topic = topic.id;
      btn.textContent = formatButtonLabel(topic.title, false);
      btn.addEventListener("click", () => {
        showHelpDetail(topic.id);
      });
      helpListView.appendChild(btn);
    }
  }
}

function showHelpDetail(topicId) {
  const topic = HELP_TOPICS.find((t) => t.id === topicId);
  if (!topic) {
    showHelpList(helpSearchInput?.value || "");
    return;
  }
  activeHelpTopicId = topic.id;
  if (helpListView) helpListView.hidden = true;
  if (helpDetailView) helpDetailView.hidden = false;
  if (helpDetailTitle) helpDetailTitle.textContent = topic.title;
  if (helpDetailBody) {
    helpDetailBody.textContent = "";
    for (const para of topic.body) {
      const p = document.createElement("p");
      p.textContent = para;
      helpDetailBody.appendChild(p);
    }
  }
  helpBackBtn?.focus();
}

/** Returns from a Help topic to the list, keeping keyboard focus on the topic just read. */
function closeHelpDetail() {
  const topicId = activeHelpTopicId;
  showHelpList(helpSearchInput?.value || "");
  const origin = helpListView?.querySelector(`[data-topic="${topicId}"]`);
  (origin || helpSearchInput)?.focus();
}

async function sendMessage(message) {
  const version = settingsVersion;
  try {
    const response = await chrome.runtime.sendMessage(message);
    if (response?.ok && response.settings) {
      // A change event that arrived meanwhile is at least as new as this reply
      if (version === settingsVersion) {
        renderSettings(response.settings);
      }
      if (statusNote) {
        statusNote.textContent = shortcutNote;
      }
      return true;
    }
  } catch {
    // Reported to the user below
  }
  if (statusNote) {
    statusNote.textContent = "Could not save that change. Please try again.";
  }
  return false;
}

function sendUpdate(payload) {
  return sendMessage({ type: MESSAGE_TYPES.UPDATE_SETTINGS, payload });
}

function selectTab(tab) {
  activeTab = tab;
  renderTabs();
  if (tab === "help") {
    showHelpList(helpSearchInput?.value || "");
  }
}

async function init() {
  // Paint Auto immediately so a dark OS theme does not flash the default light popup
  // while chrome.storage.local is still loading.
  applyPopupTheme("auto");

  // Keeps the window in step with the keyboard shortcut while it is open. Subscribed before the
  // first read so a change made during start-up is not lost.
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes[STORAGE_KEY]) {
      settingsVersion += 1;
      renderSettings(sanitizeSettings(changes[STORAGE_KEY].newValue));
    }
  });

  const version = settingsVersion;
  const settings = await loadSettings().catch(() => sanitizeSettings(null));
  renderTabs();
  if (version === settingsVersion) {
    renderSettings(settings);
  }
  await refreshShortcutSummary();
  showHelpList("");

  navHelp?.addEventListener("click", () => {
    selectTab("help");
    helpSearchInput?.focus();
  });

  navSettings?.addEventListener("click", () => selectTab("settings"));

  for (const tab of [navHelp, navSettings]) {
    tab?.addEventListener("keydown", (event) => {
      let target = null;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        target = tab === navHelp ? navSettings : navHelp;
      } else if (event.key === "Home") {
        target = navHelp;
      } else if (event.key === "End") {
        target = navSettings;
      }
      if (target) {
        event.preventDefault();
        selectTab(target === navHelp ? "help" : "settings");
        target.focus();
      }
    });
  }

  toggleBtn?.addEventListener("click", () => sendMessage({ type: MESSAGE_TYPES.TOGGLE_ENABLED }));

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

  shortcutMappingBtn?.addEventListener("click", () => {
    openShortcutMapping();
  });

  resetBtn?.addEventListener("click", async () => {
    if (!(await sendMessage({ type: MESSAGE_TYPES.RESET_SETTINGS }))) {
      return;
    }
    resetBtn.classList.add("is-selected");
    resetBtn.textContent = formatButtonLabel("Reset to Defaults", true);
    if (statusNote) {
      statusNote.textContent = `Defaults restored. ${shortcutNote}`;
    }
    setTimeout(() => {
      resetBtn.classList.remove("is-selected");
      resetBtn.textContent = formatButtonLabel("Reset to Defaults", false);
    }, 1200);
  });

  helpSearchInput?.addEventListener("input", () => {
    showHelpList(helpSearchInput.value);
  });

  helpBackBtn?.addEventListener("click", closeHelpDetail);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && activeTab === "help" && activeHelpTopicId) {
      event.preventDefault();
      closeHelpDetail();
    }
  });

  darkMediaQuery.addEventListener("change", () => {
    if (currentSettings?.appearanceMode === "auto") {
      applyPopupTheme("auto");
    }
  });
}

init();
