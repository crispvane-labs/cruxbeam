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

  function isOpaqueColor(cssColor) {
    if (typeof cssColor !== "string" || !/^rgba?\(/i.test(cssColor)) {
      return false;
    }
    const alpha = cssColor.match(/^rgba\([^)]*,\s*([0-9.]+)\s*\)$/i);
    return !alpha || Number.parseFloat(alpha[1]) >= 0.5;
  }

  function isInvertingFilter(filter) {
    const match = typeof filter === "string" ? filter.match(/invert\(\s*([0-9.]+)(%?)\s*\)/i) : null;
    return Boolean(match) && Number.parseFloat(match[1]) / (match[2] ? 100 : 1) > 0.5;
  }

  /**
   * Decides whether the sheet canvas is displayed dark. `layers` lists computed styles from
   * the grid canvas outwards to <html>. The first opaque background is the sheet surface;
   * anything behind it (such as dark page chrome) is irrelevant. Each inverting filter flips it.
   * @param {Array<{backgroundColor?: string, filter?: string}>} layers
   */
  function isCanvasDisplayedDark(layers) {
    const list = Array.isArray(layers) ? layers : [];
    const surface = list.find((layer) => isOpaqueColor(layer?.backgroundColor));
    const inversions = list.filter((layer) => isInvertingFilter(layer?.filter)).length;
    const baseDark = surface ? isRgbColorDark(surface.backgroundColor) : false;
    return inversions % 2 === 1 ? !baseDark : baseDark;
  }

  /**
   * Resolves concrete CSS overlay styles for the 4 crosshair strips on Google Sheets.
   * Note: Settings window Light/Dark/Auto mode is intentionally decoupled and never alters
   * the spreadsheet crosshair highlight.
   * Uses `backdrop-filter` with transparent backgrounds (never opaque fills or isolated
   * `mix-blend-mode`) so the canvas text underneath is never painted over. Filters are chosen
   * so they do not wash out faint text: on a white sheet, white maps to exactly white (never
   * past it), because clipping above white is what makes light-grey text disappear.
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
        // Light Google Sheet canvas (white bg + black text) -> invert(1) produces pure black bg + pure white text.
        // No extra contrast(): it would clip light-grey text into the black background.
        return {
          highlightStyle: "black-bg-white-text",
          backgroundColor: "transparent",
          backdropFilter: "invert(1)",
          boxShadow: "none"
        };
      }
      // Dark sheet canvas -> keep dark bg + crisp white text with subtle white frame
      return {
        highlightStyle: "black-bg-white-text",
        backgroundColor: "transparent",
        backdropFilter: "brightness(1.1) contrast(1.2)",
        boxShadow: "inset 0 0 0 1.5px #ffffff"
      };
    }

    // highlightStyle === "white-bg-black-text"
    if (isCanvasDark) {
      // Dark sheet canvas (dark bg + white text) -> inverted to a near-white bg + black text.
      // invert() alone brings mid-grey text closer to the surface, so the later steps darken
      // text while keeping dark-theme greys (#202124) at 95% white or brighter.
      return {
        highlightStyle: "white-bg-black-text",
        backgroundColor: "transparent",
        backdropFilter: "invert(1) brightness(0.76) contrast(2.95)",
        boxShadow: "none"
      };
    }

    // Light sheet canvas -> keep pure white bg + crisp black text cleanly framed in black (zero hidden text)
    return {
      highlightStyle: "white-bg-black-text",
      backgroundColor: "transparent",
      // 0.9167 * 1.2 - 0.1 = 1.0: white stays white and everything else only gets darker
      backdropFilter: "brightness(0.9167) contrast(1.2)",
      boxShadow: "inset 0 0 0 1.5px #000000"
    };
  }

  root.__CRUXBEAM__ = root.__CRUXBEAM__ || {};
  root.__CRUXBEAM__.theme = {
    isRgbColorDark,
    isCanvasDisplayedDark,
    resolveOverlayVisualStyle
  };
})(globalThis);
