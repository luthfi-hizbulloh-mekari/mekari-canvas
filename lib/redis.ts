import { Redis } from "@upstash/redis";

let redis: Redis | null = null;

export function getRedis(): Redis {
  if (!redis) {
    redis = Redis.fromEnv();
  }
  return redis;
}

/** Upstash env as `Redis.fromEnv()` reads it: the Upstash pair, or the Vercel KV pair. */
export function isRedisConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  const url = env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;
  return Boolean(url && token);
}
