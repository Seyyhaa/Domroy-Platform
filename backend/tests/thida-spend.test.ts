import { afterAll, beforeAll, expect, test } from "vitest";
import { dailyBudget } from "../src/modules/thida/budget.js";
import { testDatabase } from "./helpers/database.js";

let database: Awaited<ReturnType<typeof testDatabase>>;
beforeAll(async () => {
  database = await testDatabase();
}, 120_000);
afterAll(() => database.stop());

test("the money spent today is still known after the server slept", async () => {
  const settle = await dailyBudget(1, database.db).reserve(0.5);
  await settle(0.7);
  const awake = dailyBudget(1, database.db);
  await expect(awake.reserve(0.5)).rejects.toMatchObject({ code: "ai_budget" });
  await (
    await awake.reserve(0.2)
  )(0.1);
  const [saved] = await database.db.collection("thida_spend").find().toArray();
  expect(saved?.usd).toBeCloseTo(0.8);
});
