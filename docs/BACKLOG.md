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
