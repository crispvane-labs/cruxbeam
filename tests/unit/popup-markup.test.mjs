import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(import.meta.dirname, "../..");
const read = (file) => fs.readFileSync(path.join(ROOT, "src/popup", file), "utf8");
const html = read("popup.html");
const css = read("popup.css");
const js = read("popup.js");

test("every settings button sits in a full-width stack", () => {
  assert.doesNotMatch(html + css, /btn-row/);
  assert.match(css, /\.action-btn \{\s*width: 100%;/);
  assert.match(css, /border-radius: 8px;/);
});

test("header tabs are alphabetical with one roving tab stop", () => {
  const tabs = [...html.matchAll(/<button id="(nav-\w+)"[^>]*role="tab"([^>]*)>/g)];
  assert.deepEqual(tabs.map((m) => m[1]), ["nav-help", "nav-settings"]);
  assert.match(tabs[0][2], /tabindex="-1"/);
  assert.doesNotMatch(tabs[1][2], /tabindex="-1"/);
  assert.match(js, /ArrowLeft/);
});

test("labelled groups carry a role, and search results are announced", () => {
  for (const [tag] of html.matchAll(/<div[^>]*aria-label=[^>]*>/g)) {
    assert.match(tag, /role="/, tag);
  }
  assert.match(html, /id="help-status"[^>]*role="status"/);
});

test("popup has no inline script, inline style or remote resource", () => {
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)|\sstyle=|\son\w+=|https?:/);
});

test("selected buttons invert in both themes", () => {
  const block = (theme) => css.match(new RegExp(`data-theme="${theme}"\\] \\{([^}]*)\\}`))[1];
  assert.match(block("light"), /--btn-selected-bg: #ffffff;\s*--btn-selected-fg: #000000;\s*--btn-selected-border: #000000;/);
  assert.match(block("dark"), /--btn-selected-bg: #000000;\s*--btn-selected-fg: #ffffff;\s*--btn-selected-border: #ffffff;/);
});
