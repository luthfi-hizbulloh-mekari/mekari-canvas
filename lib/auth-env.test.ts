import { describe, expect, it } from "vitest";
import { googleSignInEnabled, readAuthEnv } from "@/lib/auth-env";

const upstash = {
  UPSTASH_REDIS_REST_URL: "https://redis.example.com",
  UPSTASH_REDIS_REST_TOKEN: "redis-token",
};
const smtp = { SMTP_USER: "canvas.sender@gmail.com", SMTP_APP_PASSWORD: "app-password" };
const google = { GOOGLE_CLIENT_ID: "client-id", GOOGLE_CLIENT_SECRET: "client-secret" };

describe("auth env on Vercel", () => {
  const vercel = { VERCEL: "1", ...upstash, ...smtp };

  it("reads SMTP credentials and leaves Google off by default", () => {
    expect(readAuthEnv({ ...vercel, ...google })).toEqual({
      google: null,
      smtp: { user: smtp.SMTP_USER, appPassword: smtp.SMTP_APP_PASSWORD },
      trustedOrigins: [],
    });
  });

  it("reads extra trusted origins from a comma-separated list", () => {
    expect(
      readAuthEnv({
        ...vercel,
        AUTH_TRUSTED_ORIGINS: " https://canvas-*-team.vercel.app , ,https://other.example.com",
      }).trustedOrigins
    ).toEqual(["https://canvas-*-team.vercel.app", "https://other.example.com"]);
  });

  it("requires the SMTP credentials", () => {
    expect(() => readAuthEnv({ ...vercel, SMTP_USER: "" })).toThrow(
      "SMTP_USER is required on Vercel"
    );
    expect(() => readAuthEnv({ ...vercel, SMTP_APP_PASSWORD: undefined })).toThrow(
      "SMTP_APP_PASSWORD is required on Vercel"
    );
  });

  it("requires Upstash, accepting the Vercel KV pair too", () => {
    expect(() => readAuthEnv({ VERCEL: "1", ...smtp })).toThrow(/Upstash Redis.*required on Vercel/);
    expect(() =>
      readAuthEnv({ VERCEL: "1", ...smtp, KV_REST_API_URL: "u", KV_REST_API_TOKEN: "t" })
    ).not.toThrow();
  });

  it("requires Google credentials only when the flag is on", () => {
    expect(() => readAuthEnv(vercel)).not.toThrow();
    expect(() => readAuthEnv({ ...vercel, GOOGLE_SIGN_IN_ENABLED: "true" })).toThrow(
      "GOOGLE_CLIENT_ID is required on Vercel"
    );
    expect(readAuthEnv({ ...vercel, ...google, GOOGLE_SIGN_IN_ENABLED: "true" }).google).toEqual({
      clientId: "client-id",
      clientSecret: "client-secret",
    });
  });
});

describe("auth env locally", () => {
  it("needs neither SMTP, Upstash nor Google credentials", () => {
    expect(readAuthEnv({})).toEqual({ google: null, smtp: null, trustedOrigins: [] });
  });

  it("uses SMTP only when both credentials are present", () => {
    expect(readAuthEnv({ SMTP_USER: smtp.SMTP_USER }).smtp).toBeNull();
    expect(readAuthEnv(smtp).smtp).toEqual({
      user: smtp.SMTP_USER,
      appPassword: smtp.SMTP_APP_PASSWORD,
    });
  });

  it("registers Google with whatever credentials are set when the flag is on", () => {
    expect(readAuthEnv({ GOOGLE_SIGN_IN_ENABLED: "true" }).google).toEqual({
      clientId: "",
      clientSecret: "",
    });
  });
});

describe("Google sign-in flag", () => {
  it("is on only for the exact value true", () => {
    expect(googleSignInEnabled({ GOOGLE_SIGN_IN_ENABLED: "true" })).toBe(true);
    expect(googleSignInEnabled({})).toBe(false);
    expect(googleSignInEnabled({ GOOGLE_SIGN_IN_ENABLED: "false" })).toBe(false);
    expect(googleSignInEnabled({ GOOGLE_SIGN_IN_ENABLED: "1" })).toBe(false);
  });
});
