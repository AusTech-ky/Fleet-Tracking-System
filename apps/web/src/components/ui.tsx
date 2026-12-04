'use client';
import { forwardRef, useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';

/** Token-based primitives (theme-aware via CSS variables). */

type ButtonVariant = 'primary' | 'ghost' | 'outline';

export function Button({
  className = '',
  variant = 'primary',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-all disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40';
  const styles: Record<ButtonVariant, string> = {
    primary: 'bg-brand text-brand-fg shadow-sm hover:brightness-110 active:brightness-95',
    ghost: 'bg-transparent text-fg-muted hover:bg-surface-2 hover:text-fg',
    outline: 'border border-border bg-surface text-fg hover:bg-surface-2',
  };
  return <button className={`${base} ${styles[variant]} ${className}`} {...props} />;
}

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className = '', ...props }, ref) {
    return (
      <input
        ref={ref}
        className={`w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg placeholder:text-fg-subtle outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/30 ${className}`}
        {...props}
      />
    );
  },
);

/**
 * A <select> that matches Input exactly.
 *
 * The settings forms had three selects with three different sets of utility
 * classes — `px-2` against the Input's `px-3`, `rounded-md` against its
 * `rounded-lg` — so a row of a text field next to a dropdown had two heights
 * and two corner radii. Shared classes, one shape.
 *
 * `appearance-none` plus a drawn chevron, because the native arrow is sized
 * and spaced by the platform and will not line up with anything.
 */
export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className = '', children, ...props }, ref) {
    return (
      // `className` sizes the WRAPPER, not the <select>. The chevron is
      // positioned against this box, so a width on the select alone would
      // leave the arrow floating past its right edge — and the select,
      // narrower than its wrapper, would clip its own text under the padding
      // reserved for an arrow that is no longer there.
      <div className={`relative ${className}`}>
        <select
          ref={ref}
          className="w-full appearance-none rounded-lg border border-border bg-surface py-2 pl-3 pr-8 text-sm text-fg outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/30"
          {...props}
        >
          {children}
        </select>
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden
          className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-subtle"
          fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>
    );
  },
);

/**
 * A labelled form control.
 *
 * The forms it replaces used placeholders as labels, which disappear the
 * moment anyone types — so a half-filled form stops saying what its fields
 * are, and a screen reader never had the label at all. `<label>` wrapping the
 * control means no `htmlFor`/`id` pair to keep in sync.
 */
export function Field({ label, hint, children, className = '' }: {
  label: string; hint?: string; children: React.ReactNode; className?: string;
}) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="text-xs font-medium text-fg-muted">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-fg-subtle">{hint}</span>}
    </label>
  );
}

/**
 * A password field with a show/hide toggle.
 *
 * Masking defends against someone reading over your shoulder, which is not
 * always the threat — an admin setting someone else's password, or anyone on
 * a phone keyboard, is far more likely to mistype than to be overlooked. The
 * toggle makes that the user's call. It always starts masked, and the state is
 * per-field and never persisted.
 */
export const PasswordInput = forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>
>(function PasswordInput({ className = '', ...props }, ref) {
  const [shown, setShown] = useState(false);
  const id = useId();
  return (
    <div className="relative">
      <Input
        ref={ref}
        type={shown ? 'text' : 'password'}
        // Leave room for the toggle so a long value never runs underneath it.
        className={`pr-9 ${className}`}
        aria-describedby={id}
        {...props}
      />
      <button
        type="button" // never submit the form this sits in
        onClick={() => setShown((v) => !v)}
        aria-label={shown ? 'Hide password' : 'Show password'}
        aria-pressed={shown}
        data-tip={shown ? 'Hide password' : 'Show password'}
        className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-lg text-fg-subtle transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <EyeIcon off={shown} />
      </button>
      <span id={id} className="sr-only">
        {shown ? 'Password is visible' : 'Password is hidden'}
      </span>
    </div>
  );
});

/** Eye / eye-with-slash. `off` shows the struck-through eye (i.e. click to hide). */
function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="m3 3 18 18" />}
    </svg>
  );
}

/**
 * The app's panel surface. Everything visual about it lives in the `.card`
 * class in globals.css — radius, hairline, gradient, layered shadow — so that
 * "what a card looks like" is one edit, not fourteen.
 *
 * `interactive` adds the hover lift, and is opt-in rather than automatic: a
 * card that lifts under the cursor is promising that clicking it does
 * something, and a card that merely contains a link is not that.
 */
export function Card({
  className = '',
  interactive = false,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={`card bg-surface ${interactive ? 'card-interactive' : ''} ${className}`}
      {...props}
    />
  );
}

/**
 * A card's title row, ruled off from the body.
 *
 * It reaches past the card's padding to the edges, which it can only do if it
 * knows that padding — hence `pad`, which must match the card's own. The
 * default is `p-5`.
 */
export function CardHead({
  className = '',
  pad = '1.25rem',
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { pad?: string }) {
  return (
    <div
      className={`card-head flex items-center justify-between gap-2 ${className}`}
      style={{ ['--card-pad' as string]: pad }}
      {...props}
    />
  );
}

/** Centered modal dialog. Closes on Escape or backdrop click. */
export function Modal({
  open, title, onClose, children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;
  // Portal to <body>: `position: fixed` is NOT viewport-relative when any
  // ancestor has a transform, filter, or backdrop-filter — those create a new
  // containing block. The device card uses backdrop-blur, so a modal rendered
  // inside it was "fixed" to a 288px card and squashed to 254px wide.
  return createPortal(
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div role="dialog" aria-modal="true" aria-label={title}
        className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-surface shadow-lg">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="font-semibold text-fg">{title}</h2>
          <button onClick={onClose} aria-label="Close"
            className="rounded-md px-1.5 text-fg-subtle hover:bg-surface-2 hover:text-fg">✕</button>
        </div>
        <div className="max-h-[80vh] overflow-y-auto p-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function Badge({ children, tone = 'slate' }: { children: React.ReactNode; tone?: string }) {
  const tones: Record<string, string> = {
    green: 'bg-success/10 text-success ring-1 ring-success/20',
    amber: 'bg-warning/10 text-warning ring-1 ring-warning/20',
    red: 'bg-danger/10 text-danger ring-1 ring-danger/20',
    brand: 'bg-brand/10 text-brand ring-1 ring-brand/20',
    slate: 'bg-surface-2 text-fg-muted ring-1 ring-border',
  };
  return (
    <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium ${tones[tone] ?? tones.slate}`}>
      {children}
    </span>
  );
}
