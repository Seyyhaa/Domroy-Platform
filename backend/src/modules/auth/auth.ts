import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import type { Db, MongoClient } from "mongodb";
import type { Mailer } from "../mail/mailer.js";
import { confirmEmail, resetPassword } from "../mail/messages.js";
import { forgetPerson } from "./forget.js";

export const roles = ["user", "landlord", "broker", "admin"] as const;
export type Role = (typeof roles)[number];
export const isRole = (value: unknown): value is Role => roles.some((role) => role === value);

const JUST_NOW = 10 * 60 * 1000;

type AuthOptions = {
  client: MongoClient;
  db: Db;
  secret: string;
  /** The public address of the website, which passes /api on to this server. */
  baseURL: string;
  ipHeader?: string;
  rateLimit?: boolean;
  /** Without it, nobody can reset a password or confirm an email address. */
  mailer?: Mailer;
  /** Only when there is an OAuth client for "Continue with Google". */
  google?: { clientId: string; clientSecret: string };
};

export function createAuth(options: AuthOptions) {
  const { client, db, secret, baseURL, google, mailer } = options;
  const { ipHeader = "x-forwarded-for", rateLimit = true } = options;
  return betterAuth({
    appName: "Domroy",
    secret,
    baseURL,
    basePath: "/api/auth",
    trustedOrigins: [baseURL],
    database: mongodbAdapter(db, { client }),
    // 15 characters is the OWASP minimum when there is no second factor.
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 15,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      // Signs out everyone who knew the old password.
      revokeSessionsOnPasswordReset: true,
      ...(mailer && {
        sendResetPassword: async ({ user, token }) =>
          mailer.send(resetPassword(baseURL, user.email, token)),
      }),
    },
    ...(mailer && {
      emailVerification: {
        sendOnSignUp: true,
        expiresIn: 24 * 60 * 60,
        sendVerificationEmail: async ({ user, token }) =>
          mailer.send(confirmEmail(baseURL, user.email, token)),
      },
    }),
    // People can choose the Google account each time, because phones and computers are shared.
    socialProviders: google ? { google: { ...google, prompt: "select_account" } } : {},
    account: {
      encryptOAuthTokens: true,
      // Someone could sign up with another person's email, and share the account when that person
      // comes in with Google. So Google only joins an account whose email was confirmed.
      accountLinking: { requireLocalEmailVerified: true },
    },
    user: {
      additionalFields: {
        // input: false means that nobody can send a role when signing up or updating a profile.
        role: { type: "string", required: false, defaultValue: "user", input: false },
      },
      deleteUser: { enabled: true, beforeDelete: (user) => forgetPerson(db, user.id) },
    },
    hooks: {
      // Without this, a browser that someone left signed in is enough to delete the account.
      before: createAuthMiddleware(async (ctx) => {
        const body = ctx.body as { password?: unknown } | undefined;
        if (ctx.path !== "/delete-user" || body?.password) return;
        const session = await getSessionFromCtx(ctx);
        if (!session) return;
        const { internalAdapter } = ctx.context;
        if (await internalAdapter.findCredentialAccount(session.user.id)) {
          throw new APIError("BAD_REQUEST", { message: "Enter your password." });
        }
        // Someone who only uses Google has no password. Coming from Google just now is the proof.
        if (Date.now() - new Date(session.session.createdAt).getTime() > JUST_NOW) {
          throw new APIError("BAD_REQUEST", {
            message: "Please sign out, sign in with Google again, and then delete your account.",
          });
        }
      }),
    },
    rateLimit: {
      enabled: rateLimit,
      window: 60,
      max: 300,
      // Everyone on the Wi-Fi of one event counts as one visitor. Passwords have 15 characters or
      // more, so 60 tries a minute do not help anyone to guess one.
      customRules: {
        "/sign-in/email": { window: 60, max: 60 },
        "/sign-in/social": { window: 60, max: 120 },
        "/sign-up/email": { window: 3600, max: 300 },
        "/delete-user": { window: 60, max: 5 },
        "/request-password-reset": { window: 3600, max: 10 },
        "/send-verification-email": { window: 3600, max: 10 },
        "/reset-password": { window: 60, max: 10 },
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
