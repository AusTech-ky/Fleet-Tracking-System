import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RedisPresence, NoopPresence } from '../src/presence.ts';

/** Minimal Redis double with real TTL expiry semantics. */
class FakeRedis {
  store = new Map<string, { v: string; exp: number }>();
  fail = false;
  async set(k: string, v: string, _ex: 'EX', ttl: number) {
    if (this.fail) throw new Error('redis down');
    this.store.set(k, { v, exp: Date.now() + ttl * 1000 });
    return 'OK';
  }
  async del(k: string) {
    if (this.fail) throw new Error('redis down');
    return this.store.delete(k) ? 1 : 0;
  }
  /** What the control-plane side reads back. */
  get(k: string): string | null {
    const e = this.store.get(k);
    if (!e) return null;
    if (e.exp <= Date.now()) { this.store.delete(k); return null; }
    return e.v;
  }
}

const settle = () => new Promise((r) => setTimeout(r, 20));
const KEY = 'ingest:online:860573080128577';
const IMEI = '860573080128577';

test('a connected device is published, and cleared on disconnect', async () => {
  const redis = new FakeRedis();
  const p = new RedisPresence(redis);

  p.online(IMEI);
  await settle();
  assert.ok(redis.get(KEY), 'should be marked online');
  assert.doesNotThrow(() => new Date(redis.get(KEY)!).toISOString(), 'value is an ISO timestamp');

  p.offline(IMEI);
  await settle();
  assert.equal(redis.get(KEY), null, 'should be cleared on disconnect');
  p.stop();
});

test('presence from a crashed node lapses via TTL instead of pinning a device online', async () => {
  const redis = new FakeRedis();
  // 1s TTL, heartbeat far in the future = a node that died without cleaning up.
  const p = new RedisPresence(redis, () => {}, 1, 60_000);
  p.online(IMEI);
  await settle();
  assert.ok(redis.get(KEY), 'online immediately after connect');

  await new Promise((r) => setTimeout(r, 1100));
  assert.equal(redis.get(KEY), null, 'must expire on its own — no stale "online" forever');
  p.stop();
});

test('a Redis failure is swallowed: presence must never break a device session', async () => {
  const redis = new FakeRedis();
  redis.fail = true;
  const errors: unknown[] = [];
  const p = new RedisPresence(redis, (e) => errors.push(e));

  assert.doesNotThrow(() => p.online(IMEI));
  assert.doesNotThrow(() => p.offline(IMEI));
  await settle();
  assert.equal(errors.length, 2, 'failures are reported to the error hook, not thrown');
  p.stop();
});

test('NoopPresence is inert (used when no Redis is configured)', () => {
  const p = new NoopPresence();
  assert.doesNotThrow(() => { p.online(IMEI); p.offline(IMEI); p.stop(); });
});
