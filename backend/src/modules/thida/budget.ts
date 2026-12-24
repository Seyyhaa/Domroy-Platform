import type { Db } from "mongodb";
import { HttpError } from "../../middleware/errors.js";

type SpendDoc = { _id: string; usd: number };

/** The day in Phnom Penh, which is seven hours ahead of UTC. */
const today = () => new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

/**
 * Stops the language model when the day's money is used up. The total is kept in the database,
 * because the free server forgets everything when it sleeps. Without a database it lives in memory.
 */
export function dailyBudget(limitUsd: number, db?: Db) {
  const saved = db?.collection<SpendDoc>("thida_spend");
  let day = today();
  let spent = 0;
  let reserved = 0;

  async function refresh() {
    const now = today();
    if (now !== day) [day, spent] = [now, 0];
    try {
      const doc = await saved?.findOne({ _id: now });
      if (now === day) spent = Math.max(spent, doc?.usd ?? 0);
    } catch {
      console.error(JSON.stringify({ level: "error", thida: "spend_not_read" }));
    }
  }

  return {
    /** Sets the most a call can cost aside. Call the result with the real cost afterwards. */
    async reserve(most: number) {
      await refresh();
      if (spent + reserved + most > limitUsd) {
        throw new HttpError(503, "ai_budget", "Thida's AI has reached its limit for today.");
      }
      reserved += most;
      return async (usd: number) => {
        reserved -= most;
        if (!usd) return;
        spent += usd;
        try {
          await saved?.updateOne({ _id: today() }, { $inc: { usd } }, { upsert: true });
        } catch {
          console.error(JSON.stringify({ level: "error", thida: "spend_not_saved" }));
        }
      };
    },
  };
}

export type Budget = ReturnType<typeof dailyBudget>;
