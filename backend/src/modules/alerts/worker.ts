import { setTimeout as wait } from "node:timers/promises";
import type { Alerts } from "./service.js";
import type { Telegram } from "./telegram.js";

const RETRY_MS = 30_000;
const HOUR_MS = 60 * 60 * 1000;

const report = (task: string, error: unknown) =>
  console.error(JSON.stringify({ level: "error", task, error: String(error) }));

/** Repeats a task: soon after a problem, and otherwise after the given pause. */
async function repeat(task: string, run: () => Promise<unknown>, pauseMs: number) {
  for (;;) {
    let pause = pauseMs;
    try {
      await run();
    } catch (error) {
      report(task, error);
      pause = RETRY_MS;
    }
    await wait(pause);
  }
}

/**
 * The places are read once at the start, so new data always means a new start.
 * The first check finds what is new. The hourly ones only retry what could not be sent.
 */
export function runAlerts(alerts: Alerts, telegram: Telegram, publicUrl: string | undefined) {
  void repeat("check alerts", () => alerts.check(), HOUR_MS);
  void repeat("set commands", () => telegram.setCommands(), 24 * HOUR_MS);

  if (publicUrl) {
    const url = new URL("/api/telegram/webhook", publicUrl).href;
    // Again every hour, so the live server takes the address back if anything changed it.
    void repeat("set webhook", () => telegram.setWebhook(url), HOUR_MS);
    return;
  }

  // On a laptop there is no public address, so ask for messages. Telegram refuses this for a bot
  // that has a webhook, so a laptop can't take messages away from the live server.
  let offset = 0;
  void repeat(
    "read messages",
    async () => {
      for (const update of await telegram.getUpdates(offset)) {
        offset = update.update_id + 1;
        await alerts.receive(update);
      }
    },
    0,
  );
}
