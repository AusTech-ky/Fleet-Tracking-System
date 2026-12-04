'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { DESTINATIONS } from './nav-items';

/**
 * The account control: an avatar in the top-right that expands to who you are
 * and what you can do about it.
 *
 * It also carries the destinations that the phone's bottom bar has no room
 * for, under `md:hidden` — so a narrow screen can still reach Settings and
 * every page, while a wide one sees only the account items, its header row
 * already listing the rest.
 */
export function ProfileMenu({ size = 32 }: { size?: number }) {
  const { identity, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    // `pointerdown`: a tap meant to dismiss the menu should not also reach the
    // map underneath and move the camera.
    const onDown = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const email = identity?.email ?? '';
  const initial = (email.trim()[0] ?? '?').toUpperCase();
  const row = 'flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm text-fg hover:bg-surface-2';

  return (
    <div ref={box} className="relative shrink-0">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={email ? `Account — ${email}` : 'Account'}
        style={{ width: size, height: size }}
        className={`grid place-items-center rounded-full bg-brand font-semibold text-brand-fg ring-offset-2 ring-offset-surface transition-shadow hover:ring-2 hover:ring-brand/40 ${
          open ? 'ring-2 ring-brand/50' : ''
        }`}
      >
        <span aria-hidden style={{ fontSize: Math.round(size * 0.44) }}>{initial}</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-xl border border-border bg-surface shadow-lg"
        >
          <div className="border-b border-border px-3 py-2.5">
            <div className="truncate text-sm font-medium text-fg">{email || 'Signed in'}</div>
            {identity?.role && <div className="mt-0.5 text-xs capitalize text-fg-subtle">{identity.role}</div>}
          </div>

          {/* Everything the bottom bar left out — phones only. */}
          <div className="md:hidden">
            {DESTINATIONS.filter((d) => d.key !== 'alerts').map((d) => (
              <Link key={d.key} href={d.href} role="menuitem" className={row} onClick={() => setOpen(false)}>
                {d.label}
              </Link>
            ))}
          </div>

          <Link href="/settings" role="menuitem" className={row} onClick={() => setOpen(false)}>
            Settings
          </Link>
          <button
            role="menuitem"
            onClick={() => { setOpen(false); logout(); router.replace('/login'); }}
            className={`${row} border-t border-border text-fg-muted`}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
