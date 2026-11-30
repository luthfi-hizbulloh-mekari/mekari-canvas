import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth-client", () => ({ authClient: {} }));

import { codeDigits, restoredCodeStep } from "@/app/sign-in/EmailCodeForm";

describe("codeDigits", () => {
  it("keeps all six digits of a paste with surrounding whitespace", () => {
    expect(codeDigits(" 482913")).toBe("482913");
    expect(codeDigits("482 913\n")).toBe("482913");
  });

  it("drops anything that isn't a digit", () => {
    expect(codeDigits("48a2-91")).toBe("48291");
  });

  it("stops at six digits", () => {
    expect(codeDigits("4829130")).toBe("482913");
  });
});

describe("restoredCodeStep", () => {
  const now = 1_000_000_000;
  const saved = (email: unknown, sentAt: unknown) => JSON.stringify({ step: "code", email, sentAt });

  it("restores a code step whose code is still valid", () => {
    expect(restoredCodeStep(saved("ana@mekari.com", now - 60_000), now)).toEqual({
      step: "code",
      email: "ana@mekari.com",
      sentAt: now - 60_000,
    });
  });

  it("drops a step whose code has expired", () => {
    expect(restoredCodeStep(saved("ana@mekari.com", now - 5 * 60_000), now)).toBeNull();
  });

  it("drops a sentAt in the future", () => {
    expect(restoredCodeStep(saved("ana@mekari.com", now + 1), now)).toBeNull();
  });

  it("drops anything that isn't a Mekari address", () => {
    expect(restoredCodeStep(saved("ana@gmail.com", now), now)).toBeNull();
    expect(restoredCodeStep(saved(42, now), now)).toBeNull();
  });

  it("drops missing or malformed storage", () => {
    expect(restoredCodeStep(null, now)).toBeNull();
    expect(restoredCodeStep("{not json", now)).toBeNull();
    expect(restoredCodeStep("null", now)).toBeNull();
  });
});
