/**
 * SIM identifier rules, mirrored from the API (services/control-plane/src/domain/sim.ts)
 * so the form can say what is wrong without a round trip. The API still
 * validates — this is a convenience, not the boundary.
 */

/** ITU-T E.118 says 19 digits + an optional check digit; 18-22 covers the field. */
const ICCID_RE = /^\d{18,22}$/;
/** E.164: up to 15 digits, optional leading '+'. */
const MSISDN_RE = /^\+?\d{7,15}$/;

/** Strip the spaces and dashes that come with a copy-paste from a carrier portal. */
export function stripSim(raw: string): string {
  return raw.replace(/[\s\u2010-\u2015-]/g, '');
}

export function iccidError(raw: string): string | null {
  const v = stripSim(raw);
  if (v === '') return null; // empty is allowed — the SIM may not be known yet
  if (!/^\d+$/.test(v)) return 'An ICCID is digits only.';
  if (!ICCID_RE.test(v)) return `An ICCID is 18-22 digits (${v.length} entered).`;
  return null;
}

export function msisdnError(raw: string): string | null {
  const v = stripSim(raw);
  if (v === '') return null;
  if (!MSISDN_RE.test(v)) return 'Enter 7-15 digits, optionally starting with +.';
  return null;
}

/** Group an ICCID into fours so a 19-digit string can be read against a portal. */
export function formatIccid(iccid: string): string {
  return iccid.replace(/(.{4})/g, '$1 ').trim();
}
