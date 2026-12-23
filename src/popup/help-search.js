export const HELP_TOPICS = Object.freeze([
  {
    id: "about",
    title: "About",
    keywords: "version cruxbeam crosshair google sheets extension non-affiliation",
    body: [
      "Cruxbeam — Crosshair Highlighter for Google Sheets™ (v0.1.0).",
      "Cruxbeam renders a fast, non-destructive row-and-column '+' crosshair overlay in your browser without modifying spreadsheet cells, formulas, or version history.",
      "Independent product: not affiliated with, sponsored by, or endorsed by Google LLC or Alphabet Inc. Google Sheets™ is a trademark of Google LLC."
    ]
  },
  {
    id: "features-and-usage",
    title: "Features and Usage guide",
    keywords: "crosshair light blue black highlight white text auto mode shortcut alt shift h",
    body: [
      "Click any cell or drag a multi-cell range on Google Sheets™ to highlight both its row and column while keeping the active cell unobstructed.",
      "System Light Blue (Default): translucent light-blue strips that preserve existing cell text colors.",
      "Black Highlight / White Text & White Highlight / Black Text: high-contrast crosshair modes rendered via non-destructive visual compositing so cell text remains crisp and readable without modifying spreadsheet data.",
      "Switch Light/Dark modes (Auto mode, Light mode, Dark mode) changes the appearance of the Cruxbeam settings window only.",
      "Keyboard shortcut: press Alt+Shift+H (Option+Shift+H on macOS) to toggle the crosshair on or off."
    ]
  },
  {
    id: "legal-and-licenses",
    title: "Legal & Licenses",
    keywords: "mit license trademark notice australian consumer law copyright",
    body: [
      "Source code is licensed under the MIT License (Cruxbeam Contributors).",
      "Brand assets, the Cruxbeam name, icons, and store listing materials are reserved under TRADEMARK_NOTICE.md and are not granted for third-party store redistribution.",
      "Nothing in these notices excludes, restricts, or modifies any non-excludable consumer guarantee or statutory right under applicable law, including the Australian Consumer Law."
    ]
  },
  {
    id: "privacy-and-security",
    title: "Privacy & Security",
    keywords: "zero pii local storage limited use privacy policy security app 1.7 1.8 adm",
    body: [
      "Zero-PII Local-First Architecture: Cruxbeam collects, stores, sells, and transmits zero personal information, spreadsheet data, analytics, or telemetry.",
      "Only your display preferences (enabled, highlight style, appearance mode) are stored locally in chrome.storage.local.",
      "Australian Privacy Act (APP 1.7–1.9): Cruxbeam does not use personal information in automated decision-making.",
      "Full Privacy Policy (crispvanelabs.com): https://crispvanelabs.com/cruxbeam/privacy"
    ]
  },
  {
    id: "report-a-concern",
    title: "Report a Concern",
    keywords: "bug issue support vulnerability security disclosure contact crispvanelabs",
    body: [
      "For bug reports, accessibility feedback, or general support, visit https://crispvanelabs.com/cruxbeam/support.",
      "For security vulnerabilities, please use coordinated disclosure via GitHub Private Vulnerability Reporting rather than posting publicly."
    ]
  },
  {
    id: "third-party-notices",
    title: "Third Party Notices & Consent",
    keywords: "dependencies third party permissions consent storage host",
    body: [
      "Cruxbeam ships with zero third-party runtime dependencies.",
      "Required permissions: 'storage' (saves local display preferences) and 'https://docs.google.com/spreadsheets/*' (draws the visual crosshair overlay exclusively on Google Sheets™ tabs)."
    ]
  }
]);

/**
 * Dynamically prepends "✓ " to an active/clicked button label without duplicating it.
 * @param {string} label
 * @param {boolean} isActive
 * @returns {string}
 */
export function formatButtonLabel(label, isActive) {
  const clean = String(label || "").replace(/^✓\s+/, "");
  return isActive ? `✓ ${clean}` : clean;
}

function tokenizeQuery(query) {
  const tokens = [];
  const pattern = /(-?"[^"]+"|\(|\)|\bAND\b|\bOR\b|\bNOT\b|[^\s()]+)/g;
  let match;
  while ((match = pattern.exec(query)) !== null) {
    tokens.push(match[0]);
  }
  return tokens;
}

/**
 * Evaluates Tockslip/Sheafmark-aligned Boolean search queries:
 * Supports AND (explicit or implicit), OR, NOT, -exclusion, and "exact phrase".
 * @param {string} query
 * @param {readonly Array<{id:string, title:string, keywords:string, body:string[]}>} topics
 */
export function searchHelpTopics(query, topics = HELP_TOPICS) {
  const trimmed = typeof query === "string" ? query.trim() : "";
  if (!trimmed) {
    return [...topics];
  }

  const tokens = tokenizeQuery(trimmed);
  if (tokens.length === 0) {
    return [...topics];
  }

  // Split into OR-separated groups of AND-combined clauses
  const orGroups = [[]];
  let negateNext = false;

  for (const rawToken of tokens) {
    if (rawToken === "(" || rawToken === ")") {
      continue;
    }
    if (rawToken === "OR") {
      if (orGroups[orGroups.length - 1].length > 0) {
        orGroups.push([]);
      }
      negateNext = false;
      continue;
    }
    if (rawToken === "AND") {
      continue;
    }
    if (rawToken === "NOT") {
      negateNext = true;
      continue;
    }

    let negated = negateNext;
    negateNext = false;
    let term = rawToken;

    if (term.startsWith("-") && term.length > 1) {
      negated = !negated;
      term = term.slice(1);
    }
    if (term.startsWith('"') && term.endsWith('"') && term.length >= 2) {
      term = term.slice(1, -1);
    }
    const normalized = term.trim().toLowerCase();
    if (!normalized) {
      continue;
    }

    orGroups[orGroups.length - 1].push({ term: normalized, negated });
  }

  const activeGroups = orGroups.filter((g) => g.length > 0);
  if (activeGroups.length === 0) {
    return [...topics];
  }

  return topics.filter((topic) => {
    const haystack = `${topic.title} ${topic.keywords} ${topic.body.join(" ")}`.toLowerCase();
    return activeGroups.some((clauses) =>
      clauses.every((clause) => {
        const present = haystack.includes(clause.term);
        return clause.negated ? !present : present;
      })
    );
  });
}
