import { createHmac } from "node:crypto";
import { z } from "zod";

/** Never holds the request address, because the bot token is part of it. */
export class TelegramError extends Error {
  constructor(
    method: string,
    readonly code: number,
    description: string,
  ) {
    super(`Telegram ${method} failed (${code}): ${description}`);
  }
}

const answer = z.object({
  ok: z.boolean(),
  result: z.unknown().optional(),
  error_code: z.number().optional(),
  description: z.string().optional(),
});

export const update = z.object({
  update_id: z.number(),
  message: z
    .object({ chat: z.object({ id: z.number(), type: z.string() }), text: z.string().optional() })
    .optional(),
});
export type Update = z.infer<typeof update>;

/** The buttons under the text box. Telegram sends their text back as a normal message. */
export const menu = { alerts: "📋 My alerts", example: "🧪 See an example", help: "❓ Help" };
const commands = [
  { command: "alerts", description: "📋 My alerts" },
  { command: "test", description: "🧪 See an example alert" },
  { command: "help", description: "❓ How this bot works" },
  { command: "stop", description: "👋 Disconnect this chat" },
];

export type Message = {
  text: string;
  /** A button under the message that opens a page. */
  link?: { label: string; url: string };
  /** Shows or hides the menu. It stays until the next message that changes it. */
  menu?: "show" | "hide";
};

function buttons({ link, menu: change }: Message) {
  if (link) return { inline_keyboard: [[{ text: link.label, url: link.url }]] };
  if (change === "hide") return { remove_keyboard: true };
  if (change !== "show") return undefined;
  const keyboard = [[{ text: menu.alerts }, { text: menu.example }], [{ text: menu.help }]];
  return { keyboard, resize_keyboard: true, is_persistent: true };
}

export type Telegram = ReturnType<typeof createTelegram>;

/** The few parts of the Telegram Bot API that Domroy uses. */
export function createTelegram(token: string, ask: typeof fetch = fetch) {
  async function call(method: string, body: object = {}, seconds = 10): Promise<unknown> {
    let reply: z.infer<typeof answer>;
    try {
      const res = await ask(`https://api.telegram.org/bot${token}/${method}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(seconds * 1000),
      });
      reply = answer.parse(await res.json());
    } catch {
      throw new TelegramError(method, 0, "no usable answer");
    }
    if (!reply.ok) {
      throw new TelegramError(method, reply.error_code ?? 0, reply.description ?? "no reason");
    }
    return reply.result;
  }

  let username: string | undefined;
  return {
    /** Telegram sends this back with every message, which proves that the message is from Telegram. */
    webhookSecret: createHmac("sha256", token).update("domroy webhook").digest("hex"),

    async username() {
      username ??= z.object({ username: z.string() }).parse(await call("getMe")).username;
      return username;
    },
    /** Plain text, so a place name can never add formatting or links. */
    async send(chatId: number, message: Message) {
      const { link } = message;
      // Telegram refuses a whole message when a button opens a laptop's own address.
      const asText = link !== undefined && !link.url.startsWith("https://");
      await call("sendMessage", {
        chat_id: chatId,
        text: asText ? `${message.text}\n${link.label}: ${link.url}` : message.text,
        link_preview_options: { is_disabled: true },
        reply_markup: buttons(asText ? { ...message, link: undefined } : message),
      });
    },
    /** The list that opens next to the text box in Telegram. */
    async setCommands() {
      await call("setMyCommands", { commands });
    },
    async setWebhook(url: string) {
      await call("setWebhook", {
        url,
        secret_token: this.webhookSecret,
        allowed_updates: ["message"],
      });
    },
    async getUpdates(offset: number) {
      const wait = 25;
      const body = { offset, timeout: wait, allowed_updates: ["message"] };
      return z.array(update).parse(await call("getUpdates", body, wait + 10));
    },
  };
}
