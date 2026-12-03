# Backlog

Work that is understood and wanted, but deliberately not built yet. Each entry
should carry enough context to be picked up cold — why it matters, what the
tricky parts are, and what "done" looks like.

---

## Bulk SIM import from a carrier CSV export

**Why.** `POST /devices` and `PATCH /devices/:id/sim` already accept ICCID and
MSISDN, and the Add Device dialog has fields for them — but both are typed by
hand, one device at a time. An ICCID is 19–20 digits. Transcribing that across
a fleet is a transcription error waiting to happen, and a wrong ICCID is worse
than a blank one: it looks authoritative while pointing at the wrong row in the
carrier portal.

The carrier portal already holds the authoritative mapping. Teltonika's SIM
management platform exports a CSV with (at least) these columns:

| ICCID | Label | MSISDN | Rate Plan | Status | … | Data used | … | Country | Operator | … | IP | IMEI |

So the import is a join on IMEI against devices we already have.

**Scope.**

- Upload a CSV on the devices/settings screen; parse client-side or server-side
  (server-side preferred — the file is small and validation already lives there).
- Match rows to devices by **IMEI**. Rows whose IMEI matches no device are
  reported, not silently dropped.
- Show a **preview before committing**: per row, what will change
  (set / overwrite / unchanged / no matching device / invalid / conflict).
  Nothing is written until the operator confirms.
- Apply via the existing `setSim` path so normalisation, the ICCID format rules
  and the per-tenant uniqueness check all still run. Do not bypass the service.
- Partial success is the norm. Apply what is valid, report the rest; never fail
  the whole file because one row is bad.

**The traps, in rough order of how likely they are to bite.**

1. **Excel destroys both key columns.** A 15-digit IMEI and a 19-digit ICCID
   are beyond float precision, so a CSV opened and re-saved in Excel contains
   `8.60693E+13`, not the number. Worse, the digits that survive are the first
   few — and the first 8 digits of an IMEI are the Type Allocation Code, which
   identifies the *model*. Every FTC927 in a fleet shares them. So a mangled
   file will match the wrong device rather than failing to match.
   **Detect this and refuse the file with a clear message** ("this column has
   been converted to scientific notation by a spreadsheet — re-export and set
   the column type to Text"). Silently importing it would be the worst possible
   outcome.
2. **Header names are not stable** across carriers or portal versions. Map
   columns by header text with a fallback to letting the operator pick which
   column is which. Do not hard-code column positions.
3. **ICCID uniqueness is per tenant and live-rows-only.** A file that moves a
   SIM from device A to device B will conflict unless A is cleared first.
   Handle a within-file move as a single reordering rather than two independent
   writes that collide. See `device_tenant_iccid_unique` in
   `migrations/007_device_sim.sql`.
4. **A CSV is untrusted input.** Guard against formula injection on any
   re-export, cap the file size and row count, and do not trust the declared
   encoding — these files turn up as UTF-8 with and without BOM, and as
   Windows-1252.

**Done when.** An operator can export from the carrier portal, upload it, see
exactly what will change, confirm, and have every device's SIM recorded — with
mangled files refused rather than half-imported, and a report of anything that
did not match.

**Relevant code.** `services/control-plane/src/domain/sim.ts` (normalisation and
format rules), `devices.service.ts` (`setSim`, `assertIccidFree`),
`apps/web/src/lib/sim.ts` (mirrored validation),
`apps/web/src/components/SimPanel.tsx` (the single-device equivalent).

---

## Reconcile the four competing notions of "inactive"

**Why.** The system currently answers "is this device inactive?" in four
different places, with four thresholds, measuring three different things. They
were each right in isolation and are confusing together.

| Notion | Means | Threshold | Where |
|---|---|---|---|
| Not connected | no open TCP socket right now | 90s Redis TTL, 30s heartbeat | `services/ingestion/src/presence.ts` |
| Stale | last position older than 2 min | 120s, hard-coded | `apps/web/src/lib/format.ts` (`isStale`) |
| Inactive (fleet tiles, map dot) | last fix older than the window, or none ever, or suspended/retired | `inactiveAfterSec`, default 7 days, per tenant, editable in Settings | `apps/web/src/lib/motion.ts` |
| `device_offline` alert | stopped reporting | `offlineAfterSec`, default 600, per tenant, stored but **no UI** | `services/control-plane/src/engine/alerts.ts` |

The UI inactivity window was made configurable (Settings → Device activity) and
its default moved from 10 minutes to 7 days. `offlineAfterSec` is still
unexposed, and the bug below is why it was left that way: shipping a knob that
provably does nothing would be worse than not shipping it.

**Scope.**

1. **Split the Inactive tile.** "Never reported" and "reported, but not in the
   last 10 minutes" are pooled into one black number. They are entirely
   different problems — a commissioning failure versus a van in a garage — and
   the tile cannot currently tell you which you have. This is the part with
   real operational value; do it even if the rest is deferred.
2. **Let presence inform the motion state.** `motionState()` never looks at
   `connectedSince`, so a tracker that is connected right now and waiting for
   its first GPS fix is shown identically to one with a dead SIM. The device
   detail card already distinguishes these (see `NoPositionYet`); the map dot
   and the tiles do not. More pressing now that the window is 7 days: a device
   that died on Tuesday shows as Parked all week.
3. **Expose `offlineAfterSec` in Settings** — but only after the bug below is
   fixed, and next to the inactivity window so the difference between them is
   visible rather than something to be inferred.
4. Consider whether `isStale` earns its place at all once the above is done —
   120s amber on a tracker with a 5-minute reporting interval is noise, and it
   is now wildly out of step with a 7-day inactivity window.

**Careful about.** `status` means two unrelated things in conversation: the
administrative `DeviceStatus` (`provisioned`/`active`/`suspended`/`retired`,
which gates whether ingestion accepts the IMEI) and the motion state shown in
the UI. A device sitting in status `active` having never sent a byte is normal.
Do not collapse these.

**Done when.** An operator can tell at a glance how many devices have never
reported versus have gone quiet, and changing a threshold changes it
everywhere it ought to.

---

## Bug: the offline sweep ignores the tenant's configured threshold

`telemetry.consumer.ts:139` passes `DEFAULT_ALERT_CONFIG` to
`alertEngine.sweepOffline()`, so the sweep always uses the hard-coded 600
seconds — even though `offlineAfterSec` is stored per tenant and validated
(`@Min(30)`).

It is reachable today only through the API (`PUT /alert-config`), so an
integrator can set it, read it back, and have it never take effect. This is
also why the Settings UI deliberately exposes the inactivity window and not
this one — see the entry above.

The sweep is tenant-agnostic by construction (it walks per-device state and
carries each device's tenant on the emitted alert), so the fix is not quite a
one-liner: the sweep needs the right config *per device*, which means loading
alert configs per tenant and selecting by the device's own tenant. Small, but
it needs a test that two tenants with different thresholds alert at different
times — otherwise the same bug comes straight back.

Low risk, real user-visible wrongness. Worth doing before the next tranche of
alerting work.
