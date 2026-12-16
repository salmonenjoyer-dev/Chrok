import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useView } from '../ViewContext';

const STORAGE_KEY = 'chrok.tour.v1';
const START_DELAY = 800;
const GAP = 14;
const MARGIN = 12;
const TOUR_STEPS = ['search', 'vehicles', 'shelter', 'layers', 'forecast', 'route', 'report', 'profile'] as const;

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
  if (onScreenOnly && (rect.right <= 0 || rect.bottom <= 0 || rect.left >= window.innerWidth || rect.top >= window.innerHeight)) {
    return null;
  }
  return el;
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
        ring.style.borderRadius = r.height <= 60 ? '999px' : '18px';
        const belowRoom = vh - (r.top + r.height) - GAP - MARGIN;
        const aboveRoom = r.top - GAP - MARGIN;
        const below = belowRoom >= height || (aboveRoom < height && belowRoom >= aboveRoom);
        const rawTop = below ? r.top + r.height + GAP : r.top - GAP - height;
        const rawLeft = r.left + r.width / 2 - width / 2;
        const maxTop = Math.max(MARGIN, vh - height - MARGIN);
        const maxLeft = Math.max(MARGIN, vw - width - MARGIN);
        card.style.top = `${Math.min(maxTop, Math.max(MARGIN, rawTop))}px`;
        card.style.left = `${Math.min(maxLeft, Math.max(MARGIN, rawLeft))}px`;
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

  /* Escape skips the guide before the map's own shortcut handler sees it. */
  useLayoutEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!openRef.current || event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      finish();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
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

  if (!open) return null;
  const { title, body } = copy.tour.steps[TOUR_STEPS[step]];
  const total = TOUR_STEPS.length;
  const hasBack = availableStep(step - 1, -1) !== -1;
  const isLast = availableStep(step + 1, 1) === -1;

  return (
    <div className="tour-layer">
      <div ref={ringRef} className="tour-ring" aria-hidden="true" />
      <section
        ref={cardRef}
        className="tour-card"
        role="dialog"
        aria-modal="false"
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
