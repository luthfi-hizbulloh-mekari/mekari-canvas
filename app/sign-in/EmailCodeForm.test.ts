import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth-client", () => ({ authClient: {} }));

import { codeDigits } from "@/app/sign-in/EmailCodeForm";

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
