import { getRedisClient } from '../../config/redis';

export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, expiryMode: 'EX', time: number): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
  ping(): Promise<string>;
}

export const CACHE_KEYS = {
  upcomingEvents: 'events:upcoming',
  eventDetail: (eventId: string) => `events:detail:${eventId}`
} as const;

export const DEFAULT_CACHE_TTL_SECONDS = 60;

export class CacheService {
  constructor(private readonly clientProvider: () => RedisLike | null = getRedisClient) {}

  async getJson<T>(key: string): Promise<T | null> {
    const client = this.clientProvider();
    if (!client) {
      return null;
    }

    try {
      const raw = await client.get(key);
      if (!raw) {
        return null;
      }
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setJson<T>(
    key: string,
    value: T,
    ttlSeconds: number = DEFAULT_CACHE_TTL_SECONDS
  ): Promise<void> {
    const client = this.clientProvider();
    if (!client) {
      return;
    }

    try {
      await client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch {
      // Cache write failures must never break application requests.
    }
  }

  async del(...keys: string[]): Promise<void> {
    const client = this.clientProvider();
    if (!client || keys.length === 0) {
      return;
    }

    try {
      await client.del(...keys);
    } catch {
      // Cache invalidation failures must never break mutations.
    }
  }

  async invalidateEventCaches(eventId?: string): Promise<void> {
    const keys: string[] = [CACHE_KEYS.upcomingEvents];
    if (eventId) {
      keys.push(CACHE_KEYS.eventDetail(eventId));
    }
    await this.del(...keys);
  }

  async ping(): Promise<'disabled' | 'up' | 'down'> {
    const client = this.clientProvider();
    if (!client) {
      return 'disabled';
    }

    try {
      const result = await client.ping();
      return result === 'PONG' ? 'up' : 'down';
    } catch {
      return 'down';
    }
  }
}

export const cacheService = new CacheService();
