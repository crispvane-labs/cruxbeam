# Phase 1 Implementation Plan: Cruxbeam — Crosshair Highlighter for Google Sheets™

**Baseline Date:** 23 December 2026 (AEDT, UTC+11)  
**Target Platforms:** Chrome Web Store (Manifest V3) & Microsoft Edge Add-ons (Manifest V3), structured for Firefox AMO portability  
**Architecture:** Zero-PII, Local-First, Non-Destructive Browser Extension (DOM/Canvas Overlay)  
**Public Documentation & Privacy Policy Domain:** `https://crispvanelabs.com` *(staged target URLs — must be verified live HTTP 200 before store submission)*

---

> **Superseded in part (23 December 2026):** the `High-Contrast Monochrome` option and its link to Light/Dark/Auto mode were replaced by `Black Highlight / White Text` and `White Highlight / Black Text`. Light/Dark/Auto now affects the settings window only, and rendering uses `backdrop-filter`, not `mix-blend-mode`. The shortcut is now `Alt+Shift+C`, `host_permissions` was removed because `content_scripts.matches` already limits access, and CSP is `default-src 'self'; script-src 'self'; style-src 'self'; object-src 'self'`. See `docs/CONVERSATION_HISTORY.md`. The text below is kept as a historical record.

## 1. Product Scope & Locked Requirements

1. **Core Utility (Single Purpose):**
   - When the user clicks or navigates to any cell (or multi-cell selection) on `https://docs.google.com/spreadsheets/*`, Cruxbeam automatically renders a full **`+` crosshair** highlighting both the active **row** and **column** simultaneously.
   - **Active Cell Unobstructed:** Four disjoint overlay strips (`top`, `bottom`, `left`, `right`) frame the active cell's bounding box so the clicked cell remains crisp and unobstructed while reading, typing, or editing formulas.
2. **Highlight Modes & Appearance Settings:**
   - **Default Mode (`System Light Blue`):** Translucent system light blue highlight (`rgba(26, 115, 232, 0.16)`) that preserves the existing cell text color without mutating spreadsheet styles.
   - **High-Contrast Monochrome Mode (`Settings` option):**
     - **Light Mode:** Black background (`#000000`) with white text (`#FFFFFF`).
     - **Dark Mode:** White background (`#FFFFFF`) with black text (`#000000`).
   - **Appearance Selector (`Settings` → `Switch Light/Dark modes`):** Includes **`Auto mode`** (live OS `prefers-color-scheme`), **`Light mode`**, and **`Dark mode`**, persisted in `chrome.storage.local`.
3. **Quick Controls & Accessibility (WCAG 2.2 AA):**
   - Instant On/Off toggle in popup and keyboard shortcut (`Alt+Shift+H`).
   - Popup/Options UI follows strict monochrome high-contrast standards (`#FFFFFF` Light / `#000000` Dark backgrounds and pure monochrome text), four rounded corners on all buttons (Light Mode: black bg / white text; Dark Mode: white bg / black text), and dynamic **`✓ `** prefix on clicked/active/selected buttons.
   - Alphabetized top header (`Help`, `Settings`); `Help` menu includes `Search Help` fixed at top, followed alphabetically by `About`, `Features and Usage guide`, `Legal & Licenses`, `Privacy & Security`, `Report a Concern`, `Third Party Notices & Consent` (no `Insert Search Operator` or `Search Operator & Command Reference`; Help views open inline/scoped without spawning duplicate windows).
   - Minimum `24×24` CSS px interactive targets, full keyboard navigation, and ARIA labels.

---

## 2. Technical Architecture & Google Sheets Rendering Strategy

### A. Directory & Dual-Target Packaging Layout (100% Zero-PII in Git)

