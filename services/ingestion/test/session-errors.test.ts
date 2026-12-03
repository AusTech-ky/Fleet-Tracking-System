import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeImei, ACCEPT } from '@fleet/protocol-teltonika';
import { Session, type SessionDeps, type SessionTransport } from '../src/session.ts';

const IMEI = '356307042441013';
// Valid Codec 8, one record (vendor sample).
const CODEC8 = Buffer.from(
  '000000000000003608010000016B40D8EA30010000000000000000000000000000000105021503010101425E0F01F10000601A014E0000000000000000010000C7CF',
  'hex',
);

class FakeTransport implements SessionTransport {
  sent: Buffer[] = [];
  closed = false;
  send(b: Buffer) { this.sent.push(b); }
  close() { this.closed = true; }
}

/** Records which `reason` label each decode-error increment used. */
function stubMetrics() {
  const reasons: string[] = [];
  const noop = { inc: () => {}, observe: () => {} };
  return {
    reasons,
    metrics: {
      decodeErrors: { inc: (l: { reason: string }) => reasons.push(l.reason) },
      packetsTotal: noop, recordsTotal: noop, duplicatesDropped: noop,
      ackLatency: noop, rejectedImeis: noop, downlinkSent: noop,
    } as unknown as SessionDeps['metrics'],
  };
}

const silentLogger = { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} } as unknown as SessionDeps['logger'];

function build(overrides: Partial<SessionDeps>) {
  const t = new FakeTransport();
  const { reasons, metrics } = stubMetrics();
  const deps: SessionDeps = {
    isAllowed: () => true,
    sink: { write: async () => {}, close: async () => {} },
    deduper: { checkAndSet: async () => true },
    metrics,
    logger: silentLogger,
    ...overrides,
  } as SessionDeps;
  return { session: new Session(t, deps), transport: t, reasons };
}

/** Let the session's internal promise chain settle. */
const settle = () => new Promise((r) => setTimeout(r, 10));

test('a failing durable write is reported as reason=sink, and is never acked', async () => {
  const { session, transport, reasons } = build({
    sink: { write: async () => { throw new Error('redis stream unavailable'); }, close: async () => {} },
  });
  session.onData(encodeImei(IMEI));
  await settle();
  session.onData(CODEC8);
  await settle();

  assert.deepEqual(reasons, ['sink']);
  // Only the login ACCEPT went out — crucially no ack, so the device resends.
  assert.deepEqual(transport.sent, [ACCEPT]);
  assert.equal(transport.closed, true);
});

test('a failing dedupe lookup is reported as reason=dedupe', async () => {
  const { session, reasons } = build({
    deduper: { checkAndSet: async () => { throw new Error('redis timeout'); } },
  });
  session.onData(encodeImei(IMEI));
  await settle();
  session.onData(CODEC8);
  await settle();
  assert.deepEqual(reasons, ['dedupe']);
});

test('a failing allow-list lookup is reported as reason=allowlist', async () => {
  const { session, reasons } = build({
    isAllowed: () => { throw new Error('redis down'); },
  });
  session.onData(encodeImei(IMEI));
  await settle();
  assert.deepEqual(reasons, ['allowlist']);
});

test('protocol failures are still reason=decode, not a pipeline stage', async () => {
  const { session, reasons } = build({});
  session.onData(encodeImei(IMEI));
  await settle();
  const corrupt = Buffer.from(CODEC8);
  corrupt[corrupt.length - 1] ^= 0xff; // break the CRC
  session.onData(corrupt);
  await settle();
  assert.deepEqual(reasons, ['decode']);
});
