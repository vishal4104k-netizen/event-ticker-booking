import IORedis from 'ioredis';
import { Redis as UpstashRedis } from '@upstash/redis';
import type { RedisLike } from '../shared/cache/cacheService';
import { env } from './environment';

let redisClient: RedisLike | null = null;
let ioRedisClient: IORedis | null = null;

function createUpstashAdapter(url: string, token: string): RedisLike {
  const client = new UpstashRedis({
    url,
    token,
    automaticDeserialization: false
  });

  return {
    get: (key: string) => client.get<string>(key),
    set: (key: string, value: string, _expiryMode: 'EX', time: number) =>
      client.set(key, value, { ex: time }),
    del: (...keys: string[]) => client.del(...keys),
    ping: () => client.ping()
  };
}

export function getRedisClient(): RedisLike | null {
  if (!env.REDIS_ENABLED) {
    return null;
  }

  if (!redisClient) {
    if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
      redisClient = createUpstashAdapter(
        env.UPSTASH_REDIS_REST_URL,
        env.UPSTASH_REDIS_REST_TOKEN
      );
    } else {
      ioRedisClient = new IORedis(env.REDIS_URL, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false
      });

      ioRedisClient.on('error', () => {
        // Redis is used only as a non-authoritative cache; failures fall back to PostgreSQL.
      });

      redisClient = ioRedisClient;
    }
  }

  return redisClient;
}

export async function disconnectRedis(): Promise<void> {
  if (ioRedisClient) {
    await ioRedisClient.quit().catch(() => undefined);
    ioRedisClient = null;
  }
  redisClient = null;
}
