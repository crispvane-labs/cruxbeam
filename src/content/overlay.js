((root) => {
  "use strict";

  const HOST_ID = "cruxbeam-overlay-root";
  const STRIP_NAMES = ["top", "bottom", "left", "right"];

  // Default system light blue highlight preserving existing cell text color
  const LIGHT_BLUE_BG = "rgba(26, 115, 232, 0.16)";

  class CrosshairOverlay {
    constructor() {
      this.host = null;
      this.shadow = null;
      this.strips = {};
      this.visible = false;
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

      const shadow = host.attachShadow({ mode: "closed" });

      const style = document.createElement("style");
      style.textContent = `
        .cb-strip {
          position: fixed;
          pointer-events: none;
          display: none;
          background-color: ${LIGHT_BLUE_BG};
          will-change: transform, width, height;
        }
      `;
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
      this.strips = strips;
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
      this.strips = {};
    }
  }

  root.__CRUXBEAM__ = root.__CRUXBEAM__ || {};
  root.__CRUXBEAM__.CrosshairOverlay = CrosshairOverlay;
})(globalThis);
