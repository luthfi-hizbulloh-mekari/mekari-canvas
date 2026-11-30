import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    emailOtp: { sendVerificationOtp: vi.fn() },
    signIn: { emailOtp: vi.fn(), social: vi.fn() },
  },
}));

import SignInPage from "@/app/sign-in/page";

describe("sign-in page", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("names Mekari sign-in and points agents at the read subcommand", () => {
    const markup = renderToStaticMarkup(<SignInPage />);

    expect(markup).toContain("Mekari sign-in");
    expect(markup).not.toContain("Publisher sign-in");
    expect(markup).toContain("/mekari-canvas read");
  });

  it("asks for the part before a fixed @mekari.com and offers to send a code", () => {
    const markup = renderToStaticMarkup(<SignInPage />);

    expect(markup).toContain('<span class="sign-in-suffix">@mekari.com</span>');
    expect(markup).toContain("Send code");
    expect(markup).not.toContain("Google Workspace");
  });

  it("shows the Google button only with the flag on", () => {
    vi.stubEnv("GOOGLE_SIGN_IN_ENABLED", "");
    expect(renderToStaticMarkup(<SignInPage />)).not.toContain("Continue with Google");

    vi.stubEnv("GOOGLE_SIGN_IN_ENABLED", "true");
    expect(renderToStaticMarkup(<SignInPage />)).toContain("Continue with Google");
  });
});
