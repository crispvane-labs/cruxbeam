((root) => {
  "use strict";

  const VIEWPORT_SELECTORS = [
    "#waffle-grid-container .grid-scrollable-wrapper",
    ".grid-scrollable-wrapper",
    "#waffle-grid-container .grid-container",
    ".grid-container",
    "#waffle-grid-container"
  ];

  // Ordered from multi-cell selection box down to single active cell border edges
  const SELECTION_SELECTOR_GROUPS = [
    ".selection-border",
    ".active-cell-border",
    ".autofill-cover",
    "[class*='active-cell-border']"
  ];

  // Google Sheets modal dialogs where the crosshair should stay hidden
  const MODAL_SELECTORS = [
    ".modal-dialog:not([aria-hidden='true'])",
    ".docs-dialog:not([aria-hidden='true'])",
    "[role='dialog']:not([aria-hidden='true'])"
  ];

  function isElementVisible(el) {
    if (!el || !el.isConnected) {
      return false;
    }
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 || rect.height > 0;
  }

  function hasBlockingModalOpen() {
    for (const selector of MODAL_SELECTORS) {
      const nodes = document.querySelectorAll(selector);
      for (const node of nodes) {
        if (!isElementVisible(node)) {
          continue;
        }
        const rect = node.getBoundingClientRect();
        // Ignore tiny ARIA tooltips/popovers; hide only for substantive modal dialogs
        if (rect.width >= 200 && rect.height >= 120) {
          return true;
        }
      }
    }
    return false;
  }

  function findGridViewportRect(resolveGridViewportFromCandidates) {
    for (const selector of VIEWPORT_SELECTORS) {
      const el = document.querySelector(selector);
      if (!el) {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width <= 50 || rect.height <= 50) {
        continue;
      }
      const containerRect = {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height
      };

      // Union all visible grid canvases (supports Frozen Rows & Frozen Columns)
      const canvases = el.querySelectorAll("canvas");
      const canvasRects = [];
      for (const canvas of canvases) {
        if (!isElementVisible(canvas)) {
          continue;
        }
        const cr = canvas.getBoundingClientRect();
        canvasRects.push({
          left: cr.left,
          top: cr.top,
          right: cr.right,
          bottom: cr.bottom,
          width: cr.width,
          height: cr.height
        });
      }

      return resolveGridViewportFromCandidates(containerRect, canvasRects);
    }
    return null;
  }

  function findSelectionRect(mergeSelectionRects) {
    for (const selector of SELECTION_SELECTOR_GROUPS) {
      const nodes = document.querySelectorAll(selector);
      if (!nodes || nodes.length === 0) {
        continue;
      }
      const rects = [];
      for (const node of nodes) {
        if (!isElementVisible(node)) {
          continue;
        }
        const rect = node.getBoundingClientRect();
        rects.push({
          left: rect.left,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height
        });
      }
      const merged = mergeSelectionRects(rects);
      if (merged && merged.width >= 4 && merged.height >= 4) {
        return merged;
      }
    }
    return null;
  }

  class SheetsObserver {
    constructor({ overlay, geometry }) {
      this.overlay = overlay;
      this.geometry = geometry;
      this.running = false;
      this.rafId = null;
      this.mutationObserver = null;
      this.resizeObserver = null;
      this.scheduleUpdate = this.scheduleUpdate.bind(this);
    }

    start() {
      if (this.running) {
        this.scheduleUpdate();
        return;
      }
      this.running = true;

      const target = document.getElementById("waffle-grid-container") || document.body || document.documentElement;
      if (target) {
        this.mutationObserver = new MutationObserver(this.scheduleUpdate);
        this.mutationObserver.observe(target, {
          attributes: true,
          attributeFilter: ["style", "class", "aria-hidden"],
          childList: true,
          subtree: true
        });

        if (typeof ResizeObserver === "function") {
          this.resizeObserver = new ResizeObserver(this.scheduleUpdate);
          this.resizeObserver.observe(target);
        }
      }

      window.addEventListener("resize", this.scheduleUpdate, { passive: true });
      window.addEventListener("scroll", this.scheduleUpdate, { capture: true, passive: true });
      document.addEventListener("click", this.scheduleUpdate, { capture: true, passive: true });
      document.addEventListener("mouseup", this.scheduleUpdate, { capture: true, passive: true });
      document.addEventListener("keyup", this.scheduleUpdate, { capture: true, passive: true });
      document.addEventListener("keydown", this.scheduleUpdate, { capture: true, passive: true });

      if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", this.scheduleUpdate, { passive: true });
        window.visualViewport.addEventListener("scroll", this.scheduleUpdate, { passive: true });
      }

      this.scheduleUpdate();
    }

    stop() {
      this.running = false;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.mutationObserver) {
        this.mutationObserver.disconnect();
        this.mutationObserver = null;
      }
      if (this.resizeObserver) {
        this.resizeObserver.disconnect();
        this.resizeObserver = null;
      }

      window.removeEventListener("resize", this.scheduleUpdate);
      window.removeEventListener("scroll", this.scheduleUpdate, { capture: true });
      document.removeEventListener("click", this.scheduleUpdate, { capture: true });
      document.removeEventListener("mouseup", this.scheduleUpdate, { capture: true });
      document.removeEventListener("keyup", this.scheduleUpdate, { capture: true });
      document.removeEventListener("keydown", this.scheduleUpdate, { capture: true });

      if (window.visualViewport) {
        window.visualViewport.removeEventListener("resize", this.scheduleUpdate);
        window.visualViewport.removeEventListener("scroll", this.scheduleUpdate);
      }

      this.overlay.hide();
    }

    scheduleUpdate() {
      if (!this.running || this.rafId !== null) {
        return;
      }
      this.rafId = requestAnimationFrame(() => {
        this.rafId = null;
        this.updateNow();
      });
    }

    updateNow() {
      if (!this.running) {
        return;
      }
      if (hasBlockingModalOpen()) {
        this.overlay.hide();
        return;
      }
      const viewportRect = findGridViewportRect(this.geometry.resolveGridViewportFromCandidates);
      const selectionRect = findSelectionRect(this.geometry.mergeSelectionRects);
      const computed = this.geometry.computeCrosshairStrips(viewportRect, selectionRect);
      if (computed.visible && computed.strips) {
        this.overlay.render(computed.strips);
      } else {
        this.overlay.hide();
      }
    }
  }

  root.__CRUXBEAM__ = root.__CRUXBEAM__ || {};
  root.__CRUXBEAM__.SheetsObserver = SheetsObserver;
})(globalThis);
