'use client';
import { useEffect, useState } from 'react';
import { Button, Input, Modal, Field, Select } from './ui';
import { AssetTypePicker } from './AssetTypePicker';
import { iccidError, msisdnError, stripSim } from '@/lib/sim';
import type { AssetType, Department, Device } from '@/lib/types';

const IMEI_RE = /^\d{15}$/;

/** Only send what actually changed, so an unedited field is never rewritten. */
export interface DeviceEdit {
  imei?: string;
  model?: string;
  name?: string | null;
  assetType?: AssetType;
  departmentId?: string | null;
  iccid?: string | null;
  msisdn?: string | null;
}

/**
 * Every editable property of a tracker, in one dialog.
 *
 * Before this, changing a device meant finding the right control in the right
 * place: the name was an inline rename in the tree, the asset type a picker in
 * the detail card, the SIM its own modal, the group a "Move to" menu item —
 * and the IMEI and model could not be changed at all once provisioned, which
 * meant a typo during provisioning could only be fixed by deleting the device
 * and losing its history.
 *
 * It submits a PATCH containing only the fields that differ from the device it
 * was opened on. That is not an optimisation: two operators editing different
 * fields of the same device would otherwise each overwrite the other's change
 * with whatever their form had loaded.
 */
export function DeviceEditDialog({
  device, departments, open, onClose, onSave,
}: {
  device: Device | null;
  departments: Department[];
  open: boolean;
  onClose: () => void;
  onSave: (deviceId: string, patch: DeviceEdit) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [imei, setImei] = useState('');
  const [model, setModel] = useState('');
  const [assetType, setAssetType] = useState<AssetType>('car');
  const [departmentId, setDepartmentId] = useState('');
  const [iccid, setIccid] = useState('');
  const [msisdn, setMsisdn] = useState('');
  const [saving, setSaving] = useState(false);

  // Re-seed from the device every time it opens, so a cancelled edit is
  // genuinely discarded rather than lingering in state for the next device.
  useEffect(() => {
    if (open && device) {
      setName(device.name ?? '');
      setImei(device.imei);
      setModel(device.model);
      setAssetType(device.assetType ?? 'car');
      setDepartmentId(device.departmentId ?? '');
      setIccid(device.iccid ?? '');
      setMsisdn(device.msisdn ?? '');
      setSaving(false);
    }
  }, [open, device]);

  if (!device) return null;

  const trimmedImei = imei.replace(/\s/g, '');
  const imeiValid = IMEI_RE.test(trimmedImei);
  const imeiChanged = trimmedImei !== device.imei;
  const modelValid = model.trim().length >= 2;
  const iccidMsg = iccidError(iccid);
  const msisdnMsg = msisdnError(msisdn);

  const patch: DeviceEdit = {};
  if ((name.trim() || null) !== (device.name ?? null)) patch.name = name.trim() || null;
  if (imeiChanged && imeiValid) patch.imei = trimmedImei;
  if (model.trim() !== device.model && modelValid) patch.model = model.trim();
  if (assetType !== (device.assetType ?? 'car')) patch.assetType = assetType;
  if ((departmentId || null) !== (device.departmentId ?? null)) patch.departmentId = departmentId || null;
  if (stripSim(iccid) !== (device.iccid ?? '')) patch.iccid = stripSim(iccid);
  if (stripSim(msisdn) !== (device.msisdn ?? '')) patch.msisdn = stripSim(msisdn);

  const dirty = Object.keys(patch).length > 0;
  const canSave = imeiValid && modelValid && !iccidMsg && !msisdnMsg && dirty && !saving;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave || !device) return;
    setSaving(true);
    try {
      await onSave(device.id, patch);
      onClose(); // only on success — a rejected IMEI must keep the form open
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} title="Edit device" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-3">
        <Field label="Name" hint="Shown on the map and in the sidebar. Blank falls back to the model.">
          <Input autoFocus placeholder={device.model} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-fg-muted">What is being tracked</span>
          <AssetTypePicker value={assetType} onChange={setAssetType} />
          <span className="text-[11px] text-fg-subtle">Sets the icon shown on the map.</span>
        </div>

        <Field label="Group">
          <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            <option value="">— none —</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        </Field>

        <Field label="Model">
          <Input
            value={model}
            onChange={(e) => setModel(e.target.value)}
            aria-invalid={!modelValid}
            className={modelValid ? '' : 'border-danger focus:border-danger focus:ring-danger/30'}
          />
          {!modelValid && <span className="text-xs text-danger">Model must be at least 2 characters.</span>}
        </Field>

        {/*
          * The IMEI is last, and warns when touched.
          *
          * It is not a label on this record — it is the identity ingestion
          * matches incoming data against, so changing it points this device,
          * and every position already recorded under it, at different
          * hardware. Worth doing when a tracker is swapped or an IMEI was
          * mistyped at provisioning; worth being told about either way.
          */}
        <Field label="IMEI">
          <Input
            inputMode="numeric"
            value={imei}
            onChange={(e) => setImei(e.target.value)}
            aria-invalid={!imeiValid}
            className={`font-mono ${imeiValid ? '' : 'border-danger focus:border-danger focus:ring-danger/30'}`}
          />
          {!imeiValid ? (
            <span className="text-xs text-danger">
              IMEI must be exactly 15 digits ({trimmedImei.length} entered).
            </span>
          ) : imeiChanged ? (
            <span className="text-xs text-warning">
              This repoints the record at a different tracker. The old IMEI stops being
              accepted and the new one starts; history already recorded stays on this device.
            </span>
          ) : (
            <span className="text-[11px] text-fg-subtle">Printed on the tracker. Admins only.</span>
          )}
        </Field>

        <Field label="ICCID" hint="Match this against the SIM list in your carrier portal.">
          <Input
            inputMode="numeric"
            placeholder="8944 4744 0001 1160 702"
            value={iccid}
            onChange={(e) => setIccid(e.target.value)}
            aria-invalid={!!iccidMsg}
            className={`font-mono ${iccidMsg ? 'border-danger focus:border-danger focus:ring-danger/30' : ''}`}
          />
          {iccidMsg && <span className="text-xs text-danger">{iccidMsg}</span>}
        </Field>

        <Field label="Phone number (MSISDN)" hint="Used to send this tracker SMS commands.">
          <Input
            inputMode="tel"
            placeholder="+1 345 555 0111"
            value={msisdn}
            onChange={(e) => setMsisdn(e.target.value)}
            aria-invalid={!!msisdnMsg}
            className={`font-mono ${msisdnMsg ? 'border-danger focus:border-danger focus:ring-danger/30' : ''}`}
          />
          {msisdnMsg && <span className="text-xs text-danger">{msisdnMsg}</span>}
        </Field>

        <div className="mt-1 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!canSave}>{saving ? 'Saving…' : 'Save changes'}</Button>
        </div>
      </form>
    </Modal>
  );
}
