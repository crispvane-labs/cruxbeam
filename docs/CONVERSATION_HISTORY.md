# Conversation History Summary — Cruxbeam

**Date:** 23 December 2026 (AEDT, UTC+11)  
**Product:** Cruxbeam — Crosshair Highlighter for Google Sheets™ (`v0.1.0`)  
**Target Platforms:** Chrome Web Store (Manifest V3) & Microsoft Edge Add-ons (Manifest V3), portable to Firefox AMO

---

## 1. Imported Pre-Code Trademark & Name Clearance
- Imported `docs/memory/name-and-trademark-clearance-2026-12-23.pdf` covering IP Australia (Nice Class 9 & Class 42), ASIC/ABN, WIPO, USPTO, EUIPO, patent prior-art freedom-to-operate (`CPC G06F 3/0481`, `G06F 40/188`), and global store screening.
- Ran live pre-build trademark delta check (23 Dec 2026): zero exact matches for `Cruxbeam`; logged phonetic nuance regarding `Crossbeam` (B2B SaaS partner platform) for final pre-filing verification.

## 2. `/grill-me` Architectural & Product Decisions Locked
- **Architecture:** Manifest V3 Browser Extension (DOM/Canvas overlay on `https://docs.google.com/spreadsheets/*`) — zero spreadsheet mutation, zero OAuth, zero backend, zero PII.
- **Brand Name:** `Cruxbeam` (`Cruxbeam — Crosshair Highlighter for Google Sheets™` with non-affiliation disclaimer).
- **Crosshair Geometry:** Full `+` crosshair (4 disjoint strips framing the active cell or multi-cell selection so the active cell remains 100% unobstructed).
- **Distribution:** Free & open-source (Chrome Web Store + Microsoft Edge Add-ons; Private GitHub Enterprise under `crispvane-labs`, public documentation/privacy pages hosted exclusively on `https://crispvanelabs.com`).

## 3. Feature-by-Feature Build & Verification (One Feature at a Time)
1. **Feature 1 (`v0.1.0-feature-1`):** Zero-PII scaffolding, neutral local Git (`Cruxbeam Contributors`), MV3 `manifest.json` (`permissions: ["storage"]`, `host_permissions: ["https://docs.google.com/spreadsheets/*"]`), `src/shared/storage.js`, `src/background.js`, fresh 24-bit zero-EXIF PNG icons (`16`/`48`/`128`), `scripts/build_store_zip.py`, CycloneDX `sbom.cdx.json`, governance docs, staged `crispvanelabs.com` page drafts (`docs/site/`), and `node --test` harness. Verified pass.
2. **Feature 2 (`v0.1.0-feature-2`):** Core Google Sheets `+` crosshair overlay engine (`geometry.js`, `overlay.js`, `observer.js`, `index.js`) in default System Light Blue (`rgba(26, 115, 232, 0.16)`) preserving cell text colors, supporting single-cell, multi-cell, and 4-edge `.active-cell-border` DOM elements. Verified pass.
3. **Feature 3 (`v0.1.0-feature-3`):** High-contrast styling engine (`theme.js`) and live storage sync. Verified pass.
4. **Feature 4 (`v0.1.0-feature-4`):** Full monochrome WCAG 2.2 AA popup UI with alphabetized `Help` & `Settings` header, Boolean `Search Help` (`AND`, `OR`, `NOT`, `"exact phrase"`, `-exclude`), 6 alphabetized inline Help topics, `Reset to Defaults`, and `✓ ` active button prefixes. Verified pass.
5. **Feature 5 (`v0.1.0-feature-5` / `v0.1.0-prototype`):** Edge-case hardening for Google Sheets Frozen Rows & Columns (multi-canvas viewport union), `visualViewport` zoom/scroll, automatic suppression when modal dialogs are open, clean `pagehide` teardown, and `docs/v0.1-user-guide-and-checklist.md`. Verified pass.

## 4. Live Visual Testing Bugfixes & UI Refinements (`v0.1.1-ui-fix`)
1. **Hidden-Text Bug Fix:** Replaced isolated `mix-blend-mode` + opaque `#ffffff` strip (which hid Google Sheets canvas text inside the `#cruxbeam-overlay-root` stacking context) with `background-color: transparent` + `backdrop-filter` (`invert(1) contrast(1.15)` for Black Highlight / White Text on light sheets; transparent contrast + `#000000` border on light sheets / `invert(1)` on dark sheets for White Highlight / Black Text).
2. **Decoupled Settings Theme:** `Switch Light/Dark modes` (`Auto mode`, `Light mode`, `Dark mode`) now applies strictly to the Cruxbeam settings/popup window and never alters the Google Sheets crosshair.
3. **Highlight Style Buttons:** Removed `High-Contrast Monochrome` and replaced with three identical full-width rounded buttons: `System Light Blue` (default), `Black Highlight / White Text`, and `White Highlight / Black Text`.
4. **Selected Button Inversion:**
   - Light Mode: unselected = black bg / white text; selected = white bg / black text / black `✓ ` tick / black outline.
   - Dark Mode: unselected = white bg / black text; selected = black bg / white text / white `✓ ` tick / white outline.