```text
cruxbeam/
├── manifest.json                 # MV3 manifest (no deprecated "author" key, description <= 132 chars)
├── src/
│   ├── background.js             # Ephemeral MV3 service worker (shortcut + badge sync via chrome.storage.local)
│   ├── content/
│   │   ├── index.js              # Entrypoint on docs.google.com/spreadsheets/*
│   │   ├── geometry.js           # Pure functions: viewport clipping, 4-strip crosshair math, multi-cell bounds
│   │   ├── observer.js           # MutationObserver + ResizeObserver + rAF throttled selection tracking
│   │   └── overlay.js            # Closed Shadow DOM renderer (#cruxbeam-overlay-root, pointer-events: none)
│   ├── popup/
│   │   ├── popup.html            # Alphabetized Help / Settings UI, WCAG 2.2 AA
│   │   ├── popup.css             # Pure monochrome Light/Dark/Auto + rounded buttons + active tick styling
│   │   └── popup.js              # State binding, ✓ active prefix manager, Help search & inline panels
│   └── shared/
│       └── storage.js            # Schema-validated chrome.storage.local defaults & message types
├── assets/
│   └── icons/                    # Freshly authored 16, 48, 128 PNGs (24-bit, zero EXIF/tEXt chunks)
├── tests/
│   ├── unit/                     # Node built-in test runner (node --test) for geometry, storage, UI state
│   └── fixtures/                 # Mock Google Sheets DOM geometry fixtures
├── scripts/
│   └── build_store_zip.py        # Dual-target packager -> untracked dist/ (strips metadata, injects store contact only if needed)
├── docs/
│   ├── PHASE1_PLAN.md
│   └── memory/
│       ├── PROJECT_MEMORY.md
│       └── name-and-trademark-clearance-2026-12-23.pdf
├── README.md
├── PRIVACY.md
├── SECURITY.md                   # EU CRA Art. 14 24h/72h vulnerability intake
├── TRADEMARK_NOTICE.md           # Reserves Cruxbeam name/icons outside OSS source license
├── THIRD_PARTY_NOTICES.md
├── LICENSE                       # MIT (source code only)
└── .gitignore                    # Blocks dist/, .env, *.zip, .DS_Store, node_modules/
```

### B. Google Sheets Canvas Overlay Mechanics (Candid Engineering Design)
- **Selection Detection:** Google Sheets renders cell contents onto `<canvas>`, while the active cell border (`.active-cell-border` / selection border elements) is rendered in the DOM above the grid canvas inside the scrollable grid viewport container (`.grid-container` / `#waffle-grid-container`).
- **4-Strip Non-Destructive Overlay:** Compute the intersection of the active selection bounding rect with the visible grid viewport rect (excluding column/row headers, formula bar, and scrollbars) to produce 4 strips: `left`, `right`, `top`, `bottom`. Render inside a **Shadow DOM** container with `pointer-events: none` and `z-index` layered above the grid canvas but below Sheets' floating menus/modals.
- **High-Contrast Monochrome Rendering (`Black bg / White text` in Light Mode; `White bg / Black text` in Dark Mode):**
  - Because Google Sheets paints cell text onto an opaque `<canvas>`, CSS cannot directly rewrite individual canvas font colors.
  - **Solution:** Use `mix-blend-mode: difference` with a solid `#FFFFFF` strip backdrop over the grid canvas in Light Mode (which mathematically inverts white cell background `#FFFFFF` → `#000000` black and black cell text `#000000` → `#FFFFFF` white at 60fps with zero canvas readback or spreadsheet mutation!). In Dark Mode (dark sheet background + light text), the same `#FFFFFF` `difference` blend inverts dark background → `#FFFFFF` white and light text → `#000000` black; if the user uses Google Sheets' default white canvas while in Dark Mode, we also provide a clean solid white/black contrast layer with explicit candid documentation in `Features and Usage guide`.
- **Least-Privilege Manifest V3:**
  - `permissions`: `["storage"]`
  - `host_permissions`: `["https://docs.google.com/spreadsheets/*"]`
  - `content_security_policy`: `{"extension_pages": "script-src 'self'; object-src 'self'"}`
  - Zero network requests, zero `eval`, zero remote code, zero `<all_urls>`.

---

## 3. Microsoft SDL Threat Model, Pros, Cons & Risks

| Threat / Risk | Severity | Concrete Mitigation |
| :--- | :--- | :--- |
| **Untrusted page script / DOM tampering on `docs.google.com`** | Medium | Content script runs in MV3 isolated world; overlay rendered inside a closed Shadow DOM; zero `innerHTML` with untrusted strings (strict `textContent` / DOM APIs only). |
| **Message-sender spoofing (`chrome.runtime.onMessage`)** | Medium | Validate `sender.id === chrome.runtime.id` and strict schema allow-listing on every message between popup, service worker, and content script. |
| **Google Sheets DOM class-name drift** | High | Isolate all DOM selector lookups in `src/content/observer.js` with ordered fallback selectors + safe fail-silent behavior (never throws or blocks Sheets input if selectors change). |
| **MV3 service worker ephemerality** | Medium | Zero in-memory state in `background.js`; read/write all settings strictly via `chrome.storage.local`. |
| **Blend-mode color inversion on pre-colored cells** | Low (UX) | Document transparently in `Features and Usage guide` that High-Contrast Monochrome uses visual contrast inversion without altering spreadsheet data; default System Light Blue preserves all custom cell colors untouched. |
| **Store rejection (Google branding / permissions)** | High | Primary title `Cruxbeam` with subtitle `Crosshair Highlighter for Google Sheets™`, explicit non-affiliation notice, single-purpose description (`<= 132` chars), and strictly scoped `docs.google.com/spreadsheets/*` host permission. |

