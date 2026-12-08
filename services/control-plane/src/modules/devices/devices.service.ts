import { Inject, Injectable, BadRequestException, ConflictException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { TelemetryConsumer } from '../telemetry/telemetry.consumer';
import { randomUUID } from 'node:crypto';
import { TOKENS, type DeviceRepository, type OrgUnitRepository } from '../../domain/repository';
import type { AllowListPublisher, DevicePresence } from '../../integrations/ports';
import type { Device, DeviceStatus, AssetType } from '../../domain/entities';
import { normalizeIccid, normalizeMsisdn, SimFormatError } from '../../domain/sim';
import type { AuthUser } from '../../common/auth';
import { descendantIds } from '../../engine/org';
import { BillingService } from '../billing/billing';

/** A device may send data only while provisioned or active. */
const SENDING_STATUSES: DeviceStatus[] = ['provisioned', 'active'];

/**
 * Everything needed to register a tracker. An object rather than positional
 * arguments: this list grows, and `provision(user, imei, model, null, null, 'car')`
 * is unreadable at the call site and easy to get wrong by one position.
 */
export interface ProvisionInput {
  imei: string;
  model: string;
  name?: string | null;
  assetType?: AssetType;
  departmentId?: string | null;
  iccid?: string | null;
  msisdn?: string | null;
}

@Injectable()
export class DevicesService {
  constructor(
    @Inject(TOKENS.DeviceRepository) private readonly devices: DeviceRepository,
    @Inject(TOKENS.AllowListPublisher) private readonly allowList: AllowListPublisher,
    @Inject(TOKENS.OrgUnitRepository) private readonly orgUnits: OrgUnitRepository,
    @Inject(TOKENS.DevicePresence) private readonly presence: DevicePresence,
    private readonly billing: BillingService,
    private readonly moduleRef: ModuleRef,
  ) {}

  /**
   * Tell the telemetry consumer to forget an IMEI right now, so a deleted
   * device stops receiving positions immediately instead of after its cache
   * TTL. Looked up lazily via ModuleRef: the consumer depends on the device
   * repository, so injecting it here directly would be a cycle.
   */
  private forgetImei(imei: string) {
    try {
      this.moduleRef.get(TelemetryConsumer, { strict: false })?.forgetImei(imei);
    } catch {
      /* consumer not registered (e.g. a slim test module) — the TTL still bounds it */
    }
  }

  /** Department ids a user may access (their subtree), or null for tenant-wide. */
  private async scopeFor(user: AuthUser): Promise<string[] | null> {
    if (!user.departmentId) return null;
    const units = await this.orgUnits.list(user.tenantId);
    return [...descendantIds(units, user.departmentId)];
  }

  async provision(user: AuthUser, input: ProvisionInput): Promise<Device> {
    const { imei, model, assetType = 'car' } = input;
    if (await this.devices.findByImei(imei)) {
      throw new ConflictException(`Device with IMEI ${imei} already exists`);
    }
    await this.billing.assertCanAddDevice(user.tenantId); // plan quota
    // Default to the provisioner's own department; validate it's within scope.
    const dept = input.departmentId !== undefined ? input.departmentId : user.departmentId;
    await this.assertDepartmentInScope(user, dept);

    const iccid = this.parseIccid(input.iccid);
    const msisdn = this.parseMsisdn(input.msisdn);
    if (iccid) await this.assertIccidFree(user.tenantId, iccid, null);

    const device = await this.devices.create({
      id: randomUUID(), tenantId: user.tenantId, imei, name: input.name ?? null, model, assetType,
      status: 'provisioned', iccid, msisdn, vehicleId: null, departmentId: dept ?? null,
    });
    await this.allowList.add(imei); // ingestion accepts it immediately
    return device;
  }

  /**
   * Record which SIM is in this tracker.
   *
   * Carrier portals index SIMs by ICCID and have no idea which device each one
   * ended up in, so this is the only place the two halves meet. Passing null
   * for a field clears it.
   */
  async setSim(user: AuthUser, id: string, patch: { iccid?: string | null; msisdn?: string | null }): Promise<Device> {
    await this.get(user, id); // tenant + department scope check
    const next: Partial<Device> = {};
    if (patch.iccid !== undefined) {
      const iccid = this.parseIccid(patch.iccid);
      if (iccid) await this.assertIccidFree(user.tenantId, iccid, id);
      next.iccid = iccid;
    }
    if (patch.msisdn !== undefined) next.msisdn = this.parseMsisdn(patch.msisdn);

    const updated = await this.devices.update(user.tenantId, id, next);
    if (!updated) throw new NotFoundException('Device not found');
    return updated;
  }

  private parseIccid(raw: string | null | undefined): string | null {
    try {
      return normalizeIccid(raw);
    } catch (e) {
      throw e instanceof SimFormatError ? new BadRequestException(e.message) : e;
    }
  }

  private parseMsisdn(raw: string | null | undefined): string | null {
    try {
      return normalizeMsisdn(raw);
    } catch (e) {
      throw e instanceof SimFormatError ? new BadRequestException(e.message) : e;
    }
  }

  /**
   * A SIM is in exactly one tracker. Catching this here (rather than letting
   * the unique index fire) means the in-memory and Postgres backends behave
   * identically, and the message can name the device actually holding it --
   * which is the whole question the operator is trying to answer.
   */
  private async assertIccidFree(tenantId: string, iccid: string, exceptDeviceId: string | null) {
    const holder = await this.devices.findByIccid(tenantId, iccid);
    if (holder && holder.id !== exceptDeviceId) {
      throw new ConflictException(
        `That SIM is already recorded against ${holder.name?.trim() || holder.imei}`,
      );
    }
  }

  /**
   * Edit a tracker's details in one write — the edit dialog's endpoint.
   *
   * Only keys present in the patch are touched, so a field the operator never
   * opened keeps its value rather than being overwritten with a stale copy.
   * Everything is validated BEFORE the write, so a rejected ICCID does not
   * leave a half-applied change behind.
   *
   * The IMEI is the interesting part. It is not a label on the record: it is
   * the identity ingestion matches incoming data against, so changing it
   * repoints this record — and all of its history — at different hardware.
   * That means three things beyond a column write:
   *
   *   - Only an admin may do it. The other fields are operator-level, but this
   *     is identity, and deleting a device is already admin-only.
   *   - The old IMEI must leave the allow-list and the new one must join it,
   *     or the record keeps accepting data from the tracker it no longer
   *     describes while the new tracker is refused.
   *   - Both IMEIs must be forgotten by the telemetry consumer, whose cache
   *     maps IMEI to device: the old entry points at this row and the new one
   *     may hold a cached "no such device" from before the change.
   */
  async updateDetails(user: AuthUser, id: string, patch: {
    imei?: string;
    model?: string;
    name?: string | null;
    assetType?: AssetType;
    departmentId?: string | null;
    iccid?: string | null;
    msisdn?: string | null;
  }): Promise<Device> {
    const existing = await this.get(user, id); // tenant + department scope, live only
    const next: Partial<Device> = {};

    if (patch.name !== undefined) next.name = patch.name?.trim() || null;
    if (patch.model !== undefined) {
      const model = patch.model.trim();
      if (model.length < 2) throw new BadRequestException('model must be at least 2 characters');
      next.model = model;
    }
    if (patch.assetType !== undefined) next.assetType = patch.assetType;
    if (patch.departmentId !== undefined) {
      await this.assertDepartmentInScope(user, patch.departmentId);
      next.departmentId = patch.departmentId;
    }
    if (patch.iccid !== undefined) {
      const iccid = this.parseIccid(patch.iccid);
      if (iccid) await this.assertIccidFree(user.tenantId, iccid, id);
      next.iccid = iccid;
    }
    if (patch.msisdn !== undefined) next.msisdn = this.parseMsisdn(patch.msisdn);

    // Sending the same IMEI back is not a rebind — the dialog posts every
    // field it showed, so the unchanged case must stay an ordinary edit that
    // an operator is allowed to make.
    const rebinding = patch.imei !== undefined && patch.imei !== existing.imei;
    if (rebinding) {
      if (user.role !== 'admin') {
        throw new ForbiddenException('Only an admin may change a device IMEI');
      }
      const holder = await this.devices.findByImei(patch.imei!);
      if (holder) {
        throw new ConflictException(
          `IMEI ${patch.imei} is already registered to ${holder.name?.trim() || holder.imei}`,
        );
      }
      next.imei = patch.imei;
    }

    const updated = await this.devices.update(user.tenantId, id, next);
    if (!updated) throw new NotFoundException('Device not found');

    if (rebinding) {
      await this.allowList.remove(existing.imei);
      this.forgetImei(existing.imei);
      if (SENDING_STATUSES.includes(updated.status)) await this.allowList.add(updated.imei);
      this.forgetImei(updated.imei);
    }
    return updated;
  }

  async rename(user: AuthUser, id: string, name: string | null): Promise<Device> {
    await this.get(user, id); // tenant + department scope check
    const updated = await this.devices.update(user.tenantId, id, { name });
    if (!updated) throw new NotFoundException('Device not found');
    return updated;
  }

  async setAssetType(user: AuthUser, id: string, assetType: AssetType): Promise<Device> {
    await this.get(user, id);
    const updated = await this.devices.update(user.tenantId, id, { assetType });
    if (!updated) throw new NotFoundException('Device not found');
    return updated;
  }

  async list(user: AuthUser): Promise<Device[]> {
    const scope = await this.scopeFor(user);
    const devices = await this.devices.list(user.tenantId, scope ?? undefined);
    return this.withPresence(devices);
  }

  /**
   * Annotate devices with live-socket state from the ingestion tier.
   *
   * Presence is a diagnostic, not a source of truth: if Redis is unreachable we
   * return the devices unannotated rather than failing the whole list — a
   * missing badge is a far better outcome than an unusable device list.
   */
  private async withPresence(devices: Device[]): Promise<Device[]> {
    if (devices.length === 0) return devices;
    try {
      const since = await this.presence.onlineSince(devices.map((d) => d.imei));
      return devices.map((d) => ({ ...d, connectedSince: since[d.imei] ?? null }));
    } catch {
      return devices;
    }
  }

  /** Fetch a device, enforcing tenant + department scope (404 if out of scope). */
  async get(user: AuthUser, id: string): Promise<Device> {
    return this.getScoped(user, id, false);
  }

  /**
   * Same tenant + department scope check, but a soft-deleted device is still
   * found. For read-only HISTORY paths: deleting a device must not make its
   * past positions, trips and alerts unreadable — preserving history is the
   * whole point of soft delete. Never use this for anything that mutates or
   * that feeds the live map.
   */
  async getIncludingDeleted(user: AuthUser, id: string): Promise<Device> {
    return this.getScoped(user, id, true);
  }

  private async getScoped(user: AuthUser, id: string, includeDeleted: boolean): Promise<Device> {
    const d = await this.devices.findById(user.tenantId, id, { includeDeleted });
    if (!d) throw new NotFoundException('Device not found');
    const scope = await this.scopeFor(user);
    if (scope && (d.departmentId === null || !scope.includes(d.departmentId))) {
      throw new NotFoundException('Device not found'); // don't reveal existence outside scope
    }
    return d;
  }

  async setStatus(user: AuthUser, id: string, status: DeviceStatus): Promise<Device> {
    const existing = await this.get(user, id);
    const updated = await this.devices.update(user.tenantId, id, { status });
    if (!updated) throw new NotFoundException('Device not found');
    if (SENDING_STATUSES.includes(status)) await this.allowList.add(existing.imei);
    else await this.allowList.remove(existing.imei);
    return updated;
  }

  async assignDepartment(user: AuthUser, id: string, departmentId: string | null): Promise<Device> {
    await this.get(user, id); // scope check on the device
    await this.assertDepartmentInScope(user, departmentId);
    const updated = await this.devices.update(user.tenantId, id, { departmentId });
    if (!updated) throw new NotFoundException('Device not found');
    return updated;
  }

  /**
   * Soft delete. The device disappears from every list, count, and lookup,
   * and ingestion stops accepting its IMEI — but the row stays, so every
   * position, trip and alert keyed on its id remains readable and restorable.
   * Nothing is ever hard-deleted from here.
   */
  async remove(user: AuthUser, id: string): Promise<void> {
    const existing = await this.get(user, id); // live + in scope, else 404
    await this.devices.softDelete(user.tenantId, id, new Date().toISOString());
    // Stop ingestion accepting this tracker (its live socket, if any, is
    // dropped on next login) and stop the consumer attaching anything more to
    // this row — both immediately.
    await this.allowList.remove(existing.imei);
    this.forgetImei(existing.imei);
  }

  /** Soft-deleted devices in the caller's tenant (and department scope). */
  async listDeleted(user: AuthUser): Promise<Device[]> {
    const scope = await this.scopeFor(user);
    const all = await this.devices.listDeleted(user.tenantId);
    return scope ? all.filter((d) => d.departmentId !== null && scope.includes(d.departmentId)) : all;
  }

  /**
   * Undo a soft delete. Fails (409) if the IMEI has since been provisioned
   * again as a live device — two live rows can't share a tracker.
   */
  async restore(user: AuthUser, id: string): Promise<Device> {
    const d = await this.devices.findById(user.tenantId, id, { includeDeleted: true });
    if (!d || d.deletedAt === null) throw new NotFoundException('No deleted device with that id');
    const scope = await this.scopeFor(user);
    if (scope && (d.departmentId === null || !scope.includes(d.departmentId))) throw new NotFoundException('No deleted device with that id');
    await this.billing.assertCanAddDevice(user.tenantId); // restoring counts against the plan again
    const ok = await this.devices.restore(user.tenantId, id);
    if (!ok) throw new ConflictException(`IMEI ${d.imei} is now used by another live device — cannot restore`);
    const restored = (await this.devices.findById(user.tenantId, id))!;
    if (SENDING_STATUSES.includes(restored.status)) await this.allowList.add(restored.imei);
    this.forgetImei(restored.imei); // drop any cached "no device" from while it was deleted
    return restored;
  }

  /** Validate a target department exists in the tenant and is within the user's scope. */
  private async assertDepartmentInScope(user: AuthUser, departmentId: string | null | undefined) {
    if (departmentId == null) {
      // Only tenant-wide users may leave a device unassigned.
      if (user.departmentId) throw new ForbiddenException('You must assign the device to your department');
      return;
    }
    if (!(await this.orgUnits.findById(user.tenantId, departmentId))) {
      throw new NotFoundException('Department not found');
    }
    const scope = await this.scopeFor(user);
    if (scope && !scope.includes(departmentId)) {
      throw new ForbiddenException('Department is outside your scope');
    }
  }
}
