import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins/email-otp";
import { readAuthEnv } from "@/lib/auth-env";
import { authSecret } from "@/lib/auth-secret";
import { authSecondaryStorage } from "@/lib/auth-storage";
import {
  allowEmailCodeSend,
  deliverEmailCode,
  EMAIL_CODE_ALLOWED_ATTEMPTS,
  EMAIL_CODE_LENGTH,
  EMAIL_CODE_TTL_SECONDS,
} from "@/lib/email-code";
import { isMekariEmail } from "@/lib/mekari-email";
import { sessionDataCookieNames } from "@/lib/stale-session-data";

const THIRTY_DAYS = 60 * 60 * 24 * 30;
const SEND_EMAIL_CODE_PATH = "/email-otp/send-verification-otp";

// emailOTP endpoints Mekari sign-in doesn't use. check-verification-otp would also test a
// code without consuming it, with a non-atomic try counter.
const UNUSED_EMAIL_OTP_PATHS = [
  "/email-otp/check-verification-otp",
  "/email-otp/verify-email",
  "/email-otp/request-password-reset",
  "/forget-password/email-otp",
  "/email-otp/reset-password",
  "/email-otp/request-email-change",
  "/email-otp/change-email",
];

const env = readAuthEnv();
const secondaryStorage = authSecondaryStorage();

function rejectNonMekariEmail(email: string | undefined | null): void {
  if (!isMekariEmail(email)) {
    throw new APIError("FORBIDDEN", {
      message: "Only @mekari.com addresses can sign in",
    });
  }
}

export const auth = betterAuth({
  secret: authSecret(),
  baseURL: process.env.BETTER_AUTH_URL,
  trustedOrigins: env.trustedOrigins,
  // Sessions, Email codes and rate-limit counters (ADR-0018).
  secondaryStorage,
  session: {
    expiresIn: THIRTY_DAYS,
  },
  socialProviders: env.google ? { google: { ...env.google, hd: "mekari.com" } } : {},
  disabledPaths: UNUSED_EMAIL_OTP_PATHS,
  hooks: {
    // Per-address send limit. Here, not in the send function: the send endpoint stores the
    // new code before sending, so a refusal there would kill the code already delivered.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== SEND_EMAIL_CODE_PATH) return;
      if (!(await allowEmailCodeSend(ctx.body?.email, secondaryStorage?.increment))) {
        throw new APIError("TOO_MANY_REQUESTS", {
          message: "Too many codes requested for this address. Wait a minute and try again.",
        });
      }
    }),
    // Drop any leftover pre-ADR-0018 stateless `session_data` cookie when a new session is
    // issued, since Better Auth's `setCookieCache` returns early with cookieCache disabled.
    after: createAuthMiddleware(async (ctx) => {
      if (!ctx.context.newSession) return;
      for (const name of sessionDataCookieNames(ctx.headers?.get("cookie") ?? null)) {
        ctx.setCookie(name, "", {
          ...ctx.context.authCookies.sessionData.attributes,
          secure: name.startsWith("__Secure-"),
          maxAge: 0,
        });
      }
    }),
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          rejectNonMekariEmail(user.email);
        },
      },
    },
    session: {
      create: {
        before: async (session, ctx) => {
          if (!ctx) return false;
          const user = await ctx.context.internalAdapter.findUserById(session.userId);
          rejectNonMekariEmail(user?.email);
        },
      },
    },
  },
  plugins: [
    emailOTP({
      otpLength: EMAIL_CODE_LENGTH,
      expiresIn: EMAIL_CODE_TTL_SECONDS,
      allowedAttempts: EMAIL_CODE_ALLOWED_ATTEMPTS,
      storeOTP: "hashed",
      // Per client IP and path, on sending and on signing in with a code.
      rateLimit: { window: 60, max: 10 },
      // No disableSignUp: with the in-memory user adapter, every sign-in on a fresh
      // instance is a sign-up.
      sendVerificationOTP: (data, ctx) =>
        deliverEmailCode(data, {
          canvasUrl: ctx?.request ? new URL(ctx.request.url).origin : (process.env.BETTER_AUTH_URL ?? ""),
          smtp: env.smtp,
        }),
    }),
    nextCookies(),
  ],
});
