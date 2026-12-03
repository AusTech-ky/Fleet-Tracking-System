import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeIccid, normalizeMsisdn, SimFormatError } from '../src/domain/sim';

test('ICCID: canonicalises the forms people actually paste', () => {
  // A real Teltonika Global ICCID, as printed and as copied out of the portal.
  assert.equal(normalizeIccid('8944474400011160702'), '8944474400011160702');
  assert.equal(normalizeIccid('8944 4744 0001 1160 702'), '8944474400011160702');
  assert.equal(normalizeIccid('8944-4744-0001-1160-702'), '8944474400011160702');
  // A spreadsheet export can carry a unicode dash rather than a hyphen.
  assert.equal(normalizeIccid('8944\u20134744\u20130001\u20131160\u2013702'), '8944474400011160702');
  // 20 digits (check digit included) is just as common as 19.
  assert.equal(normalizeIccid('89444744000111607020'), '89444744000111607020');
});

test('ICCID: null and empty mean "not recorded", not "invalid"', () => {
  // An emptied form field must clear the value rather than fail validation —
  // otherwise a SIM can never be un-assigned when it moves to another tracker.
  assert.equal(normalizeIccid(null), null);
  assert.equal(normalizeIccid(undefined), null);
  assert.equal(normalizeIccid(''), null);
  assert.equal(normalizeIccid('   '), null);
});

test('ICCID: rejects what cannot be an ICCID', () => {
  assert.throws(() => normalizeIccid('12345'), SimFormatError, 'far too short');
  assert.throws(() => normalizeIccid('8944474400011160702123'.padEnd(30, '9')), SimFormatError, 'too long');
  assert.throws(() => normalizeIccid('894447440001116070X'), SimFormatError, 'not all digits');
  // An IMEI is 15 digits — pasting one into the ICCID box is an easy slip and
  // exactly the mix-up this feature exists to prevent, so it must not pass.
  assert.throws(() => normalizeIccid('860693084613778'), SimFormatError, 'an IMEI is not an ICCID');
});

test('MSISDN: accepts E.164 with or without +, strips separators', () => {
  assert.equal(normalizeMsisdn('4915299667156'), '4915299667156');
  assert.equal(normalizeMsisdn('+49 152 9966 7156'), '+4915299667156');
  assert.equal(normalizeMsisdn('+1-345-555-0199'), '+13455550199');
  assert.equal(normalizeMsisdn(''), null);
  assert.equal(normalizeMsisdn(null), null);
});

test('MSISDN: rejects out-of-range and non-numeric', () => {
  assert.throws(() => normalizeMsisdn('123'), SimFormatError, 'shorter than any real number');
  assert.throws(() => normalizeMsisdn('1234567890123456'), SimFormatError, 'E.164 caps at 15 digits');
  assert.throws(() => normalizeMsisdn('+49 152 CALL ME'), SimFormatError);
  assert.throws(() => normalizeMsisdn('++4915299667156'), SimFormatError, 'only one leading +');
});
