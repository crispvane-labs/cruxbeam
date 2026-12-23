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

## 5. Verification Baseline
- Automated unit tests (`node --test tests/unit/*.test.mjs`): `22 / 22` passed.
- Strict zero-PII audit (`audit_project.py --strict`): `0 error(s), 0 warning(s)` across `github`, `cws`, `edge`, and `cross-ai-zip`.
