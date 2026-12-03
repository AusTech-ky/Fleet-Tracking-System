'use client';
import { useEffect, useState } from 'react';
import { Button, Input, Modal } from './ui';
import type { Device } from '@/lib/types';

export interface HistoryRange {
  deviceId: string;
  from: string; // ISO
  to: string;   // ISO
  label: string;
}

type PresetId = 'hour' | 'six' | 'day' | 'today' | 'yesterday' | 'week' | 'custom';

const PRESETS: { id: PresetId; label: string }[] = [
  { id: 'hour', label: 'Last hour' },
  { id: 'six', label: 'Last 6 hours' },
  { id: 'day', label: 'Last 24 hours' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'week', label: 'Last 7 days' },
  { id: 'custom', label: 'Custom range' },
];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Resolve a preset to an absolute window, in the viewer's own timezone. */
function resolve(id: Exclude<PresetId, 'custom'>, now = new Date()): { from: Date; to: Date } {
  const h = 3600_000;
  switch (id) {
    case 'hour': return { from: new Date(now.getTime() - h), to: now };
    case 'six': return { from: new Date(now.getTime() - 6 * h), to: now };
    case 'day': return { from: new Date(now.getTime() - 24 * h), to: now };
    case 'today': return { from: startOfDay(now), to: now };
    case 'yesterday': {
      const start = startOfDay(now);
      return { from: new Date(start.getTime() - 24 * h), to: start };
    }
    case 'week': return { from: new Date(now.getTime() - 7 * 24 * h), to: now };
  }
}

/**
 * `datetime-local` wants "YYYY-MM-DDTHH:mm" in LOCAL time. Using toISOString()
 * here would silently shift the field by the UTC offset, so build it by parts.
 */
function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/**
 * Choose which slice of a vehicle's history to draw on the map.
 *
 * History is no longer fetched just because a device was selected: drawing a
 * day's track and zooming out to fit it is the wrong response to "where is this
 * van right now?". It is now an explicit request, with an explicit period.
 */
export function HistoryDialog({
  device, open, onClose, onApply,
}: {
  device: Device | null;
  open: boolean;
  onClose: () => void;
  onApply: (range: HistoryRange) => void;
}) {
  const [preset, setPreset] = useState<PresetId>('day');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  useEffect(() => {
    if (open) {
      setPreset('day');
      const now = new Date();
      // Seed the custom fields with the last 24h so switching to Custom starts
      // from something sensible rather than two empty boxes.
      setFrom(toLocalInput(new Date(now.getTime() - 24 * 3600_000)));
      setTo(toLocalInput(now));
    }
  }, [open]);

  if (!device) return null;

  const customFrom = from ? new Date(from) : null;
  const customTo = to ? new Date(to) : null;
  const customError =
    preset !== 'custom' ? null
    : !customFrom || !customTo || Number.isNaN(+customFrom) || Number.isNaN(+customTo) ? 'Pick both a start and an end.'
    : +customFrom >= +customTo ? 'The start must be before the end.'
    : +customTo - +customFrom > 31 * 24 * 3600_000 ? 'Pick a range of 31 days or less.'
    : null;

  function apply(e: React.FormEvent) {
    e.preventDefault();
    if (customError || !device) return;
    if (preset === 'custom') {
      onApply({
        deviceId: device.id,
        from: customFrom!.toISOString(),
        to: customTo!.toISOString(),
        label: `${customFrom!.toLocaleString()} → ${customTo!.toLocaleString()}`,
      });
    } else {
      const { from: f, to: t } = resolve(preset);
      onApply({
        deviceId: device.id,
        from: f.toISOString(),
        to: t.toISOString(),
        label: PRESETS.find((p) => p.id === preset)!.label,
      });
    }
    onClose();
  }

  return (
    <Modal open={open} title="View history" onClose={onClose}>
      <form onSubmit={apply} className="flex flex-col gap-3">
        <p className="text-[11px] text-fg-subtle">
          For {device.name?.trim() || device.model} · <span className="font-mono">{device.imei}</span>
        </p>

        <div className="grid grid-cols-2 gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              aria-pressed={preset === p.id}
              className={`rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                preset === p.id
                  ? 'border-brand bg-brand/10 font-medium text-brand'
                  : 'border-border text-fg hover:bg-surface-2'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {preset === 'custom' && (
          <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-fg-muted">From</span>
              <Input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-fg-muted">To</span>
              <Input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
            <p className="text-[11px] text-fg-subtle">Times are in your local timezone.</p>
          </div>
        )}

        {customError && <p className="text-xs text-danger">{customError}</p>}

        <div className="mt-1 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!!customError}>Show history</Button>
        </div>
      </form>
    </Modal>
  );
}
