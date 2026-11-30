# Email code for Mekari sign-in

Partially supersedes ADR-0003 (Google OAuth becomes optional; sessions are no longer stateless).

After a security incident in late 2026, Mekari's Google Workspace admin blocked unapproved third-party apps. That includes "Sign in with Google" for Canvas's personal-GCP OAuth client, so `@mekari.com` accounts get `admin_policy_enforced` and nobody can complete **Mekari sign-in**. **Mekari sign-in** now means proving control of an `@mekari.com` mailbox: Canvas emails a six-digit **Email code** and the person types it back on `/sign-in`. Google OAuth stays in the code behind an env flag, off by default, so it can come back without a code change if IT trusts the client.

**Flow:** `/sign-in` asks for the part before the @, with `@mekari.com` fixed after it, then shows a six-digit input on the same page, with "send again" (unlocks after 60 seconds) and "use a different address". The return-to-Short-link behaviour from ADR-0016 is unchanged. The code is stored hashed, expires after 5 minutes, and allows 3 wrong tries. Each address can request at most 3 codes per minute. An address outside `@mekari.com` that reaches the API gets the same "check your inbox" response and no email. Implemented with Better Auth's `emailOTP` plugin; the existing server-side `@mekari.com` guards (user and session create hooks) stay.

**Storage:** codes, rate-limit counters, and sessions live in Upstash Redis as Better Auth `secondaryStorage`. A code has to survive between two requests that can land on different Vercel instances, and Better Auth's stateless cookie sessions turn off as soon as `secondaryStorage` is configured. Sessions stay 30 days; Sign out now revokes server-side. Identity is still keyed on the lowercased email everywhere (**Published by**, **My Shares**, **Publisher API tokens**); Better Auth's user id is not used, so the in-memory user adapter stays.

**Sender:** a dedicated personal Gmail account owned by Luthfi, sending over SMTP (nodemailer) with an app password. Free, no domain needed, and Gmail signs the mail as gmail.com so it lands in Mekari Gmail; about 500 sends a day is plenty. The email is deliberately restrained so it doesn't look like phishing: sender name "Canvas sign-in", subject "`<code>` is your Canvas code", a short body naming the requesting URL and the 5-minute expiry. It is sent as plain text plus a simple HTML version: a text-only "Canvas" wordmark (no "Mekari", so a personal Gmail doesn't pass as an official Mekari sender), the code in large monospace, no images, buttons, links, or web fonts. Credentials live only in Vercel env (`SMTP_USER`, `SMTP_APP_PASSWORD`). Missing SMTP or Upstash env fails on Vercel; locally, codes are printed to the server log and stored in memory, and `DEV_AUTH_BYPASS` remains the usual path.

**Considered options:**

- *Ask IT to mark the OAuth client Trusted* — the cleanest fix and still worth doing, but it's IT's call and timeline. The Google flag keeps this open.
- *Corporate SSO (OIDC)* — needs the same IT app registration.
- *Magic link instead of a code* — rejected; Workspace link scanning can use up a one-time link before the person clicks it.
- *Cloudflare Access with one-time PIN* — needs a custom domain on Cloudflare; `*.vercel.app` can't be proxied.
- *Allowlist the VPN's public IP* — rejected; the Mekari OpenVPN is split-tunnel (only Mekari, AWS and Alibaba ranges are routed), so Vercel sees each person's home IP. It also proves only network location, not who is publishing.
- *Resend / Brevo as sender* — Resend needs a verified domain to email anyone else; Brevo with a gmail.com From fails DMARC alignment.
- *Workspace Directory API to allow only real users* — needs the same admin approval that is blocked.

**Consequences:** existing cookie sessions stop working at cutover and everyone signs in once more with an Email code. This is a single cutover with an internal note, like ADR-0016. Anyone who can read an `@mekari.com` mailbox can sign in as that address, including shared mailboxes and Google Groups (which may have external members); accepted as a known gap. Canvas now depends on a personal Gmail account staying active: if Google suspends it, re-enable the Google flag or move to Resend with a domain. Agents, the Skill package, Setup codes, and Publisher API tokens don't change. Luthfi informs Mekari security of the change and the sender address.
