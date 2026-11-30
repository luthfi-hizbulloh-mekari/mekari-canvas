import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionPublisherEmail: vi.fn(),
  redirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT ${path}`);
  }),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: "better-auth.session_token=stale" }),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/publisher-session", () => ({
  getSessionPublisherEmail: mocks.getSessionPublisherEmail,
}));
vi.mock("@/app/HomePage", () => ({ default: () => null }));

import Page from "@/app/page";
import HomePage from "@/app/HomePage";

describe("homepage session check", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the homepage for a valid session", async () => {
    mocks.getSessionPublisherEmail.mockResolvedValue("someone@mekari.com");

    const element = await Page();

    expect(element.type).toBe(HomePage);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("sends a session cookie with no session behind it to be cleared", async () => {
    mocks.getSessionPublisherEmail.mockResolvedValue(null);

    await expect(Page()).rejects.toThrow("NEXT_REDIRECT /sign-in/stale");
    const [{ headers }] = mocks.getSessionPublisherEmail.mock.calls[0];
    expect(headers.get("cookie")).toContain("better-auth.session_token=stale");
  });
});
