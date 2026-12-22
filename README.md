# Cruxbeam — Crosshair Highlighter for Google Sheets™

**Cruxbeam** is a lightweight, zero-PII, Manifest V3 browser extension for Chrome and Microsoft Edge that highlights the active row and column in Google Sheets™ in a fast, non-destructive `+` crosshair formation.

## Key Capabilities
- **Non-Destructive Visual Overlay:** Never modifies your spreadsheet's actual cell formatting, formulas, version history, or collaborators' screens.
- **Default System Light Blue:** Soft light-blue row and column highlight that preserves existing cell text color.
- **High-Contrast Monochrome Mode:** Switchable in Settings to black background with white text in Light Mode and white background with black text in Dark Mode, plus `Auto mode` following your OS appearance.
- **Least-Privilege & Zero-PII:** Uses only `storage` and `https://docs.google.com/spreadsheets/*` host permissions; zero telemetry, zero remote scripts, zero accounts.

## Local Development & Automated Tests

```bash
node --test tests/unit/*.test.mjs
python3 scripts/build_store_zip.py --target cws
```

## Public Documentation & Policies
- Privacy Policy (staged target): `https://crispvanelabs.com/cruxbeam/privacy`
- Support (staged target): `https://crispvanelabs.com/cruxbeam/support`
- Documentation (staged target): `https://crispvanelabs.com/cruxbeam/docs`

## Trademark & Non-Affiliation
Cruxbeam is an independent project and is not affiliated with, sponsored by, or endorsed by Google LLC or Alphabet Inc. Google Sheets™ is a trademark of Google LLC. See [TRADEMARK_NOTICE.md](TRADEMARK_NOTICE.md) and [LICENSE](LICENSE).
