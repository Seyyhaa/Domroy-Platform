import { createHash, randomBytes } from "node:crypto";
import { ObjectId, type Db } from "mongodb";
import type { OpenData } from "../../data/load.js";
import { HttpError } from "../../middleware/errors.js";
import { businessTypes } from "../business/service.js";
import { isDuplicate } from "../marketplace/repo.js";
import { areaKey, centreOf, compare, placesIn, remember, type AlertArea } from "./area.js";
import { alertOn, example, help, newPlaces, subject } from "./messages.js";
import { alertRepo, type AlertDoc } from "./repo.js";
import { TelegramError, type Telegram, type Update } from "./telegram.js";

export const MAX_ALERTS = 10;
const CODE_MINUTES = 15;

const hash = (code: string) => createHash("sha256").update(code).digest("hex");

const publicAlert = (doc: AlertDoc) => ({
  id: doc._id.toHexString(),
  type: doc.type,
  area: doc.area,
  created_at: doc.created_at.toISOString(),
});

type Options = {
  db: Db;
  data: OpenData;
  telegram: Pick<Telegram, "send" | "username" | "webhookSecret">;
  siteUrl: string;
};
export type Alerts = ReturnType<typeof alertService>;

export function alertService({ db, data, telegram, siteUrl }: Options) {
  const repo = alertRepo(db);
  const { release } = data.places;
  const offered = new Set(businessTypes(data).map((t) => t.id));

  /** Sends a message, and forgets the chat when the person has blocked the bot. */
  async function send(chatId: number, text: string) {
    try {
      await telegram.send(chatId, text);
      return true;
    } catch (error) {
      if (!(error instanceof TelegramError)) throw error;
      if (error.code === 403) await repo.forgetChat(chatId);
      console.error(JSON.stringify({ level: "error", error: error.message }));
      return false;
    }
  }

  async function checkOne(id: ObjectId, chatId: number) {
    const alert = await repo.claim(id, release);
    if (!alert) return 0;
    const { fresh, learned } = compare(data, alert.known, placesIn(data, alert.type, alert.area));
    // Not sent: the alert stays outdated, so the next check tries again.
    if (fresh.length && !(await send(chatId, newPlaces(data, siteUrl, alert, fresh)))) {
      await repo.giveBack(id);
      return 0;
    }
    await repo.finish(id, release, learned);
    return fresh.length ? 1 : 0;
  }

  /** Compares every connected alert with the current places. Returns how many messages were sent. */
  async function check(userId?: string) {
    const link = userId === undefined ? undefined : await repo.link(userId);
    const links = userId === undefined ? await repo.connected() : link ? [link] : [];
    let sent = 0;
    for (const { _id, chat_id } of links) {
      if (chat_id === undefined) continue;
      for (const id of await repo.outdated(release, [_id])) sent += await checkOne(id, chat_id);
    }
    return sent;
  }

  const list = (alerts: AlertDoc[]) =>
    alerts.length
      ? [
          "Your alerts:",
          ...alerts.map((a, i) => {
            const count = placesIn(data, a.type, a.area).length;
            return `${i + 1}. ${subject(data, a)} (${count} in the open data now)`;
          }),
        ].join("\n")
      : `You have no alerts yet. Choose a shop type and an area on ${siteUrl}/explore`;

  async function start(chatId: number, code: string | undefined) {
    const link = code ? await repo.useCode(hash(code), chatId) : null;
    if (link) {
      await send(
        chatId,
        `Connected to Domroy.\n\n${list(await repo.ownedBy(link._id))}\n\n${help}`,
      );
      await check(link._id);
    } else if ((await repo.byChat(chatId)).length) {
      await send(chatId, `This chat is connected.\n\n${help}`);
    } else {
      const reason = code ? "This link has expired or was already used. " : "";
      await send(
        chatId,
        `${reason}To connect, choose an area on ${siteUrl}/explore and press the Telegram button there.`,
      );
    }
  }

  return {
    webhookSecret: telegram.webhookSecret,
    check,

    async state(userId: string) {
      const [link, alerts] = await Promise.all([repo.link(userId), repo.ownedBy(userId)]);
      return { connected: link?.chat_id !== undefined, alerts: alerts.map(publicAlert) };
    },

    async create(userId: string, type: string, area: AlertArea) {
      if (!offered.has(type)) {
        throw new HttpError(400, "invalid_input", "type: choose a type from /api/place-types");
      }
      if (!centreOf(data, area)) {
        throw new HttpError(404, "no_data", "There is no data for this area.");
      }
      const now = placesIn(data, type, area);
      const doc: AlertDoc = {
        _id: new ObjectId(),
        user_id: userId,
        type,
        area,
        area_key: areaKey(area),
        known: now.map((p) => remember(data, p)),
        release,
        created_at: new Date(),
      };
      const same = await repo.findSame(doc);
      if (same) return publicAlert(same);
      if ((await repo.count(userId)) >= MAX_ALERTS) {
        throw new HttpError(
          409,
          "too_many",
          `You can have ${MAX_ALERTS} alerts. Remove one first.`,
        );
      }
      try {
        await repo.insert(doc);
      } catch (error) {
        // Two clicks at the same time: the other one already saved it.
        const saved = isDuplicate(error) ? await repo.findSame(doc) : null;
        if (!saved) throw error;
        return publicAlert(saved);
      }
      const chatId = (await repo.link(userId))?.chat_id;
      if (chatId !== undefined) await send(chatId, alertOn(data, siteUrl, doc, now));
      return publicAlert(doc);
    },

    async remove(userId: string, id: string) {
      if (!(await repo.remove(userId, id))) {
        throw new HttpError(404, "not_found", "This alert does not exist.");
      }
    },

    /** A link that opens the bot and connects the chat to this account. */
    async connectLink(userId: string) {
      let username: string;
      try {
        username = await telegram.username();
      } catch (error) {
        console.error(JSON.stringify({ level: "error", error: String(error) }));
        throw new HttpError(503, "no_telegram", "Telegram can't be reached. Please try again.");
      }
      const code = randomBytes(24).toString("base64url");
      const expires = new Date(Date.now() + CODE_MINUTES * 60 * 1000);
      await repo.saveCode(userId, hash(code), expires);
      return { url: `https://t.me/${username}?start=${code}`, expires_at: expires.toISOString() };
    },

    async disconnect(userId: string) {
      await repo.forgetUser(userId);
    },

    /** Answers a message to the bot. Only private chats, so nobody can add alerts to a group. */
    async receive({ message }: Update) {
      if (message?.chat.type !== "private" || !message.text) return;
      const chatId = message.chat.id;
      const [command, argument] = message.text.trim().split(/\s+/);
      if (command === "/start") return start(chatId, argument);

      const links = await repo.byChat(chatId);
      if (!links.length) return start(chatId, undefined);
      if (command === "/stop") {
        await repo.forgetChat(chatId);
        await send(chatId, "Disconnected. You will get no more alerts here.");
        return;
      }
      const alerts = (await Promise.all(links.map((l) => repo.ownedBy(l._id)))).flat();
      if (command === "/alerts") {
        await send(chatId, list(alerts));
      } else if (command === "/remove") {
        const alert = /^\d+$/.test(argument ?? "") ? alerts[Number(argument) - 1] : undefined;
        if (alert) await repo.remove(alert.user_id, alert._id.toHexString());
        await send(
          chatId,
          alert
            ? `Removed: ${subject(data, alert)}`
            : "Send the number of an alert, for example /remove 1. See /alerts",
        );
      } else if (command === "/test") {
        const [alert] = alerts.slice(-1);
        await send(
          chatId,
          alert
            ? example(data, siteUrl, alert, placesIn(data, alert.type, alert.area))
            : list(alerts),
        );
      } else {
        await send(chatId, help);
      }
    },
  };
}
