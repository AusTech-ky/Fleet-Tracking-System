'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

export interface NavItem {
  key: string;
  label: string;
  href?: string;
  onClick?: () => void;
  active?: boolean;
  badge?: number;
}

/**
 * The header's destinations as a menu, for screens too narrow to lay them out
 * as a row.
 *
 * `badge` rides on the trigger rather than on the Alerts row inside: an unread
 * count is useless behind a closed menu, and a phone header has no room for a
 * separate Alerts button beside this one.
 */
export function NavMenu({ items, badge = 0, onSignOut }: {
  items: NavItem[];
  badge?: number;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    // `pointerdown`, not `click`: a tap that lands on the map should close the
    // menu before the map acts on it, not after.
    const onDown = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const row = 'flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-surface-2';

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Menu"
        aria-expanded={open}
        aria-haspopup="menu"
        className={`relative grid h-9 w-9 place-items-center rounded-lg text-fg-muted hover:bg-surface-2 hover:text-fg ${open ? 'bg-surface-2 text-fg' : ''}`}
      >
        <span aria-hidden className="text-lg leading-none">⋯</span>
        {badge > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-danger px-1 text-[10px] font-semibold leading-4 text-white">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-40 mt-1.5 w-52 overflow-hidden rounded-xl border border-border bg-surface shadow-lg"
        >
          {items.map((it) =>
            it.href ? (
              <Link key={it.key} href={it.href} role="menuitem" className={`${row} text-fg`} onClick={() => setOpen(false)}>
                {it.label}
              </Link>
            ) : (
              <button
                key={it.key}
                role="menuitem"
                onClick={() => { it.onClick?.(); setOpen(false); }}
                className={`${row} ${it.active ? 'bg-surface-2 font-medium text-fg' : 'text-fg'}`}
              >
                {it.label}
                {!!it.badge && (
                  <span className="rounded-full bg-danger/10 px-1.5 py-0.5 text-xs font-medium text-danger">{it.badge}</span>
                )}
              </button>
            ),
          )}
          <button
            role="menuitem"
            onClick={() => { setOpen(false); onSignOut(); }}
            className={`${row} border-t border-border text-fg-muted`}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
