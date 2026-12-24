import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import type { Db, MongoClient } from "mongodb";
import { z } from "zod";
import { NO_CODE, plainText } from "../../middleware/plain-text.js";

export const roles = ["user", "landlord", "broker", "admin"] as const;
export type Role = (typeof roles)[number];
export const isRole = (value: unknown): value is Role => roles.some((role) => role === value);

const personName = plainText(z.string().trim().min(1).max(80));

/** The sign-in library takes any text as a name or a picture address. Domroy has no profile pictures. */
const checkProfile = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== "/sign-up/email" && ctx.path !== "/update-user") return;
  const { name, image } = z.record(z.string(), z.unknown()).catch({}).parse(ctx.body);
  if (image !== undefined) {
    const message = "Profile pictures are not available";
    throw new APIError("BAD_REQUEST", { code: "INVALID_IMAGE", message });
  }
  if (name === undefined) return;
  const checked = personName.safeParse(name);
  if (!checked.success) {
    const isCode = checked.error.issues.some((i) => i.message === NO_CODE);
    const message = isCode ? NO_CODE : "Use a name of 1 to 80 characters";
    throw new APIError("BAD_REQUEST", { code: "INVALID_NAME", message });
  }
  // Only the name changes. The library keeps the rest of the request.
  return { context: { body: { name: checked.data } } };
});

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
    hooks: { before: checkProfile },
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
