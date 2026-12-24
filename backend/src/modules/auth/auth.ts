import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import type { Db, MongoClient } from "mongodb";

export const roles = ["user", "landlord", "broker", "admin"] as const;
export type Role = (typeof roles)[number];
export const isRole = (value: unknown): value is Role => roles.some((role) => role === value);

type AuthOptions = {
  client: MongoClient;
  db: Db;
  secret: string;
  /** The public address of the website, which passes /api on to this server. */
  baseURL: string;
  ipHeader?: string;
  rateLimit?: boolean;
  /** Only when there is an OAuth client for "Continue with Google". */
  google?: { clientId: string; clientSecret: string };
};

export function createAuth(options: AuthOptions) {
  const { client, db, secret, baseURL, google } = options;
  const { ipHeader = "x-forwarded-for", rateLimit = true } = options;
  return betterAuth({
    appName: "Domroy",
    secret,
    baseURL,
    basePath: "/api/auth",
    trustedOrigins: [baseURL],
    database: mongodbAdapter(db, { client }),
    // 15 characters is the OWASP minimum when there is no second factor.
    emailAndPassword: { enabled: true, minPasswordLength: 15, maxPasswordLength: 128 },
    // People can choose the Google account each time, because phones and computers are shared.
    socialProviders: google ? { google: { ...google, prompt: "select_account" } } : {},
    account: {
      encryptOAuthTokens: true,
      // Emails of password accounts are never checked. Without this rule, someone could sign up
      // with another person's email and share the account when that person comes in with Google.
      accountLinking: { requireLocalEmailVerified: true },
    },
    user: {
      additionalFields: {
        // input: false means that nobody can send a role when signing up or updating a profile.
        role: { type: "string", required: false, defaultValue: "user", input: false },
      },
    },
    rateLimit: {
      enabled: rateLimit,
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 10 },
        "/sign-in/social": { window: 60, max: 20 },
        "/sign-up/email": { window: 3600, max: 20 },
      },
    },
    advanced: {
      ipAddress: { ipAddressHeaders: [ipHeader] },
      // Already the default, except in tests. Said here so the tests check the same rules.
      disableOriginCheck: false,
    },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
