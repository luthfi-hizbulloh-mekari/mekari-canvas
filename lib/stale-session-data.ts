// Leftover `better-auth.session_data` cookies from the stateless sessions before ADR-0018.
// Better Auth's `getSession` still tries to base64url-decode `session_data` even with
// `cookieCache` disabled, throwing on the dots in an old JWE cookie and trapping browsers
// in a sign-in loop on Short links.

const SESSION_DATA_COOKIE = /^(?:__Secure-)?better-auth\.session_data(?:\.\d+)?$/;

function cookieEntries(cookieHeader: string | null): Array<{ raw: string; name: string }> {
  if (!cookieHeader) return [];
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((raw) => {
      const eq = raw.indexOf("=");
      const name = (eq === -1 ? raw : raw.slice(0, eq)).trim();
      return { raw, name };
    });
}

/** Names of any `session_data` cookies (including `__Secure-` and chunked variants) in the header. */
export function sessionDataCookieNames(cookieHeader: string | null): string[] {
  const seen = new Set<string>();
  for (const { name } of cookieEntries(cookieHeader)) {
    if (SESSION_DATA_COOKIE.test(name)) seen.add(name);
  }
  return [...seen];
}

/** Returns headers with any `session_data` cookies removed; returns `headers` unchanged if none. */
export function stripSessionDataCookies(headers: Headers): Headers {
  const cookieHeader = headers.get("cookie");
  if (!cookieHeader || sessionDataCookieNames(cookieHeader).length === 0) return headers;

  const kept = cookieEntries(cookieHeader)
    .filter(({ name }) => !SESSION_DATA_COOKIE.test(name))
    .map(({ raw }) => raw);

  const next = new Headers(headers);
  if (kept.length > 0) next.set("cookie", kept.join("; "));
  else next.delete("cookie");
  return next;
}

/** `Set-Cookie` headers that expire every `session_data` cookie present on the request. */
export function expireSessionDataCookies(cookieHeader: string | null): string[] {
  return sessionDataCookieNames(cookieHeader).map((name) => {
    const secure = name.startsWith("__Secure-") ? "; Secure" : "";
    return `${name}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax${secure}`;
  });
}
