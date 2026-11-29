import { Redis } from "@upstash/redis";
import type { BetterAuthOptions } from "better-auth";
import { isRedisConfigured } from "@/lib/redis";

type SecondaryStorage = NonNullable<BetterAuthOptions["secondaryStorage"]>;

// Better Auth's own keys are bare session tokens and `<ip>|<path>`; keep them apart from
// the rest of Canvas's `canvas:` keys.
const KEY_PREFIX = "canvas:auth:";

function prefixed(key: string): string {
  return `${KEY_PREFIX}${key}`;
}

/**
 * Better Auth `secondaryStorage` in Upstash Redis (ADR-0018): Email codes, rate-limit
 * counters and sessions, shared by every Vercel instance. `undefined` when Upstash isn't
 * configured (local dev: in-memory, single server).
 */
export function authSecondaryStorage(): SecondaryStorage | undefined {
  if (!isRedisConfigured()) return undefined;
  // Own client: the shared one parses JSON on read, and Better Auth expects back the exact
  // strings it wrote.
  const redis = Redis.fromEnv({ automaticDeserialization: false });

  return {
    get: (key) => redis.get<string>(prefixed(key)),
    set: async (key, value, ttl) => {
      if (ttl) await redis.set(prefixed(key), value, { ex: ttl });
      else await redis.set(prefixed(key), value);
    },
    delete: async (key) => {
      await redis.del(prefixed(key));
    },
    // Consumes an Email code atomically, so two guesses on different instances can't both
    // read it with the same try count.
    getAndDelete: (key) => redis.getdel<string>(prefixed(key)),
    // TTL only on creation, so the window is fixed from the first hit.
    increment: async (key, ttl) => {
      const results = await redis
        .multi()
        .set(prefixed(key), 0, { ex: ttl, nx: true })
        .incr(prefixed(key))
        .exec();
      return Number(results[1]);
    },
  };
}
