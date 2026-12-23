((root) => {
  "use strict";

  const VIEWPORT_SELECTORS = [
    "#waffle-grid-container .grid-scrollable-wrapper",
    ".grid-scrollable-wrapper",
    "#waffle-grid-container .grid-container",
    ".grid-container",
    "#waffle-grid-container"
  ];

  // `.autofill-cover` is deliberately absent: it is the small drag handle at the corner of
  // a selection, so using it as a fallback draws the crosshair around the wrong box.
  const SELECTION_SELECTOR = ".selection-border";
  const ACTIVE_CELL_SELECTORS = [".active-cell-border", "[class*='active-cell-border']"];

  // Google Sheets modal dialogs where the crosshair should stay hidden
  const MODAL_SELECTORS = [
    ".modal-dialog:not([aria-hidden='true'])",
    ".docs-dialog:not([aria-hidden='true'])",
    "[role='dialog']:not([aria-hidden='true'])",
    "[role='alertdialog']:not([aria-hidden='true'])"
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
    // Prefer a grid container that actually owns visible <canvas> tiles (handles live
    // Google Sheets where <canvas> is a sibling of .grid-scrollable-wrapper), falling
    // back to the first visible container when no canvas is mounted.
    let fallbackContainer = null;

    for (const selector of VIEWPORT_SELECTORS) {
      const el = Array.from(document.querySelectorAll(selector)).find((candidate) => {
        const r = candidate.getBoundingClientRect();
        return r.width > 50 && r.height > 50;
      });
      if (!el) {
        continue;
      }
      const rect = el.getBoundingClientRect();
      const containerRect = {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height
      };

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

      if (canvasRects.length > 0) {
        // Trim explicit row/column header strips if the container spans headers + grid
        let effectiveContainer = containerRect;
        const colHeader = el.querySelectorAll(".column-headers-background")[0];
        if (colHeader && isElementVisible(colHeader)) {
          const ch = colHeader.getBoundingClientRect();
          if (ch.bottom > effectiveContainer.top && ch.bottom < effectiveContainer.top + effectiveContainer.height) {
            const delta = ch.bottom - effectiveContainer.top;
            effectiveContainer = {
              ...effectiveContainer,
              top: ch.bottom,
              height: effectiveContainer.height - delta
            };
          }
        }
        const rowHeader = el.querySelectorAll(".row-headers-background")[0];
        if (rowHeader && isElementVisible(rowHeader)) {
          const rh = rowHeader.getBoundingClientRect();
          if (rh.right > effectiveContainer.left && rh.right < effectiveContainer.left + effectiveContainer.width) {
            const delta = rh.right - effectiveContainer.left;
            effectiveContainer = {
              ...effectiveContainer,
              left: rh.right,
              width: effectiveContainer.width - delta
            };
          }
        }
        return resolveGridViewportFromCandidates(effectiveContainer, canvasRects);
      }

      if (!fallbackContainer) {
        fallbackContainer = containerRect;
      }
    }

    return fallbackContainer ? resolveGridViewportFromCandidates(fallbackContainer, []) : null;
  }

  /**
   * Resolves the box an element is actually clipped to by its overflow ancestors
   * (each frozen/scrolling pane clips its own borders). Returns null when unclipped.
   */
  function findClipRect(el, intersectRects) {
    let clip = null;
    let skipStatic = window.getComputedStyle(el).position === "absolute";
    for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
      const style = window.getComputedStyle(node);
      // Absolutely positioned content is only clipped by its containing-block chain
      if (skipStatic && style.position === "static" && (style.transform || "none") === "none") {
        continue;
      }
      if (/(hidden|clip|auto|scroll)/.test(`${style.overflowX} ${style.overflowY}`)) {
        const r = node.getBoundingClientRect();
        const box = { left: r.left, top: r.top, width: r.width, height: r.height };
        clip = clip ? intersectRects(clip, box) || { left: 0, top: 0, width: 0, height: 0 } : box;
      }
      if (style.position === "fixed") {
        break;
      }
      skipStatic = style.position === "absolute";
    }
    return clip;
  }

  /**
   * Returns every separate range drawn for `selector`: its full box, the pane box that clips it
   * and the part that is visible (null when it is scrolled out of its pane).
   */
  function collectRanges(selector, geometry) {
    const byParent = new Map();
    for (const node of document.querySelectorAll(selector)) {
      if (!isElementVisible(node)) {
        continue;
      }
      const rect = node.getBoundingClientRect();
      const entry = byParent.get(node.parentElement) || { node, rects: [] };
      entry.rects.push({ left: rect.left, top: rect.top, width: rect.width, height: rect.height });
      byParent.set(node.parentElement, entry);
    }
    const ranges = [];
    for (const { node, rects } of byParent.values()) {
      const clip = findClipRect(node, geometry.intersectRects);
      for (const range of geometry.groupTouchingRects(rects)) {
        const visible = clip ? geometry.intersectRects(range, clip) : range;
        const isShown = visible && (visible.width > 0 || visible.height > 0);
        ranges.push({ full: range, clip, visible: isShown ? visible : null });
      }
    }
    return ranges;
  }

  function isSameBox(a, b) {
    return a === b || Boolean(a && b && ["left", "top", "width", "height"].every((key) => a[key] === b[key]));
  }

  function containsCenter(outer, inner) {
    const cx = inner.left + inner.width / 2;
    const cy = inner.top + inner.height / 2;
    return cx >= outer.left && cx <= outer.left + outer.width && cy >= outer.top && cy <= outer.top + outer.height;
  }

  function findSelectionRect(geometry) {
    const usable = (rect) => (rect && rect.width >= 4 && rect.height >= 4 ? rect : null);
    const visibleParts = (ranges) => ranges.map((range) => range.visible).filter(Boolean);

    let activeRanges = [];
    for (const selector of ACTIVE_CELL_SELECTORS) {
      activeRanges = collectRanges(selector, geometry).filter((range) => usable(range.full));
      if (activeRanges.length > 0) {
        break;
      }
    }
    const selections = collectRanges(SELECTION_SELECTOR, geometry);
    const active = usable(geometry.mergeSelectionRects(visibleParts(activeRanges)));
    if (active || activeRanges.length === 0) {
      return usable(geometry.pickActiveSelection(visibleParts(selections), active));
    }

    // The active cell is scrolled out of its pane. Only the range that holds it, in the same
    // pane, may keep the crosshair; any other range on screen is not the active one.
    const owner = selections.find((selection) =>
      activeRanges.some(
        (range) => isSameBox(range.clip, selection.clip) && containsCenter(selection.full, range.full)
      )
    );
    return usable(owner?.visible);
  }

  class SheetsObserver {
    /**
     * @param {{ overlay: object, geometry: object, beforeUpdate?: () => boolean }} deps
     *   `beforeUpdate` runs once per frame; returning false skips the update.
     */
    constructor({ overlay, geometry, beforeUpdate = () => true }) {
      this.overlay = overlay;
      this.geometry = geometry;
      this.beforeUpdate = beforeUpdate;
      this.running = false;
      this.rafId = null;
      this.mutationObserver = null;
      this.resizeObserver = null;
      this.resizeTarget = null;
      this.scheduleUpdate = this.scheduleUpdate.bind(this);
    }

    start() {
      if (this.running) {
        this.scheduleUpdate();
        return;
      }
      this.running = true;

      // Observe the whole document, not just the grid: Sheets mounts dialogs outside the
      // grid container and can replace the container itself after `document_idle`.
      const target = document.documentElement;
      if (target) {
        this.mutationObserver = new MutationObserver(this.scheduleUpdate);
        this.mutationObserver.observe(target, {
          attributes: true,
          attributeFilter: ["style", "class", "aria-hidden"],
          childList: true,
          subtree: true
        });
      }
      if (typeof ResizeObserver === "function") {
        this.resizeObserver = new ResizeObserver(this.scheduleUpdate);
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
      this.resizeTarget = null;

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

    trackGridResize() {
      const grid = document.getElementById("waffle-grid-container") || document.body;
      if (!this.resizeObserver || !grid || grid === this.resizeTarget) {
        return;
      }
      this.resizeObserver.disconnect();
      this.resizeObserver.observe(grid);
      this.resizeTarget = grid;
    }

    updateNow() {
      if (!this.running || this.beforeUpdate() === false) {
        return;
      }
      this.trackGridResize();
      if (hasBlockingModalOpen()) {
        this.overlay.hide();
        return;
      }
      const viewportRect = findGridViewportRect(this.geometry.resolveGridViewportFromCandidates);
      const selectionRect = findSelectionRect(this.geometry);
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
