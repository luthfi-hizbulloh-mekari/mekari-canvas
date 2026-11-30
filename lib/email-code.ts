import nodemailer from "nodemailer";
import type { SmtpCredentials } from "@/lib/auth-env";
import { emailCodeHtml } from "@/lib/email-code-html";
import { isMekariEmail } from "@/lib/mekari-email";

// Everything about delivering an Email code (ADR-0018). Node runtime only: never import
// this from middleware.ts or a client component.

export const EMAIL_CODE_LENGTH = 6;
export const EMAIL_CODE_TTL_SECONDS = 5 * 60;
export const EMAIL_CODE_ALLOWED_ATTEMPTS = 3;
export const EMAIL_CODE_SENDS_PER_WINDOW = 3;
export const EMAIL_CODE_SEND_WINDOW_SECONDS = 60;

const SENDER_NAME = "Canvas sign-in";
// The send is awaited inside the request; nodemailer's defaults are minutes.
const SMTP_TIMEOUT_MS = 10_000;

export type EmailCodeRequest = { email: string; otp: string; type: string };

export type EmailCodeDelivery = {
  /** The Canvas URL that asked for the code, named in the email. */
  canvasUrl: string;
  /** `null` locally: the code is printed to the server log instead. */
  smtp: SmtpCredentials | null;
};

function messageText(otp: string, canvasUrl: string): string {
  const minutes = EMAIL_CODE_TTL_SECONDS / 60;
  return [
    `Your Canvas sign-in code is ${otp}`,
    "",
    `It was requested on ${canvasUrl} and expires in ${minutes} minutes.`,
    "",
    "If you didn't ask for this code, ignore this email.",
  ].join("\n");
}

/**
 * Sends a sign-in Email code to an `@mekari.com` address; anything else returns silently,
 * so the API answers the same either way. Never throws and never logs the code once SMTP
 * credentials are present: a failure can't reach the client, and "send again" recovers.
 */
export async function deliverEmailCode(
  { email, otp, type }: EmailCodeRequest,
  { canvasUrl, smtp }: EmailCodeDelivery
): Promise<void> {
  const to = email.toLowerCase();
  if (type !== "sign-in" || !isMekariEmail(to)) return;

  if (!smtp) {
    console.info(`[email code] ${to}: ${otp} (no SMTP credentials; not sent)`);
    return;
  }

  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: smtp.user, pass: smtp.appPassword },
    connectionTimeout: SMTP_TIMEOUT_MS,
    greetingTimeout: SMTP_TIMEOUT_MS,
    socketTimeout: SMTP_TIMEOUT_MS,
  });

  try {
    await transport.sendMail({
      from: { name: SENDER_NAME, address: smtp.user },
      to,
      subject: `${otp} is your Canvas code`,
      text: messageText(otp, canvasUrl),
      html: emailCodeHtml(otp, canvasUrl, EMAIL_CODE_TTL_SECONDS / 60),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`[email code] delivery to ${to} failed: ${reason}`);
  }
}

/**
 * Canvas's per-address send limit (Better Auth only limits per IP). Returns false once an
 * `@mekari.com` address has asked for more than EMAIL_CODE_SENDS_PER_WINDOW codes in the
 * window. Other addresses aren't counted; without `increment` (no auth storage) it allows.
 */
export async function allowEmailCodeSend(
  email: unknown,
  increment: ((key: string, ttl: number) => Promise<number> | number) | undefined
): Promise<boolean> {
  if (typeof email !== "string" || !increment) return true;
  const address = email.toLowerCase();
  if (!isMekariEmail(address)) return true;
  const sends = await increment(`email-code-sends:${address}`, EMAIL_CODE_SEND_WINDOW_SECONDS);
  return sends <= EMAIL_CODE_SENDS_PER_WINDOW;
}
