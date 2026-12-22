((root) => {
  "use strict";

  const HOST_ID = "cruxbeam-overlay-root";
  const STRIP_NAMES = ["top", "bottom", "left", "right"];

  const DEFAULT_VISUAL_STYLE = {
    highlightStyle: "light-blue",
    effectiveTheme: "light",
    backgroundColor: "rgba(26, 115, 232, 0.16)",
    mixBlendMode: "normal",
    boxShadow: "none"
  };

  class CrosshairOverlay {
    constructor() {
      this.host = null;
      this.shadow = null;
      this.styleEl = null;
      this.strips = {};
      this.visible = false;
      this.visualStyle = { ...DEFAULT_VISUAL_STYLE };
    }

    buildCss(visualStyle) {
      return `
        .cb-strip {
          position: fixed;
          pointer-events: none;
          display: none;
          background-color: ${visualStyle.backgroundColor};
          mix-blend-mode: ${visualStyle.mixBlendMode};
          box-shadow: ${visualStyle.boxShadow};
          will-change: transform, width, height;
        }
      `;
    }

    mount() {
      if (this.host && this.host.isConnected) {
        return;
      }

      const existing = document.getElementById(HOST_ID);
      if (existing) {
        existing.remove();
      }

      const host = document.createElement("div");
      host.id = HOST_ID;
      host.setAttribute("aria-hidden", "true");
      host.style.position = "fixed";
      host.style.inset = "0";
      host.style.pointerEvents = "none";
      host.style.zIndex = "40";
      host.style.overflow = "hidden";
      // Note: Do NOT set isolation: isolate on host so mix-blend-mode blends with the Google Sheets canvas beneath.

      const shadow = host.attachShadow({ mode: "closed" });

      const style = document.createElement("style");
      style.textContent = this.buildCss(this.visualStyle);
      shadow.appendChild(style);

      const strips = {};
      for (const name of STRIP_NAMES) {
        const el = document.createElement("div");
        el.className = "cb-strip";
        el.dataset.arm = name;
        shadow.appendChild(el);
        strips[name] = el;
      }

      (document.body || document.documentElement).appendChild(host);
      this.host = host;
      this.shadow = shadow;
      this.styleEl = style;
      this.strips = strips;
    }

    setVisualStyle(nextStyle) {
      if (!nextStyle || typeof nextStyle !== "object") {
        return;
      }
      this.visualStyle = { ...DEFAULT_VISUAL_STYLE, ...nextStyle };
      if (this.styleEl) {
        this.styleEl.textContent = this.buildCss(this.visualStyle);
      }
      if (this.host) {
        this.host.dataset.style = this.visualStyle.highlightStyle;
        this.host.dataset.theme = this.visualStyle.effectiveTheme;
      }
    }

    render(stripsGeometry) {
      if (!stripsGeometry) {
        this.hide();
        return;
      }

      this.mount();

      for (const name of STRIP_NAMES) {
        const el = this.strips[name];
        const rect = stripsGeometry[name];
        if (!el || !rect || rect.width <= 0 || rect.height <= 0) {
          if (el) {
            el.style.display = "none";
          }
          continue;
        }
        el.style.display = "block";
        el.style.left = `${rect.left}px`;
        el.style.top = `${rect.top}px`;
        el.style.width = `${rect.width}px`;
        el.style.height = `${rect.height}px`;
      }
      this.visible = true;
    }

    hide() {
      if (!this.visible) {
        return;
      }
      for (const name of STRIP_NAMES) {
        const el = this.strips[name];
        if (el) {
          el.style.display = "none";
        }
      }
      this.visible = false;
    }

    destroy() {
      this.hide();
      if (this.host && this.host.isConnected) {
        this.host.remove();
      }
      this.host = null;
      this.shadow = null;
      this.styleEl = null;
      this.strips = {};
    }
  }

  root.__CRUXBEAM__ = root.__CRUXBEAM__ || {};
  root.__CRUXBEAM__.CrosshairOverlay = CrosshairOverlay;
})(globalThis);
