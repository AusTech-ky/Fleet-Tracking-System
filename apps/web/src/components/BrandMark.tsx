/**
 * The product mark: a map pin, white on a rounded blue tile.
 *
 * One definition, because this used to be drawn inline in three page headers
 * (with a chevron), as a bare blue square in two more, and a third way again
 * in the two icon.svg files — so "change the logo" meant finding five places
 * and getting the same shape out of each.
 *
 * The pin is a single path with an even-odd fill, so the hole is genuinely a
 * hole rather than a disc painted in the tile colour. That matters: the mark
 * is used on the tile here, but a punched hole stays correct if it is ever
 * placed on a photo, a dark header, or a non-brand background.
 */
export const PIN_PATH =
  'M12 2.5c-3.87 0-7 3.13-7 7 0 4.97 5.86 11.26 6.52 11.95a.66.66 0 0 0 .96 0' +
  'C13.14 20.76 19 14.47 19 9.5c0-3.87-3.13-7-7-7Z' +
  'M12 12.5a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z';

/** Just the pin, inheriting `currentColor`. */
export function BrandPin({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden className={className}>
      <path fillRule="evenodd" clipRule="evenodd" d={PIN_PATH} />
    </svg>
  );
}

/**
 * The pin on its tile. `size` is the tile's edge; the corner radius and glyph
 * scale with it, so the mark keeps its proportions at every size it is used
 * rather than looking cramped when small and sparse when large.
 */
export function BrandMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <div
      className={`grid shrink-0 place-items-center bg-brand text-brand-fg ${className}`}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.28) }}
    >
      <BrandPin size={Math.round(size * 0.58)} />
    </div>
  );
}

/**
 * The mark plus the wordmark, as used in every page header.
 *
 * `whitespace-nowrap` is the point: "Swift Tracker" is two words, and in a
 * header that runs out of room on a phone it was breaking across two lines and
 * doubling the height of the bar. The name is a unit; let something else wrap.
 *
 * `crumb` is the page name after it ("Overview", "Reports"). It is hidden on
 * the narrowest screens — the heading of the page itself already says where
 * you are, and at that width the room is better spent on the controls.
 */
export function BrandLockup({ crumb, size = 28 }: { crumb?: string; size?: number }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <BrandMark size={size} />
      {/*
        * 450, not 500: Geist is a variable font, so the weight axis is
        * continuous and the wordmark can sit half a step below the UI's
        * medium rather than jumping to regular, which left it looking thin
        * against the mark beside it.
        *
        * `text-fg/85` rather than a new token — the wordmark is the one place
        * that wants a softened ink, and at 85% it tracks whatever `--fg` is in
        * either theme instead of pinning a grey that only works in light.
        */}
      <span className="whitespace-nowrap font-[450] tracking-tight text-fg/85">Swift Tracker</span>
      {crumb && <span className="hidden whitespace-nowrap text-fg-muted sm:inline">/ {crumb}</span>}
    </div>
  );
}
