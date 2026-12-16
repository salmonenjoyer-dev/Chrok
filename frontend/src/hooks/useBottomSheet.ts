import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { View } from '../types';

const nearestSnap = (height: number, snaps: number[]): number =>
  snaps.reduce((best, snap) => (Math.abs(snap - height) < Math.abs(best - height) ? snap : best));

interface SheetOptions {
  appRef: RefObject<HTMLElement | null>;
  wide: boolean;
  onToggleDrawer: () => void;
}

/**
 * Phone: a draggable bottom sheet with snap points.
 * Tablet/desktop: a left drawer; only the chevron / handle click matters there.
 * Explore uses a content-sized floating dock: `expanded` opens the route card
 * and the handle swipes/taps between the two states.
 */
export function useBottomSheet({ appRef, wide, onToggleDrawer }: SheetOptions) {
  const [sheetPx, setSheetPx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const heightRef = useRef(0);
  const viewRef = useRef<View>('explore');
  const drag = useRef({ active: false, startY: 0, startHeight: 0, moved: false });

  const appHeight = () => appRef.current?.clientHeight || innerHeight;

  const snapPoints = useCallback(
    (view: View): number[] => {
      const height = appRef.current?.clientHeight ?? 0;
      const short = height < 520 && !wide;
      if (view === 'explore') return short ? [96, 110, Math.round(height * 0.82)] : [150, height * 0.46, height * 0.88];
      return view === 'dir' ? [height * 0.4, height * 0.72] : [height * 0.44, height * 0.8];
    },
    [appRef, wide],
  );

  const setHeight = useCallback(
    (requested: number) => {
      const px = Math.max(96, Math.min(appHeight() * 0.9, requested));
      heightRef.current = px;
      setSheetPx(px);
    },
    [appRef],
  );

  /* Explore is content-sized; the measured dock height feeds map padding and CSS vars. */
  const setMeasuredHeight = useCallback((requested: number) => {
    const px = Math.max(0, Math.round(requested));
    heightRef.current = px;
    setSheetPx((current) => (current === px ? current : px));
  }, []);

  const toggleExpanded = useCallback(() => setExpanded((open) => !open), []);

  const height = appHeight();
  /* The wide layout is a vertical drawer: never hide the map controls or the
     forecast pill because of a stale phone height. */
  const hideFabs = !wide && sheetPx > height * 0.62;
  const stowStorm = !wide && sheetPx > height * 0.56;

  const handleProps = {
    onPointerDown(event: ReactPointerEvent<HTMLElement>) {
      if (wide) return;
      drag.current = {
        active: true,
        startY: event.clientY,
        startHeight: event.currentTarget.parentElement!.getBoundingClientRect().height,
        moved: false,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    },
    onPointerMove(event: ReactPointerEvent<HTMLElement>) {
      if (!drag.current.active) return;
      const dy = drag.current.startY - event.clientY;
      if (Math.abs(dy) > 6) drag.current.moved = true;
      if (viewRef.current === 'explore') {
        /* Explore snaps live while the finger crosses the threshold. */
        if (dy > 24) setExpanded(true);
        else if (dy < -24) setExpanded(false);
      } else {
        setHeight(drag.current.startHeight + dy);
      }
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onClick(event: React.MouseEvent<HTMLElement>) {
      if (drag.current.moved) {
        drag.current.moved = false;
        return;
      }
      if (viewRef.current === 'explore') {
        setExpanded((open) => !open);
        return;
      }
      if (!wide || (event.target as HTMLElement).closest('button')) return;
      onToggleDrawer();
    },
  };

  /* Snap to the nearest point on release; a tap cycles to the next snap. */
  function finish(event: ReactPointerEvent<HTMLElement>) {
    if (!drag.current.active) return;
    drag.current.active = false;
    setDragging(false);
    if (viewRef.current === 'explore') return;
    const snaps = snapPointsForDrag();
    const current = event.currentTarget.parentElement!.getBoundingClientRect().height;
    let target = nearestSnap(current, snaps);
    if (Math.abs(drag.current.startY - event.clientY) < 4) target = snaps[(snaps.indexOf(target) + 1) % snaps.length];
    setHeight(target);
  }

  function snapPointsForDrag() {
    return snapPoints(viewRef.current);
  }

  return {
    dragging,
    expanded,
    handleProps,
    hideFabs,
    setExpanded,
    setHeight,
    setMeasuredHeight,
    sheetHeightRef: heightRef,
    sheetPx,
    snapPoints,
    stowStorm,
    toggleExpanded,
    trackView(view: View) {
      viewRef.current = view;
    },
  };
}
