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
};

export function createAuth(options: AuthOptions) {
  const { client, db, secret, baseURL, ipHeader = "x-forwarded-for", rateLimit = true } = options;
  return betterAuth({
    appName: "Domroy",
    secret,
    baseURL,
    basePath: "/api/auth",
    trustedOrigins: [baseURL],
    database: mongodbAdapter(db, { client }),
    // 15 characters is the OWASP minimum when there is no second factor.
    emailAndPassword: { enabled: true, minPasswordLength: 15, maxPasswordLength: 128 },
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
        "/sign-up/email": { window: 3600, max: 20 },
      },
    },
    advanced: { ipAddress: { ipAddressHeaders: [ipHeader] } },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