## 5. Phase 3 — 4-Way Cross-AI Adversarial Triage & Vanilla Rebuild (`v0.2.0`)
- Synthesized verified fixes from independent source-only audits by **Claude Code**, **Grok Build**, and **GitHub Copilot**:
  - **Overlay & Contrast:** Preserved faint grey text contrast in `White Highlight / Black Text` (`brightness(0.9167) contrast(1.2)`); clipped active-cell selection to its containing pane so cells scrolled beneath frozen rows never highlight frozen bands; resolved sibling-canvas frozen-pane viewports with header exclusion; prevented collaborator/Ctrl-click ranges from hijacking the local `+` crosshair; removed `.autofill-cover` fallback; observed full `document` to catch external dialogs & grid rebuilds; fixed dark-chrome-around-white-sheet detection; added bfcache `pageshow` restore, invalidated-context teardown, and CSS delimiter sanitization.
  - **MV3 Security & Storage:** Restricted `chrome.runtime.onMessage` to trusted Cruxbeam extension pages (`chrome-extension://<id>/`), serialized concurrent `chrome.storage.local` writes, preserved existing preferences when partial updates contain invalid fields, restored `OFF` badge on browser startup, and hardened `scripts/build_store_zip.py` (deterministic ZIP timestamps + blocking `.env`/`.pem`/`.map`/symlinks/broken manifests/PNG metadata/PII).
  - **Popup & WCAG 2.2 AA:** Full-width stacked mode buttons matching Highlight Style buttons, roving tabindex + Arrow/Home/End tablist keyboard navigation, Help detail focus restoration, live search-result announcements, case-insensitive Boolean operators (`and`/`or`/`not`) + parentheses + half-typed phrases, and `chrome.runtime.lastError` + live storage sync.
  - **Documentation:** Updated `README.md`, `docs/site/*`, `docs/v0.1-user-guide-and-checklist.md`, and `sbom.cdx.json` to `v0.2.0`.

## 6. Verification Baseline (`v0.2.0`)
- Automated unit tests (`node --test tests/unit/*.test.mjs`): `69 / 69` passed.
- Strict zero-PII audit (`audit_project.py --strict`): `0 error(s), 0 warning(s)` across `github`, `cws`, and `edge`.

## 7. Round 2 — 4-Way Cross-AI Adversarial Audit & Vanilla Rebuild (`v0.2.2`, 23 December 2026)
- Cross-referenced independent return audits from **Claude Code**, **GitHub Copilot**, and **Grok Build** against `v0.2.1` (zero Critical/High runtime vulnerabilities confirmed across all three auditors).
- Merged all verified fixes into `v0.2.2`:
  - **Overlay & Contrast:** Prevented scrolled-off active cells from letting another range hijack the crosshair (`src/content/observer.js`), added `role="alertdialog"` modal suppression (`src/content/observer.js`), and upgraded dark-sheet `White Highlight / Black Text` filter to `invert(1) brightness(0.76) contrast(2.95)` (`src/content/theme.js`) so readable grey text preserves WCAG AA contrast.
  - **Popup & Service Worker:** Applied `Auto` appearance before first storage read to eliminate dark-OS startup flash, added subscribe-first + monotonic `settingsVersion` guard and error-clearing on save success (`src/popup/popup.js`), and isolated toolbar badge errors from settings save replies (`src/background.js`).
  - **Manifest, CSP & Packager:** Tightened `content_security_policy.extension_pages` to `default-src 'self'; script-src 'self'; style-src 'self'; object-src 'self'`, enforced exact least-privilege manifest shape + key allow-lists, added HTML parser & JS/CSS safety checks + reference checks + stale ZIP removal + PNG CRC32 validation (`scripts/build_store_zip.py`).
  - **Docs & Tests:** Clarified local geometry/style reads vs zero cell-value extraction in `PRIVACY.md` and `docs/site/privacy.md`, fixed `Alt+Shift+C` support wording and `README.md`, replaced timing-sensitive 5 ms test waits with deterministic event-loop turns, and expanded automated tests to 93+ passing checks.
