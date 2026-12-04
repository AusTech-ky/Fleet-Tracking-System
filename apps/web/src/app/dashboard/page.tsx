'use client';
import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Card, CardHead } from '@/components/ui';
import { ThemeToggle } from '@/components/ThemeToggle';
import { AssetGlyph } from '@/components/AssetTypePicker';
import { ASSET_LABEL, type AssetType } from '@/lib/asset-icons';
import { motionState, MOTION_HEX, MOTION_LABEL, type MotionState } from '@/lib/motion';
import { useInactiveAfterSec } from '@/lib/fleet-settings';
import { relativeTime } from '@/lib/format';
import type { Position } from '@/lib/types';
import { BrandLockup } from '@/components/BrandMark';
import { IconFleet, MotionIcon } from '@/components/motion-icons';
import { SectionHeading, IconTrend, IconBell, IconPie, IconWarning } from '@/components/SectionHeading';
import { ProfileMenu } from '@/components/ProfileMenu';
import { BottomNav, BottomNavSpacer } from '@/components/BottomNav';

const isoDay = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

export default function OverviewPage() {
  const { ready, isAuthed } = useAuth();
  const router = useRouter();
  useEffect(() => { if (ready && !isAuthed) router.replace('/login'); }, [ready, isAuthed, router]);

  const devicesQuery = useQuery({ queryKey: ['devices'], queryFn: api.listDevices, enabled: isAuthed });
  const departmentsQuery = useQuery({ queryKey: ['departments'], queryFn: api.listDepartments, enabled: isAuthed, retry: false });
  const alertsQuery = useQuery({ queryKey: ['alerts', 'overview'], queryFn: () => api.listAlerts(undefined, 200), enabled: isAuthed });

  const devices = useMemo(() => devicesQuery.data ?? [], [devicesQuery.data]);

  // Latest position per device → live status snapshot.
  const positionsQuery = useQuery({
    queryKey: ['overview-positions', devices.map((d) => d.id).join(',')],
    enabled: isAuthed && devices.length > 0,
    queryFn: async () => {
      const list = await Promise.all(devices.map((d) => api.latest(d.id).then((p) => [d.id, p] as const).catch(() => [d.id, null] as const)));
      const map: Record<string, Position> = {};
      for (const [id, p] of list) if (p) map[id] = p;
      return map;
    },
  });
  const positions = positionsQuery.data ?? {};

  // Fleet activity over the last 7 days (distance / trips / overspeed).
  const fleetQuery = useQuery({
    queryKey: ['overview-fleet'],
    enabled: isAuthed,
    queryFn: () => api.report({ type: 'fleet', from: `${isoDay(-7)}T00:00:00Z`, to: `${isoDay(0)}T23:59:59Z` }),
  });

  // --- derived metrics --------------------------------------------------
  const now = Date.now();
  const inactiveAfterSec = useInactiveAfterSec();
  const statusCounts = useMemo(() => {
    const c: Record<MotionState, number> = { moving: 0, stopped: 0, parked: 0, inactive: 0 };
    for (const d of devices) c[motionState(d, positions[d.id], now, inactiveAfterSec)]++;
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devices, positions, inactiveAfterSec]);

  const assetCounts = useMemo(() => {
    const c = new Map<AssetType, number>();
    for (const d of devices) c.set(d.assetType, (c.get(d.assetType) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [devices]);

  const alerts24h = useMemo(() => {
    const since = new Date(now - 24 * 3600_000).toISOString();
    const recent = (alertsQuery.data ?? []).filter((a) => a.ts >= since);
    const byType = new Map<string, number>();
    for (const a of recent) byType.set(a.type, (byType.get(a.type) ?? 0) + 1);
    return { total: recent.length, byType: [...byType.entries()].sort((a, b) => b[1] - a[1]) };
  }, [alertsQuery.data, now]);

  const movingSpeeds = devices
    .map((d) => positions[d.id])
    .filter((p): p is Position => !!p && p.speedKph > 0);
  const avgMovingSpeed = movingSpeeds.length
    ? Math.round(movingSpeeds.reduce((s, p) => s + p.speedKph, 0) / movingSpeeds.length)
    : 0;

  // Vehicles that need a look: inactive, or reporting but with no fix in a while.
  const needsAttention = devices
    .map((d) => ({ d, pos: positions[d.id], state: motionState(d, positions[d.id], now, inactiveAfterSec) }))
    .filter((x) => x.state === 'inactive')
    .sort((a, b) => (a.pos?.ts ?? '').localeCompare(b.pos?.ts ?? ''));

  const fleet = fleetQuery.data?.summary as { totalDistanceKm?: number; totalOverspeed?: number } | undefined;
  const totalTrips = (fleetQuery.data?.rows ?? []).reduce((s, r) => s + (Number(r.trips) || 0), 0);

  const total = devices.length;
  const loading = devicesQuery.isLoading || positionsQuery.isLoading;

  if (!ready) return null;

  return (
    <main className="min-h-full bg-bg">
      <header className="flex items-center justify-between border-b border-border bg-surface px-4 py-2.5">
        <BrandLockup size={28} />
        <div className="flex shrink-0 items-center gap-1.5 text-sm sm:gap-2">
          <Link href="/tracking" className="hidden whitespace-nowrap rounded-lg px-2.5 py-1.5 text-fg-muted hover:bg-surface-2 hover:text-fg md:block">Live tracking</Link>
          <Link href="/reports" className="hidden whitespace-nowrap rounded-lg px-2.5 py-1.5 text-fg-muted hover:bg-surface-2 hover:text-fg md:block">Reports</Link>
          <ThemeToggle />
          <ProfileMenu />
        </div>
      </header>

      <div className="mx-auto flex max-w-6xl flex-col gap-4 p-4">
        {/*
          * Live status — the four states, clickable through to the filtered map.
          *
          * No visible heading: the tiles are the first thing on the page and
          * each one names itself, so a line reading "Fleet status — now" above
          * them was labelling what the reader had already read. The label stays
          * for assistive tech, which does not get the layout as a cue.
          */}
        <section aria-label="Fleet status, now">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <StatTile label="Devices" value={total} icon={<IconFleet />} />
            {(['moving', 'stopped', 'parked', 'inactive'] as const).map((s) => (
              <Link key={s} href={`/tracking?status=${s}`} className="block rounded-[0.875rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40">
                <StatTile
                  clickable
                  label={MOTION_LABEL[s]}
                  value={statusCounts[s]}
                  tint={MOTION_HEX[s]}
                  icon={<MotionIcon state={s} />}
                  sub={total ? `${Math.round((statusCounts[s] / total) * 100)}%` : undefined}
                />
              </Link>
            ))}
          </div>
        </section>

        <div className="grid gap-4 lg:grid-cols-3">
          {/* Activity, last 7 days */}
          <Card className="p-5">
            <CardHead>
              <SectionHeading as="h2" icon={<IconTrend />}>Activity · last 7 days</SectionHeading>
            </CardHead>
            {fleetQuery.isLoading ? <Skeleton rows={3} /> : (
              <dl className="flex flex-col divide-y divide-border/60">
                <Metric label="Distance travelled" value={`${fleet?.totalDistanceKm ?? 0} km`} />
                <Metric label="Trips" value={String(totalTrips)} />
                <Metric label="Overspeed events" value={String(fleet?.totalOverspeed ?? 0)} accent={(fleet?.totalOverspeed ?? 0) > 0} />
                <Metric label="Avg speed (moving now)" value={`${avgMovingSpeed} km/h`} />
              </dl>
            )}
          </Card>

          {/* Alerts, last 24h */}
          <Card className="p-5">
            <CardHead>
              <SectionHeading as="h2" icon={<IconBell />}>Alerts · last 24h</SectionHeading>
              <Pill tone={alerts24h.total ? 'danger' : 'neutral'}>{alerts24h.total}</Pill>
            </CardHead>
            {alertsQuery.isLoading ? <Skeleton rows={3} /> : alerts24h.byType.length === 0 ? (
              <p className="text-sm text-fg-subtle">No alerts in the last 24 hours.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border/60 text-sm">
                {alerts24h.byType.map(([type, n]) => (
                  <li key={type} className="flex items-center justify-between py-2 first:pt-0 last:pb-0">
                    <span className="capitalize text-fg-subtle">{type.replace(/_/g, ' ')}</span>
                    <span className="font-medium tabular-nums text-fg">{n}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Fleet composition by asset type */}
          <Card className="p-5">
            <CardHead>
              <SectionHeading as="h2" icon={<IconPie />}>Fleet composition</SectionHeading>
            </CardHead>
            {loading ? <Skeleton rows={3} /> : (
              <ul className="flex flex-col divide-y divide-border/60 text-sm">
                {assetCounts.map(([t, n]) => (
                  <li key={t} className="flex items-center gap-2.5 py-2 first:pt-0">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand/10 text-brand ring-1 ring-inset ring-brand/15"><AssetGlyph type={t} size={14} /></span>
                    <span className="text-fg-subtle">{ASSET_LABEL[t]}</span>
                    <span className="ml-auto font-medium tabular-nums text-fg">{n}</span>
                  </li>
                ))}
                <li className="flex items-center justify-between pt-2 text-xs text-fg-subtle">
                  <span>Groups</span><span className="tabular-nums">{departmentsQuery.data?.length ?? 0}</span>
                </li>
              </ul>
            )}
          </Card>
        </div>

        {/* Needs attention */}
        <Card className="p-5">
          <CardHead>
            <SectionHeading as="h2" icon={<IconWarning />}>Needs attention · inactive devices</SectionHeading>
            <Pill tone="neutral">{needsAttention.length}</Pill>
          </CardHead>
          {loading ? <Skeleton rows={3} /> : needsAttention.length === 0 ? (
            <p className="text-sm text-fg-subtle">Every device is reporting. Nothing needs attention.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border/60">
              {needsAttention.slice(0, 12).map(({ d, pos }) => (
                <li key={d.id} className="flex items-center gap-3 py-2.5 first:pt-0 text-sm">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand/10 text-brand ring-1 ring-inset ring-brand/15"><AssetGlyph type={d.assetType} size={13} /></span>
                  <Link href={`/tracking?device=${d.id}`} className="truncate font-medium text-fg hover:underline">{d.name?.trim() || d.model}</Link>
                  <span className="truncate font-mono text-xs text-fg-subtle">{d.imei}</span>
                  <span className="ml-auto shrink-0 text-xs text-fg-subtle">
                    {pos ? `last fix ${relativeTime(pos.ts)}` : 'never reported'}
                  </span>
                </li>
              ))}
              {needsAttention.length > 12 && (
                <li className="py-2 text-xs text-fg-subtle">+ {needsAttention.length - 12} more</li>
              )}
            </ul>
          )}
        </Card>
        <BottomNavSpacer />
      </div>
      <BottomNav active="dashboard" />
    </main>
  );
}

/**
 * One figure, with the glyph for what it counts.
 *
 * The icon badge replaced a 10px colour dot. The dot only worked if you had
 * already learnt the colour code, and red-against-green is the commonest
 * colour-vision confusion there is — the two states an operator most needs to
 * tell apart. The glyph says it outright; `tint` keeps the colour as a second,
 * redundant channel rather than the only one.
 */
function StatTile({ label, value, tint, sub, icon, clickable }: {
  label: string; value: number; tint?: string; sub?: string; icon?: React.ReactNode; clickable?: boolean;
}) {
  return (
    <Card
      interactive={clickable}
      className={`flex h-full items-center gap-3.5 p-4 ${clickable ? 'hover:border-brand/40' : ''}`}
    >
      <span
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ring-1 ring-inset ${
          tint ? '' : 'bg-brand/10 text-brand ring-brand/20'
        }`}
        // The state colour at 17% behind the glyph and 35% as a hairline ring.
        // The ring is what makes the slate-grey "inactive" badge visible on a
        // dark surface at all — a 17% grey wash on near-black is nothing, and
        // without it that one tile looked like it had lost its badge. A tile
        // with no state of its own takes the brand tint instead, so every
        // badge is still the same object.
        style={tint ? { color: tint, background: `${tint}2b`, '--tw-ring-color': `${tint}59` } as React.CSSProperties : undefined}
      >
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="truncate text-[11px] font-medium uppercase tracking-wide text-fg-subtle">{label}</div>
        <div className="text-[1.375rem] font-medium leading-none tracking-tight tabular-nums text-fg">{value}</div>
        {sub && <div className="mt-0.5 text-xs text-fg-subtle">{sub} of fleet</div>}
      </div>
    </Card>
  );
}

function Metric({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2 first:pt-0 last:pb-0">
      <dt className="text-sm text-fg-subtle">{label}</dt>
      <dd className={`text-base font-medium leading-tight tracking-tight tabular-nums ${accent ? 'text-danger' : 'text-fg'}`}>{value}</dd>
    </div>
  );
}

/**
 * The count that sits in a card's header.
 *
 * `ring-inset` rather than a border: the ring is drawn inside the box, so a
 * pill with a ring is exactly as tall as one without, and a row of them does
 * not shift by a pixel when one gains a tone.
 */
function Pill({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'danger' }) {
  const tones = {
    neutral: 'bg-surface-2 text-fg-muted ring-border/70',
    danger: 'bg-danger/10 text-danger ring-danger/20',
  } as const;
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ring-1 ring-inset ${tones[tone]}`}>
      {children}
    </span>
  );
}

function Skeleton({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-2" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="h-5 animate-pulse rounded bg-surface-2" />)}
    </div>
  );
}
