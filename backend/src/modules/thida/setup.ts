import Anthropic from "@anthropic-ai/sdk";
import type { Db } from "mongodb";
import type { Env } from "../../config/env.js";
import type { OpenData } from "../../data/load.js";
import { marketplace } from "../marketplace/service.js";
import { dailyBudget } from "./budget.js";
import { claude } from "./claude.js";
import { deepseek } from "./deepseek.js";
import { gemini } from "./gemini.js";
import { allowed, DEFAULT_PROVIDER, defaultModel, type Prices } from "./models.js";
import type { Provider } from "./provider.js";
import type { ThidaOptions } from "./routes.js";
import { thidaService } from "./service.js";

/** The language model from the settings, or undefined when Thida has to use her fixed rules. */
export function createThida(env: Env, data: OpenData, db?: Db): ThidaOptions | undefined {
  const off = (why: string) => {
    console.warn(`${why}: Thida answers with fixed rules only.`);
    return undefined;
  };
  if (!env.LLM_API_KEY) return off("LLM_API_KEY is not set");
  const name = env.LLM_PROVIDER ?? DEFAULT_PROVIDER;
  const models = Object.hasOwn(allowed, name) ? allowed[name] : undefined;
  if (!models) return off("LLM_PROVIDER is not an allowed provider");
  const modelId = env.LLM_MODEL ?? defaultModel[name] ?? "";
  const price = Object.hasOwn(models, modelId) ? models[modelId] : undefined;
  if (!price) return off("LLM_MODEL is not an allowed model");

  return {
    thida: thidaService({
      data,
      provider: connect(name, env.LLM_API_KEY, modelId, price, env.LLM_DAILY_USD, db),
      findListings: db && marketplace(db, data.sangkatShapes).search,
    }),
    siteUrl: env.BETTER_AUTH_URL,
    ipHeader: env.CLIENT_IP_HEADER,
  };
}

function connect(
  name: string,
  key: string,
  model: string,
  price: Prices,
  dailyUsd: number,
  db?: Db,
): Provider {
  if (name === "gemini") return gemini({ key, model });
  const budget = dailyBudget(dailyUsd, db);
  if (name === "deepseek") return deepseek({ key, model, price, budget });
  // The address is fixed, so a setting can't send the data to another provider.
  const { messages } = new Anthropic({
    apiKey: key,
    baseURL: "https://api.anthropic.com",
    maxRetries: 1,
  });
  return claude({ messages, model, price, budget });
}
