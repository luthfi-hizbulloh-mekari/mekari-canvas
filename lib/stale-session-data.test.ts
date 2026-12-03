import { describe, expect, it } from "vitest";
import {
  expireSessionDataCookies,
  sessionDataCookieNames,
  stripSessionDataCookies,
} from "@/lib/stale-session-data";

describe("stale session_data cookie helpers", () => {
  it("finds plain, __Secure-, and chunked session_data cookie names without duplicates", () => {
    const header = [
      "__Secure-better-auth.session_token=tok.sig",
      "__Secure-better-auth.session_data=a.b.c.d.e",
      "__Secure-better-auth.session_data.0=chunk0",
      "better-auth.session_data=x.y.z",
      "__Secure-better-auth.session_data=dup",
      "other=1",
    ].join("; ");

    expect(sessionDataCookieNames(header)).toEqual([
      "__Secure-better-auth.session_data",
      "__Secure-better-auth.session_data.0",
      "better-auth.session_data",
    ]);
  });

  it("returns the original Headers instance when no session_data cookie is present", () => {
    const headers = new Headers({ cookie: "better-auth.session_token=tok.sig; other=1" });
    expect(stripSessionDataCookies(headers)).toBe(headers);
  });

  it("strips only session_data cookies while keeping session_token and other cookies", () => {
    const headers = new Headers({
      cookie:
        "__Secure-better-auth.session_token=tok.sig; __Secure-better-auth.session_data=a.b.c; other=1",
      "x-test": "keep",
    });

    const stripped = stripSessionDataCookies(headers);
    expect(stripped).not.toBe(headers);
    expect(stripped.get("cookie")).toBe("__Secure-better-auth.session_token=tok.sig; other=1");
    expect(stripped.get("x-test")).toBe("keep");
  });

  it("deletes the cookie header if session_data was the only cookie", () => {
    const headers = new Headers({ cookie: "better-auth.session_data=a.b.c" });
    expect(stripSessionDataCookies(headers).get("cookie")).toBeNull();
  });

  it("builds Set-Cookie expiry headers preserving Secure only for __Secure- names", () => {
    expect(
      expireSessionDataCookies(
        "__Secure-better-auth.session_token=tok; __Secure-better-auth.session_data=a.b.c; better-auth.session_data.0=d.e"
      )
    ).toEqual([
      "__Secure-better-auth.session_data=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax; Secure",
      "better-auth.session_data.0=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax",
    ]);
  });
});
