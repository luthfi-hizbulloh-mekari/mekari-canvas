import { isRedisConfigured } from "@/lib/redis";

// The one place that reads Mekari sign-in env and decides what is required on Vercel
// (ADR-0018). Takes `env` so tests can pass plain objects.

type Env = Record<string, string | undefined>;

export type GoogleCredentials = { clientId: string; clientSecret: string };
export type SmtpCredentials = { user: string; appPassword: string };

export type AuthEnv = {
  /** `null` when the Google flag is off. */
  google: GoogleCredentials | null;
  /** `null` only off Vercel: Email codes are then printed to the server log. */
  smtp: SmtpCredentials | null;
  /**
   * Extra origins Better Auth accepts besides `BETTER_AUTH_URL`, from comma-separated
   * `AUTH_TRUSTED_ORIGINS` (wildcards allowed). Set for Preview so preview deployments
   * can sign in; empty in Production.
   */
  trustedOrigins: string[];
};

function onVercel(env: Env): boolean {
  return env.VERCEL === "1";
}

function requireOnVercel(env: Env, name: string): string {
  const value = env[name];
  if (value) return value;
  if (onVercel(env)) {
    throw new Error(`${name} is required on Vercel`);
  }
  return "";
}

/** Google OAuth stays available behind this flag, off by default. */
export function googleSignInEnabled(env: Env = process.env): boolean {
  return env.GOOGLE_SIGN_IN_ENABLED === "true";
}

export function readAuthEnv(env: Env = process.env): AuthEnv {
  const google = googleSignInEnabled(env)
    ? {
        clientId: requireOnVercel(env, "GOOGLE_CLIENT_ID"),
        clientSecret: requireOnVercel(env, "GOOGLE_CLIENT_SECRET"),
      }
    : null;

  const user = requireOnVercel(env, "SMTP_USER");
  const appPassword = requireOnVercel(env, "SMTP_APP_PASSWORD");
  const smtp = user && appPassword ? { user, appPassword } : null;

  if (!isRedisConfigured(env) && onVercel(env)) {
    throw new Error(
      "Upstash Redis (UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN) is required on Vercel"
    );
  }

  return { google, smtp, trustedOrigins: parseOrigins(env.AUTH_TRUSTED_ORIGINS) };
}

function parseOrigins(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}
