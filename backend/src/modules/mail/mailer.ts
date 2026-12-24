import { createTransport } from "nodemailer";

export type Mail = { to: string; subject: string; text: string };
export type Mailer = { send: (mail: Mail) => void };

const HOUR = 60 * 60 * 1000;
/** Emails one person can get in an hour, so nobody can use Domroy to flood someone's inbox. */
export const HOURLY_LIMIT = 5;

/**
 * Sends in the background. A visitor never waits for the email service, and can't tell from a
 * slow answer that an email address has an account.
 */
export function createMailer(deliver: (mail: Mail) => Promise<unknown>): Mailer {
  const sent = new Map<string, number[]>();
  return {
    send(mail) {
      const since = Date.now() - HOUR;
      for (const [to, times] of sent) if (times.every((t) => t < since)) sent.delete(to);
      const key = mail.to.toLowerCase();
      const recent = (sent.get(key) ?? []).filter((t) => t >= since);
      if (recent.length >= HOURLY_LIMIT) return;
      sent.set(key, [...recent, Date.now()]);
      deliver(mail).catch((error: unknown) => {
        // Only the code: the full message of an email server can hold the person's address.
        const code = (error as { code?: unknown } | null)?.code;
        console.error(
          JSON.stringify({ level: "error", error: `Email not sent: ${String(code ?? "unknown")}` }),
        );
      });
    },
  };
}

export type MailSettings = {
  host: string;
  port: number;
  user: string;
  password: string;
  from: string;
};

/** Works with every email service that offers SMTP, such as Gmail, Brevo or Resend. */
export function smtp({ host, port, user, password, from }: MailSettings) {
  const transport = createTransport({
    host,
    port,
    // Port 465 is encrypted from the start. The other ports have to switch before the password.
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user, pass: password },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
  return (mail: Mail) => transport.sendMail({ ...mail, from: { name: "Domroy", address: from } });
}
