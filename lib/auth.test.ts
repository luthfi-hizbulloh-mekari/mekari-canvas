import { beforeEach, describe, expect, it, vi } from "vitest";

// Wiring test: the real Better Auth instance, with in-memory auth storage and no SMTP, so
// Email codes land in the server log.
const memory = vi.hoisted(() => {
  for (const key of ["VERCEL", "SMTP_USER", "SMTP_APP_PASSWORD", "GOOGLE_SIGN_IN_ENABLED"]) {
    delete process.env[key];
  }
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
  return new Map<string, string>();
});

vi.mock("@/lib/auth-storage", () => ({
  authSecondaryStorage: () => ({
    get: (key: string) => memory.get(key) ?? null,
    set: (key: string, value: string) => {
      memory.set(key, value);
    },
    delete: (key: string) => {
      memory.delete(key);
    },
    getAndDelete: (key: string) => {
      const value = memory.get(key) ?? null;
      memory.delete(key);
      return value;
    },
    increment: (key: string) => {
      const next = Number(memory.get(key) ?? 0) + 1;
      memory.set(key, String(next));
      return next;
    },
  }),
}));

import { auth } from "@/lib/auth";

const ORIGIN = "http://localhost:3000";
let logged: string[] = [];

function post(path: string, body: unknown, extraHeaders: Record<string, string> = {}): Promise<Response> {
  return auth.handler(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, ...extraHeaders },
      body: JSON.stringify(body),
    })
  );
}

function sendCode(email: string): Promise<Response> {
  return post("/email-otp/send-verification-otp", { email, type: "sign-in" });
}

function lastCode(): string {
  const match = logged.at(-1)?.match(/: (\d{6}) /);
  if (!match) throw new Error("no Email code logged");
  return match[1];
}

describe("Mekari sign-in with an Email code", () => {
  beforeEach(() => {
    memory.clear();
    logged = [];
    vi.spyOn(console, "info").mockImplementation((message: string) => {
      logged.push(message);
    });
  });

  it("signs in with the emailed code and keeps the session in auth storage", async () => {
    const sent = await sendCode("Someone@Mekari.com");
    expect(sent.status).toBe(200);
    const code = lastCode();

    const wrong = await post("/sign-in/email-otp", {
      email: "someone@mekari.com",
      otp: code === "000000" ? "111111" : "000000",
    });
    expect(wrong.status).toBe(400);
    expect((await wrong.json()).code).toBe("INVALID_OTP");

    const signedIn = await post("/sign-in/email-otp", { email: "someone@mekari.com", otp: code });
    expect(signedIn.status).toBe(200);
    const { token, user } = await signedIn.json();
    expect(user.email).toBe("someone@mekari.com");
    expect(signedIn.headers.getSetCookie().join(";")).toContain("better-auth.session_token=");
    expect(JSON.parse(memory.get(token)!).user.email).toBe("someone@mekari.com");
  });

  it("refuses a 4th code request for an address without replacing the delivered code", async () => {
    for (let i = 0; i < 3; i++) {
      expect((await sendCode("someone@mekari.com")).status).toBe(200);
    }
    const delivered = lastCode();

    const refused = await sendCode("someone@mekari.com");
    expect(refused.status).toBe(429);
    expect(logged).toHaveLength(3);

    const signedIn = await post("/sign-in/email-otp", {
      email: "someone@mekari.com",
      otp: delivered,
    });
    expect(signedIn.status).toBe(200);
  });

  it("answers a non-Mekari address the same way and sends nothing", async () => {
    const sent = await sendCode("someone@gmail.com");

    expect(sent.status).toBe(200);
    expect(await sent.json()).toEqual({ success: true });
    expect(logged).toEqual([]);
  });

  it("disables the emailOTP endpoints Mekari sign-in doesn't use", async () => {
    await sendCode("someone@mekari.com");

    const check = await post("/email-otp/check-verification-otp", {
      email: "someone@mekari.com",
      otp: lastCode(),
      type: "sign-in",
    });

    expect(check.status).toBe(404);
  });

  it("doesn't offer Google sign-in while the flag is off", async () => {
    const google = await post("/sign-in/social", { provider: "google", callbackURL: "/" });

    expect(google.status).toBeGreaterThanOrEqual(400);
  });

  it("expires leftover stateless session_data cookies when signing in with an Email code", async () => {
    await sendCode("someone@mekari.com");
    const code = lastCode();

    const signedIn = await post(
      "/sign-in/email-otp",
      { email: "someone@mekari.com", otp: code },
      {
        cookie:
          "__Secure-better-auth.session_data=old.jwe.value; better-auth.session_data=legacy.jwe",
      }
    );

    expect(signedIn.status).toBe(200);
    const setCookies = signedIn.headers.getSetCookie();
    expect(setCookies.some((c) => c.startsWith("better-auth.session_token="))).toBe(true);
    expect(
      setCookies.some(
        (c) =>
          c.startsWith("__Secure-better-auth.session_data=;") &&
          c.includes("Max-Age=0") &&
          c.includes("Secure")
      )
    ).toBe(true);
    expect(
      setCookies.some(
        (c) => c.startsWith("better-auth.session_data=;") && c.includes("Max-Age=0")
      )
    ).toBe(true);
  });
});
