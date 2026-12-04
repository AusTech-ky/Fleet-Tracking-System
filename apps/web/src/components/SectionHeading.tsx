'use client';

/**
 * The small uppercase label at the top of a dashboard section.
 *
 * One component because the five of them were five copies of the same six
 * utility classes, and because an icon beside the words only helps if every
 * section has one — a half-iconed page reads as a mistake rather than a
 * system.
 *
 * The glyph is decorative: the words already say what the section is, so it
 * is `aria-hidden` and nothing is lost by not seeing it. What it buys is a
 * fixed point to scan for when the page is a column of similar-looking cards
 * on a phone.
 *
 * The heading takes the strongest foreground and the supporting text inside
 * each card the weakest, so the eye lands on the section before it lands on
 * any one row. It reads as a title rather than another faint label because of
 * the contrast step, not because it is larger — it is the smallest text on
 * the page. The icon stays a step back: a landmark, not a headline.
 */
export function SectionHeading({ icon, children, as: Tag = 'h3', className = '' }: {
  icon: React.ReactNode;
  children: React.ReactNode;
  as?: 'h2' | 'h3';
  className?: string;
}) {
  return (
    <Tag className={`flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-fg ${className}`}>
      <span className="shrink-0 text-brand">{icon}</span>
      {children}
    </Tag>
  );
}

/**
 * The title of a settings panel: sentence case, a size up, with the same
 * brand-coloured glyph.
 *
 * Deliberately NOT `SectionHeading`. A dashboard section is a label over a
 * grid of figures and earns a tiny uppercase tag; a settings panel is a title
 * with a paragraph of explanation under it, and shrinking that to an 11px
 * caption would have put the title below its own description in the reading
 * order. Same glyph treatment, same colour — different job, different size.
 */
export function PanelHeading({ icon, children, className = '' }: {
  icon: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <h2 className={`flex items-center gap-2 font-semibold text-fg ${className}`}>
      <span className="shrink-0 text-brand">{icon}</span>
      {children}
    </h2>
  );
}

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.9, // a touch heavier than the nav icons: at 14px, 1.7 disappears
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function Glyph({ size = 14, children }: { size?: number; children: React.ReactNode }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden {...stroke}>{children}</svg>;
}

/** Live snapshot — a pulse, for "now". */
export const IconPulse = ({ size }: { size?: number }) => (
  <Glyph size={size}><path d="M2.5 12h4l2.5-6 4.5 12 2.5-6h5.5" /></Glyph>
);
/** A span of days — a trend line over axes. */
export const IconTrend = ({ size }: { size?: number }) => (
  <Glyph size={size}><path d="M3.5 3.5v17h17" /><path d="M7 16l4-5 3.5 3L21 7" /></Glyph>
);
/** Alerts — the same bell as the bottom bar's tab, so they read as one thing. */
export const IconBell = ({ size }: { size?: number }) => (
  <Glyph size={size}>
    <path d="M18 8a6 6 0 1 0-12 0c0 6-2 7-2 7h16s-2-1-2-7Z" />
    <path d="M10.3 20a2 2 0 0 0 3.4 0" />
  </Glyph>
);
/** What the fleet is made of — parts of a whole. */
export const IconPie = ({ size }: { size?: number }) => (
  <Glyph size={size}><path d="M12 3a9 9 0 1 0 9 9h-9V3Z" /><path d="M14.5 2.6A9 9 0 0 1 21.4 9.5h-6.9V2.6Z" /></Glyph>
);
/** Needs attention. */
export const IconWarning = ({ size }: { size?: number }) => (
  <Glyph size={size}>
    <path d="M10.6 3.9 2.6 17.6A1.6 1.6 0 0 0 4 20h16a1.6 1.6 0 0 0 1.4-2.4L13.4 3.9a1.6 1.6 0 0 0-2.8 0Z" />
    <path d="M12 9.5v4M12 16.8h.01" />
  </Glyph>
);

/* ---- settings panels -------------------------------------------------- */

/** Plan and usage — a payment card. */
export const IconPlan = ({ size }: { size?: number }) => (
  <Glyph size={size}>
    <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
    <path d="M2.5 10h19" />
  </Glyph>
);
/** Security — a shield. */
export const IconShield = ({ size }: { size?: number }) => (
  <Glyph size={size}>
    <path d="M12 2.8 20 6v6c0 4.6-3.3 7.9-8 9.2C7.3 19.9 4 16.6 4 12V6l8-3.2Z" />
    <path d="m8.8 12 2.2 2.2 4.2-4.4" />
  </Glyph>
);
/** Departments — a root with two children, i.e. the tree the section edits. */
export const IconOrg = ({ size }: { size?: number }) => (
  <Glyph size={size}>
    <rect x="9" y="2.8" width="6" height="5" rx="1.3" />
    <rect x="2.5" y="16.2" width="6" height="5" rx="1.3" />
    <rect x="15.5" y="16.2" width="6" height="5" rx="1.3" />
    <path d="M12 7.8v4.4M5.5 16.2v-2.2a1.8 1.8 0 0 1 1.8-1.8h9.4a1.8 1.8 0 0 1 1.8 1.8v2.2" />
  </Glyph>
);
/** Team — two people, the nearer one whole. */
export const IconTeam = ({ size }: { size?: number }) => (
  <Glyph size={size}>
    <circle cx="9.5" cy="8" r="3.4" />
    <path d="M3 20.2c0-3.3 2.9-5.6 6.5-5.6s6.5 2.3 6.5 5.6" />
    <path d="M17 5.1a3.4 3.4 0 0 1 0 6.3M18.4 14.9c1.7.8 2.9 2.4 2.9 4.4" />
  </Glyph>
);
