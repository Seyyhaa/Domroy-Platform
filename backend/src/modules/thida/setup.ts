import Anthropic from "@anthropic-ai/sdk";
import type { Db } from "mongodb";
import type { Env } from "../../config/env.js";
import type { OpenData } from "../../data/load.js";
import { marketplace } from "../marketplace/service.js";
import { dailyBudget } from "./budget.js";
import { allowed, DEFAULT_MODEL, DEFAULT_PROVIDER } from "./models.js";
import type { ThidaOptions } from "./routes.js";
import { thidaService } from "./service.js";

/** The language model from the settings, or undefined when Thida has to use her fixed rules. */
export function createThida(env: Env, data: OpenData, db?: Db): ThidaOptions | undefined {
  const off = (why: string) => {
    console.warn(`${why}: Thida answers with fixed rules only.`);
    return undefined;
  };
  if (!env.LLM_API_KEY) return off("LLM_API_KEY is not set");
  const provider = env.LLM_PROVIDER ?? DEFAULT_PROVIDER;
  const models = Object.hasOwn(allowed, provider) ? allowed[provider] : undefined;
  if (!models) return off("LLM_PROVIDER is not an allowed provider");
  const modelId = env.LLM_MODEL ?? DEFAULT_MODEL;
  const price = Object.hasOwn(models, modelId) ? models[modelId] : undefined;
  if (!price) return off("LLM_MODEL is not an allowed model");

  // The address is fixed, so a setting can't send the data to another provider.
  const client = new Anthropic({
    apiKey: env.LLM_API_KEY,
    baseURL: "https://api.anthropic.com",
    maxRetries: 1,
  });
  return {
    thida: thidaService({
      data,
      model: client.messages,
      modelId,
      price,
      budget: dailyBudget(env.LLM_DAILY_USD, db),
      findListings: db && marketplace(db, data.sangkatShapes).search,
    }),
    siteUrl: env.BETTER_AUTH_URL,
    ipHeader: env.CLIENT_IP_HEADER,
  };
}
