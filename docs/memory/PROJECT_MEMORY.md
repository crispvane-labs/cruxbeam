# Project Memory: Cruxbeam — Crosshair Highlighter for Google Sheets™

**Imported Source PDF:** `docs/memory/name-and-trademark-clearance-2026-12-23.pdf`  
**Clearance & Plan Baseline Date:** 23 December 2026 (AEDT, UTC+11)  
**Locked Project Slug:** `cruxbeam`  
**Locked Store Listing Title:** `Cruxbeam — Crosshair Highlighter for Google Sheets™`

---

> **Superseded in part (23 December 2026):** the `High-Contrast Monochrome` option and its link to Light/Dark/Auto mode were replaced by `Black Highlight / White Text` and `White Highlight / Black Text`. Light/Dark/Auto now affects the settings window only, and rendering uses `backdrop-filter`, not `mix-blend-mode`. See `docs/CONVERSATION_HISTORY.md` section 4. The text below is kept as a historical record.

## 1. Locked `/grill-me` Decisions (23 December 2026)

| Decision | Locked Selection | Summary |
| :--- | :--- | :--- |
| **A. Delivery Architecture** | **Browser Extension (Manifest V3 DOM/Canvas Overlay)** | Non-destructive visual overlay on `https://docs.google.com/spreadsheets/*` for Chrome Web Store & Microsoft Edge Add-ons (portable to Firefox AMO). Zero spreadsheet mutation, zero OAuth, zero backend, zero PII. |
| **B. Brand Name** | **Cruxbeam** (`KRUKS-beem`) | Coined compound (`crux` + `beam`), 8 chars, cleared across IP Australia (Nice Class 9 & 42), ASIC/ABN, WIPO, USPTO, EUIPO, all major stores, and GitHub. |
| **C. Theme & Crosshair Geometry** | **Full `+` Crosshair (Active Cell Unobstructed) + Light/Dark/Auto Monochrome Mode** | Default: system light blue highlight preserving cell text color. Settings option: High-Contrast Monochrome (Light Mode = black bg `#000000` + white text `#FFFFFF`; Dark Mode = white bg `#FFFFFF` + black text `#000000`) plus `Auto mode` following OS appearance. Active cell stays unobstructed while reading/editing. |
| **D. Distribution & GitHub Model** | **Free & Open-Source (CWS + Edge Add-ons)** | Zero accounts, zero ads, zero payments. Private GitHub Enterprise repo under `crispvane-labs` during Phase 2–4 (push only when explicitly prompted + Touch ID), with optional Phase 5 Public flip + `TRADEMARK_NOTICE.md`. |

---

## 2. Legal, Trademark, Copyright & Patent Clearance Summary (Imported from PDF)

- **Trademarks (AU & Global):** Screened against IP Australia (ATMS / TM Checker under *Trade Marks Act 1995 (Cth)* s 41 & s 44 in Nice Class 9 & Class 42), ASIC/ABN, WIPO Global Brand Database, USPTO, and EUIPO. Zero exact or phonetic conflicts found (`Crux Beam`, `Croxbeam`, `Cruxbeem`). Run a final live IP Australia TM Checker / ATMS & WIPO lookup immediately before filing or publishing.
- **Copyright:** Original coined name; all source code and UI assets authored fresh.
- **Patents / Freedom to Operate:** Active row-and-column ("crosshair") highlighting in spreadsheets is 20+ years of public-domain prior art (`CPC G06F 3/0481`, `G06F 40/188`). Low FTO risk using standard browser DOM/Canvas overlays.
- **Google Branding Compliance:** Never place `Google` or `Google Sheets` inside the primary brand name; use `Cruxbeam — Crosshair Highlighter for Google Sheets™` with a standard non-affiliation disclaimer.
- **Eliminated Candidates (Do Not Reuse):** `Biaxel`, `Axiloom`, `Fretlume`, `Gratilume`, `Rowlume`, `Retiglow`, `Orthalume`, `Plumbtint` (and unchosen finalists `Trellray`, `Lattilume`).

### Live Pre-Build Trademark Delta Check (23 December 2026)
- **Exact Match Check (`Cruxbeam`):** Zero exact matches found across public web, Chrome Web Store, IP Australia public index summaries, and WIPO references. (Unrelated sci-fi tabletop RPG term `"Crux Beam Gun"` in Warhammer 40k rulebooks poses no software/Class 9/42 conflict.)
- **Phonetic / Adjacent Software Nuance Noted:**
  - `Crossbeam` (Crossbeam, Inc.) is an established B2B SaaS partner-ecosystem platform with a Chrome extension (`Crossbeam Copilot for Chrome`) in Class 9/42. While `Cruxbeam` (`KRUKS-beem`, spreadsheet visual crosshair) is distinct in prefix (`Crux` vs. `Cross`) and product domain, run a final live IP Australia TM Checker / ATMS phonetic check (Class 9 & Class 42) and WIPO Global Brand Database lookup immediately before filing a trademark or publishing to stores.
  - `Cruxbee` is an unrelated restaurant POS/billing SaaS (different vertical and suffix `-bee` vs. `-beam`).

---

## 3. Governance & Engineering Invariants

- **Workflow Baseline:** 6-Phase / 18-Step Omni-Platform Lifecycle Blueprint.
- **Public Documentation, Privacy Policy & Support Hosting:** Exclusively on `https://crispvanelabs.com` (`https://crispvanelabs.com/cruxbeam/privacy`, `https://crispvanelabs.com/cruxbeam/support`, `https://crispvanelabs.com/cruxbeam/docs`).
- **Zero-PII Dual-Target Split:** 100% zero-PII Git tree (`Cruxbeam Contributors <contributors@users.noreply.github.com>`); store-required publisher contact injected only into untracked `dist/` release ZIPs.
- **Build Discipline:** Strictly one feature at a time with automated unit/UI tests, numbered manual verification checklist, and clean local Git checkpoint after user confirmation.
