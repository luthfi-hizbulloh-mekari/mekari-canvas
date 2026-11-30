import { auth } from "@/lib/auth";
import { getSessionPublisherEmail } from "@/lib/publisher-session";

export const dynamic = "force-dynamic";

function redirectTo(location: string, setCookies: string[] = []): Response {
  // Relative: BETTER_AUTH_URL may point a preview deployment at production.
  const headers = new Headers({ location, "cache-control": "no-store" });
  for (const cookie of setCookies) headers.append("set-cookie", cookie);
  return new Response(null, { status: 302, headers });
}

/** Clears a session cookie that has no session behind it, then goes to /sign-in. */
export async function GET(req: Request) {
  // Only a dead session is cleared, so a link here can't sign anyone out.
  if (await getSessionPublisherEmail(req)) return redirectTo("/");

  try {
    const { headers } = await auth.api.signOut({ headers: req.headers, returnHeaders: true });
    return redirectTo("/sign-in", headers.getSetCookie());
  } catch {
    // Better Auth can throw on the very cookie this route exists to clear.
    return redirectTo("/sign-in", expireBetterAuthCookies(req));
  }
}

/** Expires every Better Auth cookie the browser sent, whatever its state. */
function expireBetterAuthCookies(req: Request): string[] {
  const names = (req.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.split("=")[0]?.trim() ?? "")
    .filter((name) => name.includes("better-auth."));
  return names.map((name) => {
    const secure = name.startsWith("__Secure-") ? "; Secure" : "";
    return `${name}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax${secure}`;
  });
}
