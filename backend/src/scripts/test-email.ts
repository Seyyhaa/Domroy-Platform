import "../config/load-env-file.js";
import { readEnv } from "../config/env.js";
import { smtp } from "../modules/mail/mailer.js";

/** Checks the email settings: npm run test-email -- you@example.com */
const env = readEnv();
const to = process.argv[2]?.trim();
const { EMAIL_USER: user, EMAIL_PASSWORD: password, EMAIL_HOST: host, EMAIL_PORT: port } = env;
if (!user || !password || !to) {
  throw new Error(
    "Set EMAIL_USER and EMAIL_PASSWORD, then run: npm run test-email -- you@mail.com",
  );
}
const deliver = smtp({ host, port, user, password, from: env.EMAIL_FROM ?? user });
await deliver({ to, subject: "Domroy can send email", text: "The email settings work." });
console.log("Sent. Check the inbox, and also the spam folder.");
