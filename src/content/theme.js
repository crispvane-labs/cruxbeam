((root) => {
  "use strict";

  const LIGHT_BLUE_BG = "rgba(26, 115, 232, 0.16)";
  const VALID_STYLES = ["light-blue", "black-bg-white-text", "white-bg-black-text"];

  /**
   * Determines whether a computed CSS rgb/rgba color is perceptually dark.
   * Defaults safely to false (light surface) on transparent or unparseable input.
   * @param {unknown} cssColor
   * @returns {boolean}
   */
  function isRgbColorDark(cssColor) {
    if (typeof cssColor !== "string") {
      return false;
    }
    const match = cssColor.match(
      /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([0-9.]+))?\s*\)$/i
    );
    if (!match) {
      return false;
    }
    const alpha = match[4] !== undefined ? Number.parseFloat(match[4]) : 1;
    if (!Number.isFinite(alpha) || alpha === 0) {
      return false;
    }
    const r = Math.min(255, Number.parseInt(match[1], 10));
    const g = Math.min(255, Number.parseInt(match[2], 10));
    const b = Math.min(255, Number.parseInt(match[3], 10));
    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return luminance < 0.45;
  }

  /**
   * Resolves concrete CSS overlay styles for the 4 crosshair strips on Google Sheets.
   * Note: Settings window Light/Dark/Auto mode is intentionally decoupled and never alters
   * the spreadsheet crosshair highlight.
   * Uses `backdrop-filter` with transparent backgrounds (never opaque fills or isolated
   * `mix-blend-mode`) so spreadsheet cell text is always 100% visible inside Shadow DOM.
   * @param {{ highlightStyle?: string, isCanvasDark?: boolean }} opts
   */
  function resolveOverlayVisualStyle(opts = {}) {
    const highlightStyle = VALID_STYLES.includes(opts.highlightStyle)
      ? opts.highlightStyle
      : "light-blue";
    const isCanvasDark = Boolean(opts.isCanvasDark);

    if (highlightStyle === "light-blue") {
      return {
        highlightStyle: "light-blue",
        backgroundColor: LIGHT_BLUE_BG,
        backdropFilter: "none",
        boxShadow: "none"
      };
    }

    if (highlightStyle === "black-bg-white-text") {
      if (!isCanvasDark) {
        // Light Google Sheet canvas (white bg + black text) -> invert(1) produces pure black bg + pure white text
        return {
          highlightStyle: "black-bg-white-text",
          backgroundColor: "transparent",
          backdropFilter: "invert(1) contrast(1.15)",
          boxShadow: "none"
        };
      }
      // Dark sheet canvas -> keep dark bg + crisp white text with subtle white frame
      return {
        highlightStyle: "black-bg-white-text",
        backgroundColor: "transparent",
        backdropFilter: "brightness(0.85) contrast(1.25)",
        boxShadow: "inset 0 0 0 1.5px #ffffff"
      };
    }

    // highlightStyle === "white-bg-black-text"
    if (isCanvasDark) {
      // Dark sheet canvas (dark bg + white text) -> invert(1) produces pure white bg + pure black text
      return {
        highlightStyle: "white-bg-black-text",
        backgroundColor: "transparent",
        backdropFilter: "invert(1) contrast(1.15)",
        boxShadow: "none"
      };
    }

    // Light sheet canvas -> keep pure white bg + crisp black text cleanly framed in black (zero hidden text)
    return {
      highlightStyle: "white-bg-black-text",
      backgroundColor: "transparent",
      backdropFilter: "brightness(1.06) contrast(1.2)",
      boxShadow: "inset 0 0 0 1.5px #000000"
    };
  }

  root.__CRUXBEAM__ = root.__CRUXBEAM__ || {};
  root.__CRUXBEAM__.theme = {
    isRgbColorDark,
    resolveOverlayVisualStyle
  };
})(globalThis);
