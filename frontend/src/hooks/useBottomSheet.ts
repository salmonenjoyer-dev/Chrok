import { useCallback, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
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
 * and the handle (or the card top) swipes/taps between the two states.
 */
export function useBottomSheet({ appRef, wide, onToggleDrawer }: SheetOptions) {
  const [sheetPx, setSheetPx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [expanded, setExpanded] = useState(
    () => typeof window === 'undefined' || window.innerWidth >= 768 || window.innerHeight >= 720,
  );
  const heightRef = useRef(0);
  const viewRef = useRef<View>('explore');
  const drag = useRef({
    active: false,
    startY: 0,
    startHeight: 0,
    moved: false,
    pointerId: -1,
    captured: false,
    lastY: 0,
    lastT: 0,
    velocity: 0,
  });

  const appHeight = () => appRef.current?.clientHeight || innerHeight;

  const snapPoints = useCallback(
    (view: View): number[] => {
      const height = appRef.current?.clientHeight ?? 0;
      const short = height < 520 && !wide;
      if (view === 'explore') return short ? [96, 110, Math.round(height * 0.82)] : [150, height * 0.46, height * 0.88];
      const snaps =
        view === 'dir'
          ? short ? [height * 0.46, height * 0.55, height * 0.88] : [height * 0.4, height * 0.58, height * 0.88]
          : [height * 0.44, height * 0.66, height * 0.88];
      /* Never open taller than the content: "full" stops where the panel's content ends. */
      const sheet = document.getElementById('sheet');
      const last = document.getElementById('pane')?.lastElementChild;
      if (!sheet || !last) return snaps;
      const sheetBox = sheet.getBoundingClientRect();
      const fit = last.getBoundingClientRect().bottom + (last.parentElement?.scrollTop ?? 0) - sheetBox.top + 20;
      const capped = snaps.map((snap) => Math.min(snap, fit));
      return capped.filter((snap, index) => index === 0 || snap - capped[index - 1] > 24);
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

  function beginDrag(event: ReactPointerEvent<HTMLElement>, capture: boolean) {
    if (wide) return;
    drag.current = {
      active: true,
      startY: event.clientY,
      startHeight: event.currentTarget.parentElement!.getBoundingClientRect().height,
      moved: false,
      pointerId: event.pointerId,
      captured: capture,
      lastY: event.clientY,
      lastT: event.timeStamp,
      velocity: 0,
    };
    if (capture) {
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    }
  }

  function moveDrag(event: ReactPointerEvent<HTMLElement>) {
    const state = drag.current;
    if (!state.active) return;
    const dy = state.startY - event.clientY;
    if (Math.abs(dy) > 6) state.moved = true;
    const dt = event.timeStamp - state.lastT;
    if (dt > 0) state.velocity = (state.lastY - event.clientY) / dt;
    state.lastY = event.clientY;
    state.lastT = event.timeStamp;
    if (!state.captured && state.moved) {
      state.captured = true;
      event.currentTarget.setPointerCapture(state.pointerId);
      setDragging(true);
    }
    if (viewRef.current === 'explore') {
      /* Explore snaps live while the finger crosses the threshold. */
      if (dy > 24) setExpanded(true);
      else if (dy < -24) setExpanded(false);
    } else {
      const minSnap = snapPoints(viewRef.current)[0];
      setHeight(Math.max(minSnap, state.startHeight + dy));
    }
  }

  /* Snap to the nearest point on release; a flick steps one snap in its direction and a tap cycles. */
  function finish(event: ReactPointerEvent<HTMLElement>) {
    const state = drag.current;
    if (!state.active) return;
    state.active = false;
    setDragging(false);
    if (viewRef.current === 'explore') return;
    const snaps = snapPoints(viewRef.current);
    const current = event.currentTarget.parentElement!.getBoundingClientRect().height;
    let target = nearestSnap(current, snaps);
    const movedDy = state.startY - event.clientY;
    if (Math.abs(movedDy) < 4) {
      target = snaps[(snaps.indexOf(target) + 1) % snaps.length];
    } else if (Math.abs(state.velocity) > 0.4 && event.timeStamp - state.lastT < 300) {
      const startIndex = snaps.indexOf(nearestSnap(state.startHeight, snaps));
      const nearestIndex = snaps.indexOf(target);
      if (state.velocity > 0 && nearestIndex <= startIndex) {
        target = snaps[Math.min(snaps.length - 1, startIndex + 1)];
      } else if (state.velocity < 0 && nearestIndex >= startIndex) {
        target = snaps[Math.max(0, startIndex - 1)];
      }
    }
    setHeight(target);
  }

  const handleProps = {
    onPointerDown(event: ReactPointerEvent<HTMLElement>) {
      beginDrag(event, true);
    },
    onPointerMove: moveDrag,
    onPointerUp: finish,
    onPointerCancel: finish,
    onClick(event: ReactMouseEvent<HTMLElement>) {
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

  /* Explore's route card top is a second drag surface; suggestions stay tappable. */
  const exploreCardProps = {
    onPointerDown(event: ReactPointerEvent<HTMLElement>) {
      if (wide || (event.target as HTMLElement).closest('.whereto-picks')) return;
      beginDrag(event, false);
    },
    onPointerMove: moveDrag,
    onPointerUp: finish,
    onPointerCancel: finish,
    onClickCapture(event: ReactMouseEvent<HTMLElement>) {
      if (!drag.current.moved) return;
      drag.current.moved = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };

  return {
    dragging,
    expanded,
    handleProps,
    exploreCardProps,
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
