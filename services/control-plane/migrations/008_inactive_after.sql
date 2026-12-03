-- How long without a position before the UI shows a vehicle as inactive.
--
-- This was hard-coded at 10 minutes in the web app, which is far too eager:
-- a van parked overnight, or over a long weekend, is not a fault and should
-- not go black. The default is 7 days, and it is a per-tenant setting because
-- the right answer differs enormously between a taxi fleet and seasonal plant.
--
-- Distinct from offline_after_sec on purpose: that one raises an ALERT (is
-- something wrong right now?), this one only colours a dot (is this vehicle
-- still part of the working fleet?).
ALTER TABLE alert_config
  ADD COLUMN IF NOT EXISTS inactive_after_sec int NOT NULL DEFAULT 604800
  CHECK (inactive_after_sec BETWEEN 60 AND 31536000);
