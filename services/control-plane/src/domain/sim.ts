/**
 * SIM identifier normalisation.
 *
 * These arrive by copy-paste from a carrier portal, a spreadsheet, or the side
 * of a SIM card, so they turn up with spaces, dashes and the odd leading '+'.
 * We store one canonical form — digits only, with MSISDN keeping its leading
 * '+' — so that two people entering the same SIM get the same string and the
 * uniqueness index actually bites.
 *
 * Framework-free on purpose: the same rules are mirrored in the web app so the
 * form can say what is wrong before a round trip.
 */

/**
 * ICCID: ITU-T E.118 puts it at 19 digits plus an optional Luhn check digit.
 * In the field 18-22 turns up across carriers, so the bound is deliberately
 * loose — this is a label to match against a portal, not a key we compute with.
 * We do NOT verify the Luhn digit: rejecting a real SIM because a carrier
 * prints a non-standard ICCID would be worse than accepting an odd one.
 */
const ICCID_RE = /^\d{18,22}$/;

/** MSISDN in E.164: up to 15 digits, optional leading '+'. */
const MSISDN_RE = /^\+?\d{7,15}$/;

/** Strip the separators people paste along with the number. */
function strip(raw: string): string {
  return raw.replace(/[\s\u2010-\u2015-]/g, '');
}

export class SimFormatError extends Error {}

/**
 * Canonical ICCID, or null to clear it. Throws SimFormatError on anything that
 * is not plausibly an ICCID, so a typo is caught at the edge rather than
 * silently stored and hunted for later.
 */
export function normalizeIccid(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const v = strip(raw);
  if (v === '') return null; // an emptied field means "clear it", not "invalid"
  if (!ICCID_RE.test(v)) {
    throw new SimFormatError('ICCID must be 18-22 digits (check the SIM or your carrier portal)');
  }
  return v;
}

/** Canonical MSISDN, or null to clear it. */
export function normalizeMsisdn(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const v = strip(raw);
  if (v === '') return null;
  if (!MSISDN_RE.test(v)) {
    throw new SimFormatError('Phone number must be 7-15 digits, optionally starting with +');
  }
  return v;
}
