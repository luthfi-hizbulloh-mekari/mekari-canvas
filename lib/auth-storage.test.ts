import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const upstash = vi.hoisted(() => {
  const transaction = { set: vi.fn(), incr: vi.fn(), exec: vi.fn() };
  return {
    fromEnv: vi.fn(),
    client: {
      get: vi.fn(),
      set: vi.fn(),
      del: vi.fn(),
      getdel: vi.fn(),
      multi: vi.fn(),
    },
    transaction,
  };
});

vi.mock("@upstash/redis", () => ({
  Redis: { fromEnv: upstash.fromEnv },
}));

import { authSecondaryStorage } from "@/lib/auth-storage";

function configuredStorage() {
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.com");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "redis-token");
  const storage = authSecondaryStorage();
  if (!storage) throw new Error("expected auth storage");
  return storage;
}

describe("auth secondary storage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    upstash.fromEnv.mockReturnValue(upstash.client);
    upstash.client.multi.mockReturnValue(upstash.transaction);
    upstash.transaction.set.mockReturnValue(upstash.transaction);
    upstash.transaction.incr.mockReturnValue(upstash.transaction);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is absent when Upstash isn't configured", () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    vi.stubEnv("KV_REST_API_URL", "");
    vi.stubEnv("KV_REST_API_TOKEN", "");

    expect(authSecondaryStorage()).toBeUndefined();
    expect(upstash.fromEnv).not.toHaveBeenCalled();
  });

  it("uses its own client that returns stored strings unparsed", () => {
    configuredStorage();

    expect(upstash.fromEnv).toHaveBeenCalledWith({ automaticDeserialization: false });
  });

  it("prefixes every key with canvas:auth:", async () => {
    const storage = configuredStorage();
    upstash.client.get.mockResolvedValue('{"session":{}}');

    await expect(storage.get("session-token")).resolves.toBe('{"session":{}}');
    await storage.delete("session-token");

    expect(upstash.client.get).toHaveBeenCalledWith("canvas:auth:session-token");
    expect(upstash.client.del).toHaveBeenCalledWith("canvas:auth:session-token");
  });

  it("passes the TTL on set as EX seconds, and none without one", async () => {
    const storage = configuredStorage();

    await storage.set("verification:sign-in-otp-a@mekari.com", "hash:0", 300);
    await storage.set("active-sessions-user", "[]");

    expect(upstash.client.set).toHaveBeenNthCalledWith(
      1,
      "canvas:auth:verification:sign-in-otp-a@mekari.com",
      "hash:0",
      { ex: 300 }
    );
    expect(upstash.client.set).toHaveBeenNthCalledWith(2, "canvas:auth:active-sessions-user", "[]");
  });

  it("gets and deletes in one GETDEL", async () => {
    const storage = configuredStorage();
    upstash.client.getdel.mockResolvedValueOnce("hash:1").mockResolvedValueOnce(null);

    await expect(storage.getAndDelete!("verification:code")).resolves.toBe("hash:1");
    await expect(storage.getAndDelete!("verification:code")).resolves.toBeNull();
    expect(upstash.client.getdel).toHaveBeenCalledWith("canvas:auth:verification:code");
    expect(upstash.client.get).not.toHaveBeenCalled();
    expect(upstash.client.del).not.toHaveBeenCalled();
  });

  it("increments atomically, setting the TTL only when the counter is created", async () => {
    const storage = configuredStorage();
    upstash.transaction.exec.mockResolvedValue(["OK", 1]);

    await expect(storage.increment!("127.0.0.1|/sign-in/email-otp", 60)).resolves.toBe(1);

    expect(upstash.client.multi).toHaveBeenCalledTimes(1);
    expect(upstash.transaction.set).toHaveBeenCalledWith(
      "canvas:auth:127.0.0.1|/sign-in/email-otp",
      0,
      { ex: 60, nx: true }
    );
    expect(upstash.transaction.incr).toHaveBeenCalledWith(
      "canvas:auth:127.0.0.1|/sign-in/email-otp"
    );

    upstash.transaction.exec.mockResolvedValue([null, 4]);
    await expect(storage.increment!("127.0.0.1|/sign-in/email-otp", 60)).resolves.toBe(4);
  });
});
