import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { useView } from '../ViewContext';

const STORAGE_KEY = 'chrok.tour.v1';
const START_DELAY = 800;
const GAP = 12;
const MARGIN = 12;
const CLEAR = 8;
const CONTROL_SELECTOR =
  'button, a[href], input, select, textarea, [role="button"], [role="tab"], [role="menuitem"], ' +
  '[data-tour], .chips, .legend, .ctrl-stack, .layers, .navtop, .navbot, .attr, .profile-menu, .spanel';
const TOUR_STEPS = ['search', 'vehicles', 'shelter', 'layers', 'forecast', 'route', 'report', 'profile'] as const;

interface Rect { left: number; top: number; right: number; bottom: number }

const overlaps = (a: Rect, b: Rect) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Visible controls and target, padded so the tour card never covers them. */
function blockedRects(target: HTMLElement, card: HTMLElement): Rect[] {
  const blocks: Rect[] = [];
  const add = (r: DOMRect, pad: number) => {
    blocks.push({ left: r.left - pad, top: r.top - pad, right: r.right + pad, bottom: r.bottom + pad });
  };
  add(target.getBoundingClientRect(), GAP);
  document.querySelectorAll(CONTROL_SELECTOR).forEach((node) => {
    if (node === target || card.contains(node)) return;
    const el = node as HTMLElement;
    if (el.closest('#map')) return;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none' || style.opacity === '0') return;
    add(r, CLEAR);
  });
  return blocks;
}

