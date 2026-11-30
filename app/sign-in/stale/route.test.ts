import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionPublisherEmail: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ auth: { api: { signOut: mocks.signOut } } }));
vi.mock("@/lib/publisher-session", () => ({
  getSessionPublisherEmail: mocks.getSessionPublisherEmail,
}));

import { GET } from "@/app/sign-in/stale/route";

const EXPIRED = [
  "better-auth.session_token=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax",
  "better-auth.session_data=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax",
];

function request(): Request {
  return new Request("http://localhost/sign-in/stale", {
    headers: { cookie: "better-auth.session_token=stale" },
  });
}

describe("stale session cookie", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    const headers = new Headers();
    for (const cookie of EXPIRED) headers.append("set-cookie", cookie);
    mocks.signOut.mockResolvedValue({ headers, response: { success: true } });
  });

  it("clears the Better Auth cookies and redirects to /sign-in", async () => {
    mocks.getSessionPublisherEmail.mockResolvedValue(null);

    const response = await GET(request());

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/sign-in");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.getSetCookie()).toEqual(EXPIRED);
    expect(mocks.signOut).toHaveBeenCalledWith(
      expect.objectContaining({ returnHeaders: true })
    );
  });

  it("leaves a valid session alone and goes home", async () => {
    mocks.getSessionPublisherEmail.mockResolvedValue("someone@mekari.com");

    const response = await GET(request());

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("expires every Better Auth cookie itself when sign-out throws", async () => {
    mocks.getSessionPublisherEmail.mockResolvedValue(null);
    mocks.signOut.mockRejectedValue(new Error("Invalid Base64 character: ."));

    const response = await GET(
      new Request("https://canvas.example.com/sign-in/stale", {
        headers: {
          cookie:
            "__Secure-better-auth.session_token=old.sig; __Secure-better-auth.session_data=a.b.c; other=1",
        },
      })
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/sign-in");
    expect(response.headers.getSetCookie()).toEqual([
      "__Secure-better-auth.session_token=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax; Secure",
      "__Secure-better-auth.session_data=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax; Secure",
    ]);
  });
});
