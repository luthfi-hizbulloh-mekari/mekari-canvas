import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  devBypassEmail: vi.fn(),
  getSession: vi.fn(),
  validateBearerToken: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: mocks.getSession } },
}));
vi.mock("@/lib/dev-bypass", () => ({
  devBypassEmail: mocks.devBypassEmail,
}));
vi.mock("@/lib/token-store", () => ({
  validateBearerToken: mocks.validateBearerToken,
}));

import {
  getPublisherEmail,
  getPublisherIdentity,
  getSessionPublisherEmail,
  getTokenPublisherEmail,
} from "@/lib/publisher-session";

describe("publisher identity resolution", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.devBypassEmail.mockReturnValue(null);
    mocks.getSession.mockResolvedValue(null);
    mocks.validateBearerToken.mockResolvedValue(null);
  });

  it("treats the local development bypass as session-authenticated", async () => {
    mocks.devBypassEmail.mockReturnValue("dev@mekari.com");

    await expect(getPublisherIdentity(new Request("http://localhost"))).resolves.toEqual({
      email: "dev@mekari.com",
      via: "session",
    });
    expect(mocks.validateBearerToken).not.toHaveBeenCalled();
    expect(mocks.getSession).not.toHaveBeenCalled();
  });

  it("identifies a valid Bearer token without re-reading auth in the route", async () => {
    mocks.validateBearerToken.mockResolvedValue("agent@mekari.com");
    const request = new Request("http://localhost", {
      headers: { authorization: "Bearer publisher-token" },
    });

    await expect(getPublisherIdentity(request)).resolves.toEqual({
      email: "agent@mekari.com",
      via: "token",
    });
    expect(mocks.validateBearerToken).toHaveBeenCalledWith("publisher-token");
    expect(mocks.getSession).not.toHaveBeenCalled();
  });

  it("identifies a valid browser session", async () => {
    mocks.getSession.mockResolvedValue({ user: { email: "Browser@Mekari.com" } });

    await expect(getPublisherIdentity(new Request("http://localhost"))).resolves.toEqual({
      email: "browser@mekari.com",
      via: "session",
    });
  });

  it("keeps getPublisherEmail as the email-only compatibility wrapper", async () => {
    mocks.validateBearerToken.mockResolvedValue("agent@mekari.com");
    const request = new Request("http://localhost", {
      headers: { authorization: "Bearer publisher-token" },
    });

    await expect(getPublisherEmail(request)).resolves.toBe("agent@mekari.com");
  });
});

describe("token-only identity resolution", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.devBypassEmail.mockReturnValue(null);
    mocks.getSession.mockResolvedValue(null);
    mocks.validateBearerToken.mockResolvedValue(null);
  });

  it("returns the token owner for a valid Bearer token", async () => {
    mocks.validateBearerToken.mockResolvedValue("agent@mekari.com");
    const request = new Request("http://localhost", {
      headers: { authorization: "Bearer publisher-token" },
    });

    await expect(getTokenPublisherEmail(request)).resolves.toBe("agent@mekari.com");
    expect(mocks.validateBearerToken).toHaveBeenCalledWith("publisher-token");
  });

  it("returns null without an Authorization header", async () => {
    await expect(getTokenPublisherEmail(new Request("http://localhost"))).resolves.toBeNull();
    expect(mocks.validateBearerToken).not.toHaveBeenCalled();
  });

  it("ignores the browser session and the local development bypass", async () => {
    mocks.devBypassEmail.mockReturnValue("dev@mekari.com");
    mocks.getSession.mockResolvedValue({ user: { email: "browser@mekari.com" } });

    await expect(getTokenPublisherEmail(new Request("http://localhost"))).resolves.toBeNull();
    expect(mocks.getSession).not.toHaveBeenCalled();
    expect(mocks.devBypassEmail).not.toHaveBeenCalled();
  });
});

describe("unreadable session cookie", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.devBypassEmail.mockReturnValue(null);
  });

  it("reads as signed out instead of throwing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mocks.getSession.mockRejectedValue(new Error("Invalid Base64 character: ."));
    const req = new Request("http://localhost", {
      headers: { cookie: "better-auth.session_token=old.sig" },
    });

    await expect(getSessionPublisherEmail(req)).resolves.toBeNull();
    await expect(getPublisherIdentity(req)).resolves.toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Invalid Base64"));
    warn.mockRestore();
  });

  it("strips leftover session_data cookies before calling getSession", async () => {
    mocks.getSession.mockResolvedValue({ user: { email: "peer@mekari.com" } });
    const req = new Request("http://localhost", {
      headers: {
        cookie:
          "__Secure-better-auth.session_token=new.tok; __Secure-better-auth.session_data=old.jwe.cookie",
      },
    });

    await expect(getSessionPublisherEmail(req)).resolves.toBe("peer@mekari.com");
    const [{ headers }] = mocks.getSession.mock.calls[0];
    expect(headers.get("cookie")).toBe("__Secure-better-auth.session_token=new.tok");
  });
});
