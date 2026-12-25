import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

// src/config and dist/config are both three levels below the repository root.
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const optional = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),
    DATA_DIR: z.string().default(path.join(repoRoot, "data")),
    MONGODB_URI: optional,
    BETTER_AUTH_SECRET: optional,
    BETTER_AUTH_URL: z.url().default("http://localhost:5173"),
    // "Continue with Google". It needs both.
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    TELEGRAM_BOT_TOKEN: optional,
    // Cloudflare Turnstile checks that a visitor is a person. It needs both.
    TURNSTILE_SITE_KEY: optional,
    TURNSTILE_SECRET_KEY: optional,
    // Thida's language model. Without a key she answers with fixed rules only.
    LLM_PROVIDER: optional,
    LLM_MODEL: optional,
    LLM_API_KEY: optional,
    LLM_DAILY_USD: optional
      .transform((value) => Number(value ?? 2))
      .pipe(z.number().positive().max(100)),
    // Email for password resets and confirming addresses. Without it, both are off.
    EMAIL_USER: optional,
    EMAIL_PASSWORD: optional,
    EMAIL_HOST: optional.transform((value) => value ?? "smtp.gmail.com"),
    EMAIL_PORT: optional
      .transform((value) => Number(value ?? 465))
      .pipe(z.number().int().positive().max(65535)),
    // Only when it is not the same as EMAIL_USER.
    EMAIL_FROM: optional.pipe(z.email().optional()),
    // Render sets this itself. Without it, the bot asks Telegram for messages instead.
    RENDER_EXTERNAL_URL: optional,
    CLIENT_IP_HEADER: optional.transform((value) => value ?? "x-forwarded-for"),
  })
  .superRefine((env, ctx) => {
    if (env.MONGODB_URI && (env.BETTER_AUTH_SECRET?.length ?? 0) < 32) {
      ctx.addIssue({
        code: "custom",
        path: ["BETTER_AUTH_SECRET"],
        message: "must be at least 32 characters when MONGODB_URI is set",
      });
    }
    if (Boolean(env.EMAIL_USER) !== Boolean(env.EMAIL_PASSWORD)) {
      ctx.addIssue({
        code: "custom",
        path: ["EMAIL_USER"],
        message: "set EMAIL_USER and EMAIL_PASSWORD together, or neither",
      });
    }
    if (Boolean(env.TURNSTILE_SITE_KEY) !== Boolean(env.TURNSTILE_SECRET_KEY)) {
      ctx.addIssue({
        code: "custom",
        path: ["TURNSTILE_SITE_KEY"],
        message: "set TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY together, or neither",
      });
    }
    if (env.EMAIL_USER && !env.EMAIL_FROM && !env.EMAIL_USER.includes("@")) {
      ctx.addIssue({
        code: "custom",
        path: ["EMAIL_FROM"],
        message: "is needed when EMAIL_USER is not an email address",
      });
    }
  });

export type Env = z.infer<typeof schema>;

/** Reads the settings and stops with a clear message when one is missing or wrong. */
export function readEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  throw new Error(`Settings are not valid. ${problems.join("; ")}`);
}
