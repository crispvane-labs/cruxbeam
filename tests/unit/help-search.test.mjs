import assert from "node:assert/strict";
import test from "node:test";
import {
  HELP_TOPICS,
  formatButtonLabel,
  searchHelpTopics
} from "../../src/popup/help-search.js";

test("HELP_TOPICS are sorted alphabetically and exclude disallowed search-operator items", () => {
  const titles = HELP_TOPICS.map((t) => t.title);
  const sorted = [...titles].sort((a, b) => a.localeCompare(b));
  assert.deepEqual(titles, sorted);
  assert.equal(titles.includes("Insert Search Operator"), false);
  assert.equal(titles.includes("Search Operator & Command Reference"), false);
  assert.deepEqual(titles, [
    "About",
    "Features and Usage guide",
    "Legal & Licenses",
    "Privacy & Security",
    "Report a Concern",
    "Third Party Notices & Consent"
  ]);
});

test("formatButtonLabel adds active tick prefix without duplicating", () => {
  assert.equal(formatButtonLabel("Auto mode", true), "✓ Auto mode");
  assert.equal(formatButtonLabel("✓ Auto mode", true), "✓ Auto mode");
  assert.equal(formatButtonLabel("✓ Auto mode", false), "Auto mode");
  assert.equal(formatButtonLabel("Settings", false), "Settings");
});

test("searchHelpTopics supports Boolean AND, OR, NOT, exact phrases, and exclusions", () => {
  assert.equal(searchHelpTopics("").length, HELP_TOPICS.length);

  const andResult = searchHelpTopics("black AND shortcut");
  assert.deepEqual(andResult.map((t) => t.id), ["features-and-usage"]);

  const orResult = searchHelpTopics("vulnerability OR trademark");
  const orIds = orResult.map((t) => t.id);
  assert.ok(orIds.includes("report-a-concern"));
  assert.ok(orIds.includes("legal-and-licenses"));

  const notResult = searchHelpTopics("cruxbeam NOT privacy");
  assert.equal(notResult.some((t) => t.id === "privacy-and-security"), false);

  const excludeResult = searchHelpTopics("google -license");
  assert.equal(excludeResult.some((t) => t.id === "legal-and-licenses"), false);

  const phraseResult = searchHelpTopics('"zero third-party runtime dependencies"');
  assert.deepEqual(phraseResult.map((t) => t.id), ["third-party-notices"]);

  assert.deepEqual(searchHelpTopics("nonexistent-xyz-token-999"), []);
});

test("searchHelpTopics honours parentheses", () => {
  const ids = (query) => searchHelpTopics(query).map((t) => t.id);
  assert.deepEqual(ids("(vulnerability OR shortcut) AND bug"), ["report-a-concern"]);
  assert.deepEqual(ids("bug AND (vulnerability OR shortcut)"), ["report-a-concern"]);
  assert.deepEqual(ids("NOT (cruxbeam OR vulnerability)"), []);
  const excluded = ids("-(privacy OR license)");
  assert.equal(excluded.includes("privacy-and-security"), false);
  assert.equal(excluded.includes("legal-and-licenses"), false);
});

test("searchHelpTopics tolerates half-typed and malformed queries", () => {
  assert.deepEqual(searchHelpTopics('"zero third-party').map((t) => t.id), ["third-party-notices"]);
  for (const query of ["(", ")", "NOT", "AND OR", '"', "-", "()", "((((", "NOT ("]) {
    assert.equal(searchHelpTopics(query).length, HELP_TOPICS.length, query);
  }
  assert.doesNotThrow(() => searchHelpTopics("(".repeat(100000)));
});

test("searchHelpTopics treats Boolean operators (and, or, not) case-insensitively", () => {
  const orLower = searchHelpTopics("vulnerability or trademark");
  const orIds = orLower.map((t) => t.id);
  assert.ok(orIds.includes("report-a-concern"));
  assert.ok(orIds.includes("legal-and-licenses"));

  const andLower = searchHelpTopics("black and shortcut");
  assert.deepEqual(andLower.map((t) => t.id), ["features-and-usage"]);

  const notLower = searchHelpTopics("cruxbeam not privacy");
  assert.equal(notLower.some((t) => t.id === "privacy-and-security"), false);
});
