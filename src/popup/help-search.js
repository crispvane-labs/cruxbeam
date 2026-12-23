export const HELP_TOPICS = Object.freeze([
  {
    id: "about",
    title: "About",
    keywords: "version cruxbeam crosshair google sheets extension non-affiliation",
    body: [
      "Cruxbeam — Crosshair Highlighter for Google Sheets™ (v0.2.3).",
      "Cruxbeam renders a fast, non-destructive row-and-column '+' crosshair overlay in your browser without modifying spreadsheet cells, formulas, or version history.",
      "Independent product: not affiliated with, sponsored by, or endorsed by Google LLC or Alphabet Inc. Google Sheets™ is a trademark of Google LLC."
    ]
  },
  {
    id: "features-and-usage",
    title: "Features and Usage guide",
    keywords: "crosshair light blue black highlight white text auto mode shortcut mapping unassigned",
    body: [
      "Click any cell or drag a multi-cell range on Google Sheets™ to highlight both its row and column while keeping the active cell unobstructed.",
      "System Light Blue (Default): translucent light-blue strips that preserve existing cell text colors.",
      "Black Highlight / White Text & White Highlight / Black Text: high-contrast crosshair modes rendered via non-destructive visual compositing so cell text remains crisp and readable without modifying spreadsheet data.",
      "Switch Light/Dark modes (Auto mode, Light mode, Dark mode) changes the appearance of the Cruxbeam settings window only.",
      "Shortcut Mapping: all keyboard shortcuts are unassigned by default. Click Shortcut Mapping in Settings to open your browser's extension shortcut manager and assign custom keys."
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

const MAX_QUERY_LENGTH = 200;

function tokenizeQuery(query) {
  return query.match(/-?"[^"]*"|-(?=\()|\(|\)|[^\s()]+/g) || [];
}

/**
 * Parses a query into a matcher function, or null when it holds no usable term.
 * Precedence, tightest first: parentheses, NOT / -exclusion, AND (explicit or implicit), OR.
 * Unbalanced parentheses and dangling operators are tolerated because the query is
 * evaluated on every keystroke.
 */
function parseQuery(tokens) {
  let pos = 0;

  function isOp(token, op) {
    return typeof token === "string" && token.toUpperCase() === op;
  }

  function parseOr() {
    const branches = [parseAnd()];
    while (isOp(tokens[pos], "OR")) {
      pos += 1;
      branches.push(parseAnd());
    }
    const active = branches.filter(Boolean);
    return active.length ? (text) => active.some((matches) => matches(text)) : null;
  }

  function parseAnd() {
    const clauses = [];
    while (pos < tokens.length && !isOp(tokens[pos], "OR") && tokens[pos] !== ")") {
      if (isOp(tokens[pos], "AND")) {
        pos += 1;
        continue;
      }
      const clause = parseUnary();
      if (clause) {
        clauses.push(clause);
      }
    }
    return clauses.length ? (text) => clauses.every((matches) => matches(text)) : null;
  }

  function parseUnary() {
    const token = tokens[pos];
    if (token === undefined || isOp(token, "OR") || token === ")") {
      return null;
    }
    pos += 1;
    if (isOp(token, "NOT") || token === "-") {
      const inner = parseUnary();
      return inner ? (text) => !inner(text) : null;
    }
    if (token === "(") {
      const inner = parseOr();
      if (tokens[pos] === ")") {
        pos += 1;
      }
      return inner;
    }
    const negated = token.startsWith("-") && token.length > 1;
    // Quotes are stripped even when unclosed, so a half-typed phrase still matches
    const term = token.slice(negated ? 1 : 0).replaceAll('"', "").trim().toLowerCase();
    if (!term) {
      return null;
    }
    return negated ? (text) => !text.includes(term) : (text) => text.includes(term);
  }

  let matcher = null;
  while (pos < tokens.length) {
    const next = parseOr();
    if (next) {
      const previous = matcher;
      matcher = previous ? (text) => previous(text) && next(text) : next;
    }
    // Skip an unmatched closing parenthesis
    pos += 1;
  }
  return matcher;
}

/**
 * Evaluates Boolean search queries: AND (explicit or implicit), OR, NOT, -exclusion,
 * "exact phrase" and parentheses.
 * @param {string} query
 * @param {readonly Array<{id:string, title:string, keywords:string, body:string[]}>} topics
 */
export function searchHelpTopics(query, topics = HELP_TOPICS) {
  const text = typeof query === "string" ? query.slice(0, MAX_QUERY_LENGTH) : "";
  const matcher = parseQuery(tokenizeQuery(text));
  if (!matcher) {
    return [...topics];
  }
  return topics.filter((topic) =>
    matcher(`${topic.title} ${topic.keywords} ${topic.body.join(" ")}`.toLowerCase())
  );
}
