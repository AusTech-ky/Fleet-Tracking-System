'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * One tooltip for the whole app.
 *
 * Anything with a `data-tip` attribute gets a styled tooltip on hover or
 * keyboard focus. A single listener on the document and a single floating node
 * beat wrapping every button in a component, and beat a CSS `::after`: the
 * device card sets `overflow-hidden` and the device tree scrolls, so a tooltip
 * drawn inside those would be clipped. A portal on `document.body` is outside
 * every one of them.
 *
 * `data-tip` replaces `title` rather than joining it — leaving both would show
 * the browser's own tooltip underneath this one a second later.
 */
type Tip = { text: string; x: number; y: number; side: 'top' | 'bottom' };

const GAP = 8; // space between the element and the tooltip
const MARGIN = 8; // keep this far from the viewport edge

export function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => {
    // Pointer-driven only. On a touch screen a tap fires `mouseover` and moves
    // focus, so every button press would leave a tooltip stranded on top of
    // the map with nothing to dismiss it — the hover affordance has no touch
    // equivalent, so it is simply not offered there.
    if (typeof window !== 'undefined' && !window.matchMedia('(hover: hover)').matches) return;

    let current: Element | null = null;

    const show = (el: Element) => {
      const text = el.getAttribute('data-tip');
      if (!text) return;
      const r = el.getBoundingClientRect();
      // Flip below when there isn't room above — a button in the top bar would
      // otherwise have its tooltip off-screen.
      const side: Tip['side'] = r.top < 56 ? 'bottom' : 'top';
      current = el;
      setTip({
        text,
        x: r.left + r.width / 2,
        y: side === 'top' ? r.top - GAP : r.bottom + GAP,
        side,
      });
    };

    const hide = () => { current = null; setTip(null); };

    const onOver = (e: Event) => {
      const el = (e.target as Element | null)?.closest?.('[data-tip]');
      if (el) show(el);
      else if (current) hide();
    };
    const onOut = (e: Event) => {
      const el = (e.target as Element | null)?.closest?.('[data-tip]');
      if (el && el === current) hide();
    };
    // Esc dismisses, matching every other transient layer in the app.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };

    document.addEventListener('mouseover', onOver);
    document.addEventListener('mouseout', onOut);
    document.addEventListener('focusin', onOver);
    document.addEventListener('focusout', onOut);
    document.addEventListener('keydown', onKey);
    // A tooltip pinned to stale coordinates is worse than none.
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      document.removeEventListener('mouseover', onOver);
      document.removeEventListener('mouseout', onOut);
      document.removeEventListener('focusin', onOver);
      document.removeEventListener('focusout', onOut);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, []);

  if (!tip || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="tooltip"
      // Clamped horizontally so a tooltip near either edge stays readable
      // instead of running off the viewport.
      style={{
        position: 'fixed',
        left: Math.min(Math.max(tip.x, MARGIN + 90), window.innerWidth - MARGIN - 90),
        top: tip.y,
        transform: `translate(-50%, ${tip.side === 'top' ? '-100%' : '0'})`,
        pointerEvents: 'none',
        zIndex: 100,
      }}
      className="max-w-[240px] rounded-md bg-gray-900 px-2 py-1 text-center text-[11px] font-medium leading-snug text-white shadow-lg"
    >
      {tip.text}
    </div>,
    document.body,
  );
}
