((root) => {
  "use strict";

  const LIGHT_BLUE_BG = "rgba(26, 115, 232, 0.16)";

  /**
   * Resolves effective theme ("light" | "dark") from user preference + OS dark flag.
   * @param {"auto"|"light"|"dark"} appearanceMode
   * @param {boolean} prefersDark
   * @returns {"light"|"dark"}
   */
  function resolveEffectiveTheme(appearanceMode, prefersDark) {
    if (appearanceMode === "dark") {
      return "dark";
    }
    if (appearanceMode === "light") {
      return "light";
    }
    return prefersDark ? "dark" : "light";
  }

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
   * Resolves concrete CSS overlay styles for the 4 crosshair strips.
   * - Default "light-blue": translucent system light blue, preserving text color.
   * - "monochrome":
   *   - Light Mode -> Black background (#000000) with White text (#FFFFFF).
   *   - Dark Mode  -> White background (#FFFFFF) with Black text (#000000).
   *   Handles both light-rendered and dark-rendered Google Sheets canvases.
   * @param {{ highlightStyle?: string, appearanceMode?: string, prefersDark?: boolean, isCanvasDark?: boolean }} opts
   */
  function resolveOverlayVisualStyle(opts = {}) {
    const highlightStyle = opts.highlightStyle === "monochrome" ? "monochrome" : "light-blue";
    const appearanceMode = ["auto", "light", "dark"].includes(opts.appearanceMode)
      ? opts.appearanceMode
      : "auto";
    const prefersDark = Boolean(opts.prefersDark);
    const isCanvasDark = Boolean(opts.isCanvasDark);
    const effectiveTheme = resolveEffectiveTheme(appearanceMode, prefersDark);

    if (highlightStyle === "light-blue") {
      return {
        highlightStyle: "light-blue",
        effectiveTheme,
        backgroundColor: LIGHT_BLUE_BG,
        mixBlendMode: "normal",
        boxShadow: "none"
      };
    }

    // High-Contrast Monochrome Mode
    if (effectiveTheme === "light") {
      // Target: Black background (#000000) with White text (#FFFFFF)
      if (!isCanvasDark) {
        // White canvas (#FFFFFF) + black text (#000000) inverted via difference -> black bg + white text
        return {
          highlightStyle: "monochrome",
          effectiveTheme: "light",
          backgroundColor: "#ffffff",
          mixBlendMode: "difference",
          boxShadow: "none"
        };
      }
      // Already dark canvas: preserve dark bg + crisp white text with subtle white frame
      return {
        highlightStyle: "monochrome",
        effectiveTheme: "light",
        backgroundColor: "#000000",
        mixBlendMode: "lighten",
        boxShadow: "inset 0 0 0 1px #ffffff"
      };
    }

    // effectiveTheme === "dark": Target: White background (#FFFFFF) with Black text (#000000)
    if (isCanvasDark) {
      // Dark canvas + light text inverted via difference -> white bg + black text
      return {
        highlightStyle: "monochrome",
        effectiveTheme: "dark",
        backgroundColor: "#ffffff",
        mixBlendMode: "difference",
        boxShadow: "none"
      };
    }

    // Light canvas while user selected Dark Mode monochrome: keep white bg + black text with crisp black border
    return {
      highlightStyle: "monochrome",
      effectiveTheme: "dark",
      backgroundColor: "#ffffff",
      mixBlendMode: "darken",
      boxShadow: "inset 0 0 0 1.5px #000000"
    };
  }

  root.__CRUXBEAM__ = root.__CRUXBEAM__ || {};
  root.__CRUXBEAM__.theme = {
    resolveEffectiveTheme,
    isRgbColorDark,
    resolveOverlayVisualStyle
  };
})(globalThis);
