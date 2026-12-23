((root) => {
  "use strict";

  function isFinitePositiveRect(rect) {
    if (!rect || typeof rect !== "object") {
      return false;
    }
    const { left, top, width, height } = rect;
    return (
      Number.isFinite(left) &&
      Number.isFinite(top) &&
      Number.isFinite(width) &&
      Number.isFinite(height) &&
      width > 0 &&
      height > 0
    );
  }

  /**
   * Computes the union bounding box of one or more visible DOMRects.
   * Handles Google Sheets' 4-edge `.active-cell-border` / `.selection-border` divs
   * as well as single-element selection boxes.
   * @param {Array<{left:number, top:number, right?:number, bottom?:number, width:number, height:number}>} rects
   * @returns {{left:number, top:number, right:number, bottom:number, width:number, height:number}|null}
   */
  function mergeSelectionRects(rects) {
    if (!Array.isArray(rects) || rects.length === 0) {
      return null;
    }

    let minLeft = Infinity;
    let minTop = Infinity;
    let maxRight = -Infinity;
    let maxBottom = -Infinity;
    let count = 0;

    for (const r of rects) {
      if (!r || typeof r !== "object") {
        continue;
      }
      const left = r.left;
      const top = r.top;
      const width = r.width;
      const height = r.height;
      if (
        !Number.isFinite(left) ||
        !Number.isFinite(top) ||
        !Number.isFinite(width) ||
        !Number.isFinite(height)
      ) {
        continue;
      }
      if (width <= 0 && height <= 0) {
        continue;
      }
      const right = Number.isFinite(r.right) ? r.right : left + width;
      const bottom = Number.isFinite(r.bottom) ? r.bottom : top + height;
      if (left < minLeft) minLeft = left;
      if (top < minTop) minTop = top;
      if (right > maxRight) maxRight = right;
      if (bottom > maxBottom) maxBottom = bottom;
      count += 1;
    }

    if (count === 0) {
      return null;
    }

    const totalWidth = maxRight - minLeft;
    const totalHeight = maxBottom - minTop;
    if (totalWidth <= 0 || totalHeight <= 0) {
      return null;
    }

    return {
      left: minLeft,
      top: minTop,
      right: maxRight,
      bottom: maxBottom,
      width: totalWidth,
      height: totalHeight
    };
  }

  /**
   * Intersects two rects. Returns null when they do not overlap.
   */
  function intersectRects(a, b) {
    if (!a || !b) {
      return null;
    }
    const left = Math.max(a.left, b.left);
    const top = Math.max(a.top, b.top);
    const right = Math.min(a.left + a.width, b.left + b.width);
    const bottom = Math.min(a.top + a.height, b.top + b.height);
    if (right < left || bottom < top) {
      return null;
    }
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }

  /**
   * Splits border rects into clusters of touching/overlapping rects and returns the
   * bounding box of each cluster, so separate (Ctrl/Cmd-click) ranges stay separate.
   */
  function groupTouchingRects(rects, tolerance = 2) {
    let groups = [];
    for (const rect of Array.isArray(rects) ? rects : []) {
      let current = mergeSelectionRects([rect]) || (rect && (rect.width > 0 || rect.height > 0) ? rect : null);
      if (!current) {
        continue;
      }
      let merged = true;
      while (merged) {
        merged = false;
        const rest = [];
        for (const group of groups) {
          const touches =
            group.left <= current.left + current.width + tolerance &&
            current.left <= group.left + group.width + tolerance &&
            group.top <= current.top + current.height + tolerance &&
            current.top <= group.top + group.height + tolerance;
          const union = touches ? mergeSelectionRects([group, current]) : null;
          if (union) {
            current = union;
            merged = true;
          } else {
            rest.push(group);
          }
        }
        groups = rest;
      }
      groups.push(current);
    }
    return groups;
  }

  /**
   * Picks the selection the crosshair should frame: the range that contains the active
   * cell, else the active cell itself, else (no active cell known) the whole selection.
   */
  function pickActiveSelection(selectionRects, activeRect) {
    if (!activeRect) {
      return mergeSelectionRects(selectionRects);
    }
    const cx = activeRect.left + activeRect.width / 2;
    const cy = activeRect.top + activeRect.height / 2;
    const match = groupTouchingRects(selectionRects).find(
      (g) => cx >= g.left && cx <= g.left + g.width && cy >= g.top && cy <= g.top + g.height
    );
    return match ? mergeSelectionRects([match, activeRect]) : activeRect;
  }

  /**
   * Computes 4 disjoint crosshair strips (top, bottom, left, right) clipped strictly
   * inside `viewportRect`, leaving `selectionRect` completely unobstructed.
   * @param {{left:number, top:number, width:number, height:number}} viewportRect
   * @param {{left:number, top:number, width:number, height:number}} selectionRect
   */
  function computeCrosshairStrips(viewportRect, selectionRect) {
    if (!isFinitePositiveRect(viewportRect) || !isFinitePositiveRect(selectionRect)) {
      return { visible: false, strips: null };
    }

    const vpLeft = viewportRect.left;
    const vpTop = viewportRect.top;
    const vpRight = vpLeft + viewportRect.width;
    const vpBottom = vpTop + viewportRect.height;

    const rawSelLeft = selectionRect.left;
    const rawSelTop = selectionRect.top;
    const rawSelRight = rawSelLeft + selectionRect.width;
    const rawSelBottom = rawSelTop + selectionRect.height;

    // Hide completely if selection is scrolled fully outside the visible grid viewport
    if (
      rawSelRight <= vpLeft ||
      rawSelLeft >= vpRight ||
      rawSelBottom <= vpTop ||
      rawSelTop >= vpBottom
    ) {
      return { visible: false, strips: null };
    }

    const selLeft = Math.max(vpLeft, rawSelLeft);
    const selTop = Math.max(vpTop, rawSelTop);
    const selRight = Math.min(vpRight, rawSelRight);
    const selBottom = Math.min(vpBottom, rawSelBottom);

    const selWidth = Math.max(0, selRight - selLeft);
    const selHeight = Math.max(0, selBottom - selTop);

    if (selWidth === 0 || selHeight === 0) {
      return { visible: false, strips: null };
    }

    return {
      visible: true,
      strips: {
        top: {
          left: selLeft,
          top: vpTop,
          width: selWidth,
          height: Math.max(0, selTop - vpTop)
        },
        bottom: {
          left: selLeft,
          top: selBottom,
          width: selWidth,
          height: Math.max(0, vpBottom - selBottom)
        },
        left: {
          left: vpLeft,
          top: selTop,
          width: Math.max(0, selLeft - vpLeft),
          height: selHeight
        },
        right: {
          left: selRight,
          top: selTop,
          width: Math.max(0, vpRight - selRight),
          height: selHeight
        }
      }
    };
  }

  /**
   * Resolves the effective visible grid viewport by unioning all visible grid
   * `<canvas>` tiles (handling Google Sheets Frozen Rows / Frozen Columns) and
   * clamping the result to `containerRect`.
   * @param {{left:number, top:number, width:number, height:number}|null} containerRect
   * @param {Array<{left:number, top:number, right?:number, bottom?:number, width:number, height:number}>} canvasRects
   */
  function resolveGridViewportFromCandidates(containerRect, canvasRects) {
    if (!isFinitePositiveRect(containerRect)) {
      return null;
    }

    // Do not filter by per-canvas size: a frozen row or column is legitimately thinner
    // than 20px when Sheets is zoomed out or the row/column has been shrunk.
    const validCanvases = Array.isArray(canvasRects) ? canvasRects.filter(isFinitePositiveRect) : [];

    if (validCanvases.length === 0) {
      return {
        left: containerRect.left,
        top: containerRect.top,
        width: containerRect.width,
        height: containerRect.height
      };
    }

    const union = mergeSelectionRects(validCanvases);
    // Ignore stray helper canvases that cannot be the grid on their own
    if (!union || union.width < 20 || union.height < 20) {
      return {
        left: containerRect.left,
        top: containerRect.top,
        width: containerRect.width,
        height: containerRect.height
      };
    }

    const cRight = containerRect.left + containerRect.width;
    const cBottom = containerRect.top + containerRect.height;

    const left = Math.max(containerRect.left, union.left);
    const top = Math.max(containerRect.top, union.top);
    const right = Math.min(cRight, union.right);
    const bottom = Math.min(cBottom, union.bottom);

    if (right <= left || bottom <= top) {
      return {
        left: containerRect.left,
        top: containerRect.top,
        width: containerRect.width,
        height: containerRect.height
      };
    }

    return {
      left,
      top,
      width: right - left,
      height: bottom - top
    };
  }

  const api = {
    mergeSelectionRects,
    intersectRects,
    groupTouchingRects,
    pickActiveSelection,
    computeCrosshairStrips,
    resolveGridViewportFromCandidates
  };

  root.__CRUXBEAM__ = root.__CRUXBEAM__ || {};
  root.__CRUXBEAM__.geometry = api;
})(globalThis);
