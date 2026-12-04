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
      <span className="shrink-0 text-fg-muted">{icon}</span>
      {children}
    </Tag>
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
