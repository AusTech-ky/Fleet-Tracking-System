'use client';
import { useEffect, useState } from 'react';
import { Button, Input, Modal } from './ui';
import { AssetTypePicker } from './AssetTypePicker';
import type { AssetType } from '@/lib/asset-icons';
import type { Department } from '@/lib/types';
import { iccidError, msisdnError, stripSim } from '@/lib/sim';

const IMEI_RE = /^\d{15}$/;

/**
 * Provision a tracker. The IMEI is the device's identity — ingestion only
 * accepts trackers whose IMEI has been registered here, so this must happen
 * before the device is powered on.
 */
export function AddDeviceDialog({
  open, departments, onClose, onCreate,
}: {
  open: boolean;
  departments: Department[];
  onClose: () => void;
  onCreate: (input: {
    imei: string; model: string; name: string | null; departmentId: string | null;
    assetType: AssetType; iccid: string | null; msisdn: string | null;
  }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [imei, setImei] = useState('');
  const [model, setModel] = useState('FTC927');
  const [departmentId, setDepartmentId] = useState('');
  const [assetType, setAssetType] = useState<AssetType>('car');
  const [iccid, setIccid] = useState('');
  const [msisdn, setMsisdn] = useState('');
  const [simOpen, setSimOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Reset each time the dialog is opened.
  useEffect(() => {
    if (open) {
      setName(''); setImei(''); setModel('FTC927'); setDepartmentId('');
      setIccid(''); setMsisdn(''); setSimOpen(false); setSaving(false);
    }
  }, [open]);

  const trimmedImei = imei.replace(/\s/g, '');
  const imeiValid = IMEI_RE.test(trimmedImei);
  const showImeiError = trimmedImei.length > 0 && !imeiValid;
  const iccidMsg = iccidError(iccid);
  const msisdnMsg = msisdnError(msisdn);
  const canSubmit = imeiValid && model.trim().length >= 2 && !iccidMsg && !msisdnMsg && !saving;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    try {
      await onCreate({
        imei: trimmedImei,
        model: model.trim(),
        name: name.trim() || null,
        departmentId: departmentId || null,
        assetType,
        iccid: stripSim(iccid) || null,
        msisdn: stripSim(msisdn) || null,
      });
      onClose(); // only closes if onCreate resolved (errors surface as a toast)
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} title="Add device" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-fg-muted">What are you tracking?</span>
          <AssetTypePicker value={assetType} onChange={setAssetType} />
          <span className="text-[11px] text-fg-subtle">Sets the icon shown on the map for this device.</span>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-fg-muted">Name <span className="font-normal text-fg-subtle">(optional)</span></span>
          <Input autoFocus placeholder="Delivery Van 1" value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-fg-muted">IMEI</span>
          <Input
            inputMode="numeric"
            placeholder="15 digits, printed on the tracker"
            value={imei}
            onChange={(e) => setImei(e.target.value)}
            aria-invalid={showImeiError}
            className={showImeiError ? 'border-danger focus:border-danger focus:ring-danger/30' : ''}
          />
          {showImeiError
            ? <span className="text-xs text-danger">IMEI must be exactly 15 digits ({trimmedImei.length} entered).</span>
            : <span className="text-xs text-fg-subtle">The tracker is rejected until its IMEI is registered here.</span>}
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-fg-muted">Model</span>
          <Input placeholder="FTC927" value={model} onChange={(e) => setModel(e.target.value)} />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-fg-muted">Group <span className="font-normal text-fg-subtle">(optional)</span></span>
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
          >
            <option value="">— none —</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>

        {/* Collapsed by default: the SIM is often fitted by someone else, and a
            tracker must be provisionable before its ICCID is to hand. */}
        <div className="rounded-lg border border-border">
          <button
            type="button"
            onClick={() => setSimOpen((o) => !o)}
            aria-expanded={simOpen}
            className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-fg-muted hover:text-fg"
          >
            <span>SIM details <span className="font-normal text-fg-subtle">(optional)</span></span>
            <span aria-hidden>{simOpen ? '−' : '+'}</span>
          </button>
          {simOpen && (
            <div className="flex flex-col gap-3 border-t border-border px-3 py-3">
              <p className="text-[11px] text-fg-subtle">
                Carrier portals list SIMs by ICCID and never record which tracker they
                went into. Noting it here is the only link between the two.
              </p>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-fg-muted">ICCID</span>
                <Input
                  inputMode="numeric"
                  placeholder="8944 4744 0001 1160 702"
                  value={iccid}
                  onChange={(e) => setIccid(e.target.value)}
                  aria-invalid={!!iccidMsg}
                  className={iccidMsg ? 'border-danger focus:border-danger focus:ring-danger/30' : ''}
                />
                {iccidMsg
                  ? <span className="text-xs text-danger">{iccidMsg}</span>
                  : <span className="text-xs text-fg-subtle">Printed on the SIM, or in your carrier portal.</span>}
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-fg-muted">Phone number (MSISDN)</span>
                <Input
                  inputMode="tel"
                  placeholder="+49 152 9966 7156"
                  value={msisdn}
                  onChange={(e) => setMsisdn(e.target.value)}
                  aria-invalid={!!msisdnMsg}
                  className={msisdnMsg ? 'border-danger focus:border-danger focus:ring-danger/30' : ''}
                />
                {msisdnMsg
                  ? <span className="text-xs text-danger">{msisdnMsg}</span>
                  : <span className="text-xs text-fg-subtle">Used to send the tracker SMS commands.</span>}
              </label>
            </div>
          )}
        </div>

        <div className="mt-1 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!canSubmit}>{saving ? 'Adding…' : 'Add device'}</Button>
        </div>
      </form>
    </Modal>
  );
}