/** Prefer below, then above, then right, then left; shift clear of controls, staying on screen. */
function placeCard(target: HTMLElement, card: HTMLElement, vw: number, vh: number): { top: number; left: number } {
  const t = target.getBoundingClientRect();
  const width = card.offsetWidth;
  const height = card.offsetHeight;
  const maxLeft = Math.max(MARGIN, vw - width - MARGIN);
  const maxTop = Math.max(MARGIN, vh - height - MARGIN);
  const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
  const blocks = blockedRects(target, card);
  const cardRect = (left: number, top: number): Rect => ({ left, top, right: left + width, bottom: top + height });
  const firstHit = (left: number, top: number) => blocks.find((b) => overlaps(cardRect(left, top), b));

  const resolve = (
    startLeft: number,
    startTop: number,
    moves: { up?: boolean; down?: boolean; left?: boolean; right?: boolean },
  ): { top: number; left: number } | null => {
    if (startLeft < MARGIN || startLeft > maxLeft || startTop < MARGIN || startTop > maxTop) return null;
    const queue: { left: number; top: number; cost: number }[] = [{ left: startLeft, top: startTop, cost: 0 }];
    const seen = new Set<string>();
    while (queue.length && seen.size < 240) {
      let best = 0;
      for (let i = 1; i < queue.length; i += 1) if (queue[i].cost < queue[best].cost) best = i;
      const current = queue.splice(best, 1)[0];
      const key = `${current.left},${current.top}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const hit = firstHit(current.left, current.top);
      if (!hit) return { left: current.left, top: current.top };
      const next: { left: number; top: number }[] = [];
      if (moves.down) next.push({ left: current.left, top: hit.bottom });
      if (moves.up) next.push({ left: current.left, top: hit.top - height });
      if (moves.left) next.push({ left: hit.left - width, top: current.top });
      if (moves.right) next.push({ left: hit.right, top: current.top });
      for (const option of next) {
        if (option.left < MARGIN || option.left > maxLeft || option.top < MARGIN || option.top > maxTop) continue;
        const cost = current.cost + Math.abs(option.left - current.left) + Math.abs(option.top - current.top);
        queue.push({ ...option, cost });
      }
    }
    return null;
  };

  const centerLeft = clamp(t.left + t.width / 2 - width / 2, MARGIN, maxLeft);
  const centerTop = clamp(t.top + t.height / 2 - height / 2, MARGIN, maxTop);
  const placed =
    resolve(centerLeft, t.bottom + GAP, { down: true, left: true, right: true }) ??
    resolve(centerLeft, t.top - GAP - height, { up: true, left: true, right: true }) ??
    resolve(t.right + GAP, centerTop, { right: true, up: true, down: true }) ??
    resolve(t.left - GAP - width, centerTop, { left: true, up: true, down: true });
  if (placed) return placed;

  /* Tiny screens: keep the card inside the viewport and off the target if possible. */
  const left = clamp(t.left + t.width / 2 - width / 2, MARGIN, maxLeft);
  const targetBlock = { left: t.left - GAP, top: t.top - GAP, right: t.right + GAP, bottom: t.bottom + GAP };
  const below = clamp(t.bottom + GAP, MARGIN, maxTop);
  if (!overlaps(cardRect(left, below), targetBlock)) return { top: below, left };
  const above = clamp(t.top - GAP - height, MARGIN, maxTop);
  if (!overlaps(cardRect(left, above), targetBlock)) return { top: above, left };
  return { top: maxTop, left };
}

function tourSeen(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return true;
  }
}

function rememberTour() {
  try {
    localStorage.setItem(STORAGE_KEY, '1');
  } catch {
    /* Blocked storage: the guide simply offers itself again next visit. */
  }
}

/** Target for a step, or null when it is missing, hidden, or outside the viewport. */
function targetElement(key: string, onScreenOnly: boolean): HTMLElement | null {
  const el = document.querySelector<HTMLElement>(`[data-tour="${key}"]`);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  if (getComputedStyle(el).visibility === 'hidden') return null;
  if (!onScreenOnly) return el;
  if (rect.right <= 0 || rect.bottom <= 0 || rect.left >= window.innerWidth || rect.top >= window.innerHeight) return null;
  /* Skip targets another surface covers (an open panel or menu); the guide's own layer does not count. */
  const x = Math.min(Math.max(rect.left + rect.width / 2, 1), window.innerWidth - 1);
  const y = Math.min(Math.max(rect.top + rect.height / 2, 1), window.innerHeight - 1);
  const top = document.elementsFromPoint(x, y).find((hit) => !hit.closest('.tour-layer'));
  return top && el.contains(top) ? el : null;
}

/** Nearest visible step from `from` walking in `direction`, or -1 when none is left. */
function availableStep(from: number, direction: 1 | -1): number {
  for (let i = from; i >= 0 && i < TOUR_STEPS.length; i += direction) {
    if (targetElement(TOUR_STEPS[i], true)) return i;
  }
  return -1;
}

/** First-visit coach-mark guide: a highlight ring and a solid card anchored to each control. */
export function Tour() {
  const { copy, lang } = useView();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const cardRef = useRef<HTMLElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);
  openRef.current = open;

  const finish = useCallback(() => {
    rememberTour();
    setOpen(false);
  }, []);

  const start = useCallback(() => {
    const first = availableStep(0, 1);
    if (first !== -1) {
      setStep(first);
      setOpen(true);
    }
  }, []);

  /* Offer the guide once on first visit, and whenever another control asks for it. */
  useEffect(() => {
    let timer: number | undefined;
    const announce = () => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      start();
    };
    window.addEventListener('chrok:tour', announce);
    if (!tourSeen()) {
      timer = window.setTimeout(() => {
        timer = undefined;
        if (!tourSeen()) start();
      }, START_DELAY);
    }
    return () => {
      window.removeEventListener('chrok:tour', announce);
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [start]);

  /* Follow the current target across scroll, resize, and late layout shifts; skip when it is gone. */
  useLayoutEffect(() => {
    if (!open) return undefined;
    const key = TOUR_STEPS[step];
    let frame = 0;
    let lastGeometry = '';
    const hide = () => {
      if (ringRef.current) ringRef.current.style.visibility = 'hidden';
      if (cardRef.current) cardRef.current.style.visibility = 'hidden';
    };
    const advance = () => {
      hide();
      const nextStep = availableStep(step + 1, 1);
      if (nextStep === -1) finish();
      else setStep(nextStep);
      return false;
    };
    const sync = () => {
      const target = targetElement(key, false);
      if (!target) return advance();
      const ring = ringRef.current;
      const card = cardRef.current;
      if (!ring || !card) return false;
      const r = target.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = card.offsetWidth;
      const height = card.offsetHeight;
      const geometry = `${r.top},${r.left},${r.width},${r.height},${width},${height},${vw},${vh}`;
      if (geometry !== lastGeometry) {
        lastGeometry = geometry;
        ring.style.visibility = 'visible';
        ring.style.top = `${r.top}px`;
        ring.style.left = `${r.left}px`;
        ring.style.width = `${r.width}px`;
        ring.style.height = `${r.height}px`;
        ring.style.borderRadius = r.height <= 60 ? '999px' : '16px';
        const { top, left } = placeCard(target, card, vw, vh);
        card.style.top = `${top}px`;
        card.style.left = `${left}px`;
      }
      card.style.visibility = 'visible';
      return true;
    };
    const initial = targetElement(key, true);
    if (!initial) {
      advance();
      return undefined;
    }
    sync();
    const observer = new ResizeObserver(sync);
    for (let node: Element | null = initial; node; node = node.parentElement) observer.observe(node);
    window.addEventListener('resize', sync);
    window.addEventListener('scroll', sync, true);
    window.visualViewport?.addEventListener('resize', sync);
    frame = requestAnimationFrame(function loop() {
      if (!sync()) return;
      frame = requestAnimationFrame(loop);
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', sync);
      window.removeEventListener('scroll', sync, true);
      window.visualViewport?.removeEventListener('resize', sync);
    };
  }, [open, step, copy, lang, finish]);

  /* Move focus into the card when the guide opens; step buttons keep their own focus. */
  useLayoutEffect(() => {
    if (!open) return;
    const card = cardRef.current;
    if (card && card.style.visibility === 'visible' && !card.contains(document.activeElement)) {
      card.focus({ preventScroll: true });
    }
  }, [open, step]);

  /* The guide is modal: Escape skips it before the map's shortcuts see it, Tab cycles inside the card,
     and focus that strays outside is pulled back. */
  useLayoutEffect(() => {
    const buttons = () => Array.from(cardRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
    const onKeyDown = (event: KeyboardEvent) => {
      if (!openRef.current) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        finish();
      } else if (event.key === 'Tab') {
        const list = buttons();
        if (!list.length) return;
        event.preventDefault();
        const index = list.indexOf(document.activeElement as HTMLButtonElement);
        const step = event.shiftKey ? -1 : 1;
        list[index === -1 ? (event.shiftKey ? list.length - 1 : 0) : (index + step + list.length) % list.length].focus();
      }
    };
    const onFocusIn = (event: FocusEvent) => {
      if (openRef.current && cardRef.current && !cardRef.current.contains(event.target as Node)) buttons()[0]?.focus();
    };
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [finish]);

  const next = () => {
    const target = availableStep(step + 1, 1);
    if (target === -1) finish();
    else setStep(target);
  };

  const back = () => {
    const target = availableStep(step - 1, -1);
    if (target !== -1) setStep(target);
  };

  /* The dim layer swallows every pointer event; a tap inside the highlight counts as Next. */
  const onLayerClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || !ringRef.current) return;
    const r = ringRef.current.getBoundingClientRect();
    if (event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom) next();
  };

  if (!open) return null;
  const { title, body } = copy.tour.steps[TOUR_STEPS[step]];
  const total = TOUR_STEPS.length;
  const hasBack = availableStep(step - 1, -1) !== -1;
  const isLast = availableStep(step + 1, 1) === -1;

  return (
    <div className="tour-layer" onClick={onLayerClick} onPointerDown={(event) => event.stopPropagation()}>
      <div ref={ringRef} className="tour-ring" aria-hidden="true" />
      <section
        ref={cardRef}
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        lang={lang}
        tabIndex={-1}
      >
        <div className="tour-top">
          <span className="tour-count">
            {step + 1} / {total}
          </span>
          <button type="button" className="tour-skip" onClick={finish}>
            {copy.tour.skip}
          </button>
        </div>
        <div className="tour-live" aria-live="polite" aria-atomic="true">
          <h2 id="tour-title">{title}</h2>
          <p id="tour-body">{body}</p>
        </div>
        <div className="tour-actions">
          <button type="button" className="tour-btn tour-back" onClick={back} disabled={!hasBack}>
            {copy.tour.back}
          </button>
          <button type="button" className="tour-btn tour-next" onClick={next}>
            {isLast ? copy.tour.done : copy.tour.next}
          </button>
        </div>
      </section>
    </div>
  );
}
