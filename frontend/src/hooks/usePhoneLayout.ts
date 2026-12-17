import { useLayoutEffect, useRef, useState } from 'react';

export type StackLayout = 'vertical' | 'grid' | 'row' | 'none';

/* Phone CSS heights of .ctrl-stack in each layout (see responsive.css). */
const STACK_HEIGHT: Record<Exclude<StackLayout, 'none'>, number> = { vertical: 221, grid: 102, row: 54 };

interface PhoneLayoutOptions {
  active: boolean;
  explore: boolean;
  expanded: boolean;
  setExpanded: (open: boolean) => void;
  sheetPx: number;
}

/** Measures the phone chrome against the bottom sheet and picks the control-stack layout. */
export function usePhoneLayout({ active, explore, expanded, setExpanded, sheetPx }: PhoneLayoutOptions) {
  const [stackLayout, setStackLayout] = useState<StackLayout>('vertical');
  const [hideLegend, setHideLegend] = useState(false);
  const [hideAttr, setHideAttr] = useState(false);
  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;
  const setExpandedRef = useRef(setExpanded);
  setExpandedRef.current = setExpanded;
  const resizedRef = useRef(false);
  const measureRef = useRef<() => void>(() => {});

  useLayoutEffect(() => {
    if (!active) {
      measureRef.current = () => {};
      setStackLayout('vertical');
      setHideLegend(false);
      setHideAttr(false);
      return undefined;
    }
    const measure = () => {
      const wasResized = resizedRef.current;
      resizedRef.current = false;
      if (innerWidth >= 768) {
        setStackLayout('vertical');
        setHideLegend(false);
        setHideAttr(false);
        return;
      }
      const app = document.getElementById('app');
      const sheet = document.getElementById('sheet');
      if (!app || !sheet) return;
      const appRect = app.getBoundingClientRect();
      const sheetRect = sheet.getBoundingClientRect();
      if (!sheetRect.height) return;
      const rectOf = (selector: string) => {
        const element = document.querySelector<HTMLElement>(selector);
        if (!element || getComputedStyle(element).display === 'none') return null;
        const box = element.getBoundingClientRect();
        return box.width && box.height ? box : null;
      };
      const bottomOf = (selector: string) => {
        const box = rectOf(selector);
        return box ? box.bottom - appRect.top : 0;
      };
      const topLimit = Math.max(bottomOf('#chips'), bottomOf('#legend'), bottomOf('#dirTop'), bottomOf('.topbar')) + 8;
      const sheetTop = sheetRect.top - appRect.top;
      const available = sheetTop - 12 - topLimit;
      if (explore && expandedRef.current && wasResized && available < STACK_HEIGHT.vertical) {
        setExpandedRef.current(false);
      }
      const next: StackLayout =
        available >= STACK_HEIGHT.vertical
          ? 'vertical'
          : available >= STACK_HEIGHT.grid
            ? 'grid'
            : available >= STACK_HEIGHT.row
              ? 'row'
              : 'none';
      setStackLayout((current) => (current === next ? current : next));
      const legend = rectOf('#legend');
      setHideLegend(Boolean(legend && sheetRect.top <= legend.bottom + 8));
      const attr = rectOf('#attr');
      setHideAttr(Boolean(attr && attr.top < appRect.top + topLimit));
    };
    measureRef.current = measure;
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    for (const selector of ['#app', '#sheet', '#chips', '#legend', '#dirTop', '.topbar']) {
      const element = document.querySelector(selector);
      if (element) observer?.observe(element);
    }
    const onResize = () => {
      resizedRef.current = true;
      measure();
    };
    window.addEventListener('resize', onResize);
    measure();
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', onResize);
      measureRef.current = () => {};
    };
  }, [active, explore]);

  useLayoutEffect(() => {
    measureRef.current();
  }, [active, explore, expanded, sheetPx]);

  return { stackLayout, hideLegend, hideAttr };
}
