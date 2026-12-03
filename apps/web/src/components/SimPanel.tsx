'use client';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { Button, Input, Modal } from './ui';
import { iccidError, msisdnError, stripSim, formatIccid } from '@/lib/sim';
import type { Device } from '@/lib/types';

/**
 * Which SIM is in this tracker.
 *
 * Carrier portals index SIMs by ICCID and record nothing about the device the
 * SIM ended up in — so without this, answering "which SIM is in that tracker?"
 * means powering units up one at a time and watching the portal. Recording it
 * against the device turns that into a lookup.
 */
export function SimPanel({
  device, open, onClose, onSaved,
}: {
  device: Device;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [iccid, setIccid] = useState('');
  const [msisdn, setMsisdn] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Re-seed from the device each time it opens, so a cancelled edit is
  // genuinely discarded rather than lingering in state.
  useEffect(() => {
    if (open) {
      setIccid(device.iccid ?? '');
      setMsisdn(device.msisdn ?? '');
      setError(null);
      setSaving(false);
    }
  }, [open, device.iccid, device.msisdn]);

  const iccidMsg = iccidError(iccid);
  const msisdnMsg = msisdnError(msisdn);
  const dirty = stripSim(iccid) !== (device.iccid ?? '') || stripSim(msisdn) !== (device.msisdn ?? '');
  const canSave = !iccidMsg && !msisdnMsg && dirty && !saving;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      // Empty string clears the field server-side; null would mean the same,
      // but '' is what an emptied input naturally produces.
      await api.setDeviceSim(device.id, { iccid: stripSim(iccid), msisdn: stripSim(msisdn) });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the SIM details');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} title="SIM details" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-3">
        <p className="text-[11px] text-fg-subtle">
          For {device.name?.trim() || device.model} · <span className="font-mono">{device.imei}</span>
        </p>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-fg-muted">ICCID</span>
          <Input
            autoFocus
            inputMode="numeric"
            placeholder="8944 4744 0001 1160 702"
            value={iccid}
            onChange={(e) => setIccid(e.target.value)}
            aria-invalid={!!iccidMsg}
            className={`font-mono ${iccidMsg ? 'border-danger focus:border-danger focus:ring-danger/30' : ''}`}
          />
          {iccidMsg
            ? <span className="text-xs text-danger">{iccidMsg}</span>
            : <span className="text-xs text-fg-subtle">Match this against the SIM list in your carrier portal.</span>}
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-fg-muted">Phone number (MSISDN)</span>
          <Input
            inputMode="tel"
            placeholder="+49 152 9966 7156"
            value={msisdn}
            onChange={(e) => setMsisdn(e.target.value)}
            aria-invalid={!!msisdnMsg}
            className={`font-mono ${msisdnMsg ? 'border-danger focus:border-danger focus:ring-danger/30' : ''}`}
          />
          {msisdnMsg
            ? <span className="text-xs text-danger">{msisdnMsg}</span>
            : <span className="text-xs text-fg-subtle">Used to send this tracker SMS commands.</span>}
        </label>

        {device.iccid && (
          <p className="rounded-lg bg-surface-2 px-3 py-2 text-[11px] text-fg-subtle">
            Currently <span className="font-mono text-fg-muted">{formatIccid(device.iccid)}</span>.
            Clear a field to forget it — moving a SIM to another tracker means clearing it here first.
          </p>
        )}

        {error && <p className="text-xs text-danger">{error}</p>}

        <div className="mt-1 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!canSave}>{saving ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  );
}
