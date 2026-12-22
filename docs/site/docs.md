---
title: "Cruxbeam — Documentation & Usage Guide"
target_url: "https://crispvanelabs.com/cruxbeam/docs"
status: "staged-draft"
updated_date: "2026-12-23"
---

# Cruxbeam Documentation

**Target Public URL (Staged):** `https://crispvanelabs.com/cruxbeam/docs`

## Overview
Cruxbeam — Crosshair Highlighter for Google Sheets™ draws a fast, non-destructive `+` crosshair across the active row and column whenever you click or navigate to a cell in Google Sheets™. Because Cruxbeam uses a visual browser overlay rather than editing spreadsheet cells, your formatting, formulas, version history, and collaborators' views remain completely untouched.

## Highlight Modes
- **System Light Blue (Default):** Soft light-blue row and column bands that keep your existing cell text color unchanged.
- **High-Contrast Monochrome:**
  - **Light Mode:** Black background with white text along the highlighted row and column.
  - **Dark Mode:** White background with black text along the highlighted row and column.
  - **Auto Mode:** Automatically follows your operating system's Light/Dark appearance.
  - *Visual note:* High-Contrast Monochrome uses real-time visual contrast compositing over the Google Sheets™ canvas without modifying spreadsheet data; cells with pre-existing custom background colors will invert visually while the crosshair passes over them.

## Keyboard Shortcut
- Toggle crosshair on or off: `Alt+Shift+H` (customizable in your browser's extension keyboard shortcuts page).

## Privacy & Permissions
- `storage`: Saves your local display preferences on your device.
- `https://docs.google.com/spreadsheets/*`: Allows Cruxbeam to draw the crosshair overlay exclusively on Google Sheets™ tabs.
- Full Privacy Policy: `https://crispvanelabs.com/cruxbeam/privacy`.
