import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import type { Db, MongoClient } from "mongodb";
import type { Mailer } from "../mail/mailer.js";
import { confirmEmail, resetPassword } from "../mail/messages.js";
import { forgetPerson } from "./forget.js";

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
  /** Without it, nobody can reset a password or confirm an email address. */
  mailer?: Mailer;
};

export function createAuth(options: AuthOptions) {
  const { client, db, secret, baseURL, ipHeader = "x-forwarded-for", rateLimit = true } = options;
  const { mailer } = options;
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
        if (ctx.path === "/delete-user" && !body?.password) {
          throw new APIError("BAD_REQUEST", { message: "Enter your password." });
        }
      }),
    },
    rateLimit: {
      enabled: rateLimit,
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 10 },
        "/sign-up/email": { window: 3600, max: 20 },
        "/delete-user": { window: 60, max: 5 },
        "/request-password-reset": { window: 3600, max: 10 },
        "/send-verification-email": { window: 3600, max: 10 },
        "/reset-password": { window: 60, max: 10 },
      },
    },
    advanced: { ipAddress: { ipAddressHeaders: [ipHeader] } },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
