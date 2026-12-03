-- The SIM living in a tracker. Teltonika's SIM management portal has no IMEI
-- column and no device binding, so "which SIM is in this tracker?" is otherwise
-- answered only by powering units up one at a time and watching the portal.
-- Recording it here makes the mapping a property of the device.
--
-- ICCID identifies the SIM/eSIM profile; MSISDN is the number you can SMS to
-- reach the tracker. Both nullable: plenty of fleets never record them, and a
-- device must be provisionable before its SIM is known.
ALTER TABLE device ADD COLUMN IF NOT EXISTS iccid  text;
ALTER TABLE device ADD COLUMN IF NOT EXISTS msisdn text;

-- One SIM cannot be in two trackers at once. Scoped per tenant rather than
-- globally so a collision can never reveal that another tenant holds that SIM,
-- and restricted to live rows so a soft-deleted device doesn't hold its ICCID
-- hostage after the SIM has been moved to a replacement unit.
CREATE UNIQUE INDEX IF NOT EXISTS device_tenant_iccid_unique
  ON device (tenant_id, iccid)
  WHERE iccid IS NOT NULL AND deleted_at IS NULL;
