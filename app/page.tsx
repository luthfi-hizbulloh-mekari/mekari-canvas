import { headers } from "next/headers";
import { redirect } from "next/navigation";
import HomePage from "@/app/HomePage";
import { getSessionPublisherEmail } from "@/lib/publisher-session";
import { STALE_SESSION_PATH } from "@/lib/sign-in-return";

// The middleware only checks that a session cookie exists. A cookie with no session behind
// it (cutover to Redis sessions, sign-out elsewhere, a Redis flush) would load this page
// signed out with no way to /sign-in, so check the session here.
export default async function Page() {
  if (!(await getSessionPublisherEmail({ headers: await headers() }))) {
    redirect(STALE_SESSION_PATH);
  }
  return <HomePage />;
}
