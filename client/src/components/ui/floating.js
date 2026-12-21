import { useEffect, useLayoutEffect, useState } from 'react';

/**
 * Positions a portal popover next to an anchor element with fixed coordinates.
 * Flips above the anchor when there isn't room below, and tracks scroll/resize
 * (including scrolling inside modals) while open.
 */
export function useFloating(anchorRef, open, { height = 320, minWidth = 0, align = 'start' } = {}) {
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const update = () => {
      const el = anchorRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.max(r.width, minWidth);
      const below = vh - r.bottom - 8;
      const above = r.top - 8;
      const up = below < Math.min(height, 240) && above > below;
      let left = align === 'end' ? r.right - width : r.left;
      left = Math.min(Math.max(8, left), vw - width - 8);
      setPos({
        left,
        width,
        up,
        maxHeight: Math.max(160, Math.min(height, (up ? above : below) - 4)),
        ...(up ? { bottom: vh - r.top + 6 } : { top: r.bottom + 6 }),
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, anchorRef, height, minWidth, align]);

  return open ? pos : null;
}

/** Closes a popover on pointer-down outside any of the given refs. */
export function useOutsideClose(open, onClose, ...refs) {
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (refs.some((r) => r.current?.contains(e.target))) return;
      onClose();
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, onClose]);
}
