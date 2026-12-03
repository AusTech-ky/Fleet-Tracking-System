/**
 * Device presence: which trackers currently hold an open socket.
 *
 * Published to shared Redis so the control-plane (and therefore the UI) can
 * tell "this device has never dialled in" apart from "it is connected right
 * now but has not sent a position yet" — a distinction that otherwise takes a
 * log dive, because a device with no GPS fix connects happily and then stays
 * silent.
 *
 * Keys carry a TTL that a heartbeat refreshes. If an ingestion node dies, its
 * keys expire on their own, so a crash can never leave a device pinned
 * "online" forever. Writes are best-effort: presence is a diagnostic, and must
 * never be able to break a device session.
 */
export interface Presence {
  online(imei: string): void;
  offline(imei: string): void;
  stop(): void;
}

/** No-op for local dev / tests without Redis. */
export class NoopPresence implements Presence {
  online() {}
  offline() {}
  stop() {}
}

/** Minimal Redis surface needed here (satisfied by ioredis). */
export interface RedisPresenceClient {
  set(key: string, val: string, ex: 'EX', ttl: number): Promise<unknown>;
  del(key: string): Promise<unknown>;
}

export class RedisPresence implements Presence {
  private readonly live = new Set<string>();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly redis: RedisPresenceClient,
    private readonly onError: (err: unknown) => void = () => {},
    /** Key TTL. Must exceed refreshMs comfortably, or keys lapse between beats. */
    private readonly ttlSeconds = 90,
    private readonly refreshMs = 30_000,
    private readonly prefix = 'ingest:online:',
    private readonly now: () => number = () => Date.now(),
  ) {}

  online(imei: string): void {
    this.live.add(imei);
    this.write(imei);
    this.ensureHeartbeat();
  }

  offline(imei: string): void {
    this.live.delete(imei);
    void Promise.resolve(this.redis.del(this.prefix + imei)).catch(this.onError);
    if (this.live.size === 0) this.stopHeartbeat();
  }

  stop(): void {
    this.stopHeartbeat();
    this.live.clear();
  }

  private write(imei: string): void {
    void Promise.resolve(
      this.redis.set(this.prefix + imei, new Date(this.now()).toISOString(), 'EX', this.ttlSeconds),
    ).catch(this.onError);
  }

  private ensureHeartbeat(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      for (const imei of this.live) this.write(imei);
    }, this.refreshMs);
    // Don't hold the process open just to refresh presence.
    this.timer.unref?.();
  }

  private stopHeartbeat(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