---

## 4. Date-Stamped Compliance & Store Baseline (Verified 23 December 2026)

- **Chrome Web Store & Microsoft Edge Add-ons (MV3):**
  - Manifest V3 mandatory (Edge consumer MV2 retired Nov 2026); `.zip` `< 200 MB` total and `< 5 MB`/JS; comment-free root `manifest.json`; `description <= 132` chars; omit deprecated `"author"` key; 24-bit no-alpha PNG store screenshots (`1280×800`) with EXIF/PNG chunks stripped.
  - Single Purpose, Limited Use, prominent in-product disclosure, and live Privacy Policy + Support URLs hosted on `https://crispvanelabs.com/cruxbeam/privacy` and `https://crispvanelabs.com/cruxbeam/support`.
- **Australian & International Law:**
  - *Privacy Act 1988 (Cth)* (including APP 1.7–1.9 Automated Decision-Making transparency: explicitly state zero-PII local operation with zero ADM on personal data) & *Australian Consumer Law* (preserve non-excludable statutory guarantees).
  - EU DSA Trader/Non-Trader declaration (Free/OSS non-trader check), EU CRA Art. 14 (`SECURITY.md` + CycloneDX SBOM + 24h/72h hotfix readiness), EAA / WCAG 2.2 AA, GDPR/UK GDPR/CCPA (zero personal data collected or transmitted).
- **GitHub Enterprise & Zero-PII Policy:**
  - Neutral local Git identity (`Cruxbeam Contributors <contributors@users.noreply.github.com>`); push to Private GitHub Enterprise (`crispvane-labs`) **only when explicitly prompted + Touch ID**; untracked `dist/` builds for store uploads.

---

## 5. Feature-by-Feature Build Roadmap (`One Feature at a Time`)

Each feature below will be built, verified with automated unit/UI tests, and handed off with a **numbered manual verification checklist** and clean local Git checkpoint before starting the next feature:

1. **Feature 1 — Zero-PII Scaffolding, Local Git, Manifest V3 Skeleton & Test Harness:**
   - Initialize neutral-identity local Git, `.gitignore`, `manifest.json`, `src/shared/storage.js`, `assets/icons/`, `scripts/build_store_zip.py`, governance docs (`README.md`, `PRIVACY.md`, `SECURITY.md`, `TRADEMARK_NOTICE.md`, `LICENSE`), and `node --test` unit test runner.
2. **Feature 2 — Core Google Sheets `+` Crosshair Overlay Engine (Default System Light Blue):**
   - Implement `geometry.js`, `observer.js`, and `overlay.js` rendering the 4-strip unobstructed `+` crosshair in default system light blue (`rgba(26, 115, 232, 0.16)`) for single-cell and multi-cell selections, verified in a minimised local Chrome window on a live Google Sheet.
3. **Feature 3 — High-Contrast Monochrome Highlight Mode & `Auto mode` Appearance Engine:**
   - Implement the Light Mode (black bg / white text), Dark Mode (white bg / black text), and `Auto mode` (`prefers-color-scheme`) crosshair rendering modes and reactive storage sync across open Google Sheets tabs.
4. **Feature 4 — Monochrome Extension Popup UI (`Help` & `Settings`, `✓ ` Active Ticks, Keyboard Shortcut `Alt+Shift+H`):**
   - Build the WCAG 2.2 AA popup with alphabetized `Help` & `Settings` header, `Settings` → `Switch Light/Dark modes` (`Auto mode`, `Light mode`, `Dark mode`), highlight style switcher, `✓ ` active-button tick prefixes, pure monochrome rounded buttons, and `Help` panel (`Search Help` + alphabetized items).
5. **Feature 5 — Edge-Case Hardening (Frozen Panes, Zoom, Resize, Inline Editor) & `v0.1` User Guide:**
   - Harden viewport clipping against zoom/scroll/resize and frozen panes, suppress overlap over Sheets dialogs, and generate `v0.1` Prototype User Guide & Tester Checklist.
6. **Phases 3–5 — Adversarial Audit, SBOM, Private GitHub Backup & Store Release:**
   - Run `audit_project.py --strict`, prepare distinct source-only Cross-AI audit ZIPs & prompts (`Claude Code`, `Grok Build`, `GitHub Copilot`), triage diffs, generate CycloneDX SBOM + `v1.0` screenshot PDF, obtain Touch ID for Private GitHub Enterprise backup (`crispvane-labs`), verify live `crispvanelabs.com` pages, and submit to Chrome Web Store & Microsoft Edge Add-ons.
