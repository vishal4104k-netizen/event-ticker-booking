import { describe, it, expect, vi } from 'vitest';
import { CacheService, RedisLike } from './cacheService';

describe('CacheService (Unit)', () => {
  it('stores and retrieves JSON values with TTL', async () => {
    const store = new Map<string, string>();
    const mockRedis: RedisLike = {
      get: vi.fn(async (key) => store.get(key) ?? null),
      set: vi.fn(async (key, val) => {
        store.set(key, val);
        return 'OK';
      }),
      del: vi.fn(async (...keys) => {
        let count = 0;
        for (const k of keys) {
          if (store.delete(k)) count++;
        }
        return count;
      }),
      ping: vi.fn(async () => 'PONG')
    };

    const cache = new CacheService(() => mockRedis);
    await cache.setJson('events:upcoming', [{ id: '1' }], 60);

    expect(mockRedis.set).toHaveBeenCalledWith('events:upcoming', '[{"id":"1"}]', 'EX', 60);
    await expect(cache.getJson('events:upcoming')).resolves.toEqual([{ id: '1' }]);
  });

  it('invalidates upcoming and event detail keys', async () => {
    const mockRedis: RedisLike = {
      get: vi.fn(async () => null),
      set: vi.fn(async () => 'OK'),
      del: vi.fn(async () => 2),
      ping: vi.fn(async () => 'PONG')
    };

    const cache = new CacheService(() => mockRedis);
    await cache.invalidateEventCaches('event-123');

    expect(mockRedis.del).toHaveBeenCalledWith('events:upcoming', 'events:detail:event-123');
  });

  it('falls back safely when Redis throws errors', async () => {
    const failingRedis: RedisLike = {
      get: vi.fn(async () => {
        throw new Error('Redis connection refused');
      }),
      set: vi.fn(async () => {
        throw new Error('Redis connection refused');
      }),
      del: vi.fn(async () => {
        throw new Error('Redis connection refused');
      }),
      ping: vi.fn(async () => {
        throw new Error('Redis connection refused');
      })
    };

    const cache = new CacheService(() => failingRedis);
    await expect(cache.getJson('events:upcoming')).resolves.toBeNull();
    await expect(cache.setJson('events:upcoming', [], 60)).resolves.toBeUndefined();
    await expect(cache.invalidateEventCaches('event-123')).resolves.toBeUndefined();
  });
});
