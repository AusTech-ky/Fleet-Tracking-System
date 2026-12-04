'use client';
import { useEffect, useRef, useState } from 'react';
import { Badge } from './ui';
import { ReportingProfilePanel } from './ReportingProfilePanel';
import { ImmobilizerPanel } from './ImmobilizerPanel';
import { SimPanel } from './SimPanel';
import { AssetTypePicker, AssetGlyph } from './AssetTypePicker';
import { ASSET_LABEL, type AssetType } from '@/lib/asset-icons';
import { relativeTime, isStale, formatCoords, compass } from '@/lib/format';
import { formatIccid } from '@/lib/sim';
import type { Device, Position } from '@/lib/types';

const statusTone: Record<string, string> = {
  active: 'green', provisioned: 'amber', suspended: 'red', retired: 'slate',
};

/**
 * Detail card for the selected device: live telemetry, inline rename, and map
 * actions (centre / follow). Sits top-left over the map.
 */
export function DeviceDetail({
  device, position, groupName, following,
  onRename, onAssetType, onDeviceChanged, onViewHistory, onCenter, onToggleFollow, onClose,
}: {
  device: Device;
  position: Position | undefined;
  groupName: string | undefined;
  following: boolean;
  onRename: (name: string) => Promise<void>;
  onAssetType: (t: AssetType) => Promise<void>;
  onDeviceChanged: () => void;
  /** Open the period picker for this device's past track. */
  onViewHistory: () => void;
  onCenter: () => void;
  onToggleFollow: () => void;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [immobOpen, setImmobOpen] = useState(false);
  const [simOpen, setSimOpen] = useState(false);
  const [pickingIcon, setPickingIcon] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Re-render each second so "last seen" stays honest.
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { setEditing(false); }, [device.id]);

  async function commit() {
    const name = draft.trim();
    if (!name || name === (device.name ?? '')) { setEditing(false); return; }
    setSaving(true);
    try {
      await onRename(name);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  const stale = position ? isStale(position.ts) : false;

  return (
    <div className="pointer-events-auto max-h-[55vh] w-full overflow-y-auto rounded-xl border border-border bg-surface/95 shadow-lg backdrop-blur md:absolute md:left-2 md:top-2 md:z-10 md:max-h-none md:w-72 md:overflow-hidden">
      <div className="flex items-start gap-2 border-b border-border px-3 py-2.5">
        <div className="min-w-0 flex-1">
          {editing ? (
            <input
              ref={inputRef}
              autoFocus
              value={draft}
              disabled={saving}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void commit();
                if (e.key === 'Escape') setEditing(false);
              }}
              className="w-full rounded-md border border-brand bg-surface px-1.5 py-0.5 text-sm font-semibold text-fg outline-none"
            />
          ) : (
            <button
              onClick={() => { setDraft(device.name ?? ''); setEditing(true); }}
              data-tip="Rename device"
              aria-label="Rename device"
              className="group flex w-full items-center gap-1.5 rounded-md text-left hover:bg-surface-2"
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-2 text-fg-muted" data-tip={ASSET_LABEL[device.assetType ?? 'car']}>
                <AssetGlyph type={device.assetType ?? 'car'} size={14} />
              </span>
              <span className="truncate text-sm font-semibold text-fg">{device.name?.trim() || device.model}</span>
              {/* Always visible — a hover-only pencil is undiscoverable, and on
                  touch there is no hover at all. */}
              <span className="shrink-0 text-xs text-fg-subtle group-hover:text-fg" aria-hidden>✎</span>
              {!device.name?.trim() && (
                <span className="ml-auto shrink-0 rounded bg-brand/10 px-1.5 py-0.5 text-[10px] font-medium text-brand">name it</span>
              )}
            </button>
          )}
          <div className="mt-0.5 truncate font-mono text-[11px] text-fg-subtle">{device.model} · {device.imei}</div>
        </div>
        <button onClick={onClose} aria-label="Close" className="rounded-md px-1 text-fg-subtle hover:bg-surface-2 hover:text-fg">✕</button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
        <Badge tone={statusTone[device.status]}>{device.status}</Badge>
        {groupName && <Badge tone="brand">{groupName}</Badge>}
        {stale && <Badge tone="amber">stale</Badge>}
        <button
          onClick={() => setPickingIcon((p) => !p)}
          className="ml-auto text-[11px] text-fg-subtle hover:text-fg"
          aria-expanded={pickingIcon}
        >
          {pickingIcon ? 'done' : 'change icon'}
        </button>
      </div>
      {pickingIcon && (
        <div className="border-b border-border px-3 py-2">
          <AssetTypePicker size="sm" value={device.assetType ?? 'car'}
            onChange={(t) => { void onAssetType(t); setPickingIcon(false); }} />
        </div>
      )}

      {position ? (
        <>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 px-3 py-2.5 text-xs">
            <Stat label="Speed" value={`${position.speedKph} km/h`} accent={position.speedKph > 0} />
            <Stat label="Ignition" value={position.ignition ? 'On' : 'Off'} accent={!!position.ignition} />
            <Stat label="Heading" value={`${compass(position.heading)} · ${Math.round(position.heading)}°`} />
            <Stat label="Satellites" value={String(position.satellites)} />
          </dl>
          <div className="border-t border-border px-3 py-2 text-[11px] text-fg-muted">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono">{formatCoords(position.latitude, position.longitude)}</span>
              <span className={stale ? 'text-warning' : ''}>{relativeTime(position.ts)}</span>
            </div>
          </div>
        </>
      ) : (
        <NoPositionYet device={device} onOpenSim={() => setSimOpen(true)} />
      )}

      <button
        onClick={() => setSimOpen(true)}
        className="flex w-full items-center justify-between gap-2 border-t border-border px-3 py-2 text-left text-[11px] hover:bg-surface-2"
      >
        <span className="shrink-0 text-fg-subtle">SIM</span>
        {device.iccid || device.msisdn ? (
          <span className="min-w-0 truncate text-right font-mono text-fg-muted">
            {device.msisdn ?? formatIccid(device.iccid!)}
          </span>
        ) : (
          <span className="text-fg-subtle">not recorded · add</span>
        )}
      </button>

      <div className="flex gap-1.5 border-t border-border p-2">
        <button
          onClick={() => setConfigOpen(true)}
          data-tip="Reporting settings — how often this tracker sends its position"
          aria-label="Reporting settings"
          className="rounded-lg border border-border px-2 py-1.5 text-xs text-fg hover:bg-surface-2"
        >
          ⚙
        </button>
        <button
          onClick={onViewHistory}
          data-tip="History — draw this vehicle's past track for a period you choose"
          aria-label="View history"
          className="rounded-lg border border-border px-2 py-1.5 text-xs text-fg hover:bg-surface-2"
        >
          🕘
        </button>
        <button
          onClick={() => setImmobOpen(true)}
          data-tip="Immobilizer — remotely cut or restore the engine"
          aria-label="Immobilizer"
          className="rounded-lg border border-border px-2 py-1.5 text-xs text-fg hover:border-danger/50 hover:bg-danger/10 hover:text-danger"
        >
          ⛔
        </button>
        <button
          onClick={onCenter}
          disabled={!position}
          className="flex-1 rounded-lg border border-border px-2 py-1.5 text-xs font-medium text-fg hover:bg-surface-2 disabled:opacity-40"
        >
          Centre
        </button>
        <button
          onClick={onToggleFollow}
          disabled={!position}
          aria-pressed={following}
          className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 ${
            following ? 'bg-brand text-brand-fg' : 'border border-border text-fg hover:bg-surface-2'
          }`}
        >
          {following ? 'Following' : 'Follow'}
        </button>
      </div>

      <ReportingProfilePanel device={device} open={configOpen} onClose={() => setConfigOpen(false)} />
      <ImmobilizerPanel device={device} position={position} open={immobOpen} onClose={() => setImmobOpen(false)} />
      <SimPanel device={device} open={simOpen} onClose={() => setSimOpen(false)} onSaved={onDeviceChanged} />
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-wide text-fg-subtle">{label}</dt>
      <dd className={`font-medium ${accent ? 'text-success' : 'text-fg'}`}>{value}</dd>
    </div>
  );
}

/**
 * What to say when a device has sent no position yet.
 *
 * "Waiting for the first position" is true but useless: it looks identical
 * whether the tracker has never reached the server or is sitting connected
 * without a GPS fix — two completely different things to go and fix. Presence
 * from the ingestion tier lets us say which, so nobody has to read logs.
 */
function NoPositionYet({ device, onOpenSim }: { device: Device; onOpenSim: () => void }) {
  const connectedSince = device.connectedSince;
  if (connectedSince) {
    return (
      <div className="px-3 py-3 text-center">
        <p className="flex items-center justify-center gap-1.5 text-xs font-medium text-success">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-success" />
          Connected · waiting for GPS fix
        </p>
        <p className="mt-1 text-[11px] text-fg-subtle">
          Online {relativeTime(connectedSince)}. Needs clear sky view — a first fix can take
          several minutes.
        </p>
      </div>
    );
  }
  if (connectedSince === null) {
    return (
      <div className="px-3 py-3 text-center">
        <p className="text-xs font-medium text-warning">Not connected</p>
        <p className="mt-1 text-[11px] text-fg-subtle">
          The tracker has not reached the server. Check the SIM/APN, server address and port,
          then power-cycle it.
        </p>
        {/* The SIM is the usual culprit, and checking it with the carrier needs
            the ICCID — so offer it right where the problem is reported. */}
        {device.msisdn || device.iccid ? (
          <p className="mt-1.5 font-mono text-[11px] text-fg-muted">
            SIM {device.msisdn ?? formatIccid(device.iccid!)}
          </p>
        ) : (
          <button onClick={onOpenSim} className="mt-1.5 text-[11px] font-medium text-brand hover:underline">
            Record this tracker&rsquo;s SIM
          </button>
        )}
      </div>
    );
  }
  // Presence unknown (e.g. Redis unavailable) — don't assert either way.
  return <p className="px-3 py-4 text-center text-xs text-fg-muted">Waiting for the first position…</p>;
}
