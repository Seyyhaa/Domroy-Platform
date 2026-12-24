/** Dollars for a million tokens. */
type Prices = { input: number; cacheWrite: number; cacheRead: number; output: number };

const free: Prices = { input: 0, cacheWrite: 0, cacheRead: 0, output: 0 };

/**
 * The only providers and models Thida may use. The hackathon forbids Chinese AI, so anything
 * that is not on this list is refused. A model needs its price here, or the cost cap can't work.
 */
export const allowed: Record<string, Record<string, Prices>> = {
  // Free in a Google project without billing: https://aistudio.google.com/docs/pricing (24 Dec 2026).
  // Flash-Lite comes first because its free tier allows the most questions a day.
  gemini: { "gemini-3.5-flash-lite": free, "gemini-3.8-flash": free },
  // https://platform.claude.com/docs/en/about-claude/pricing (24 Dec 2026)
  anthropic: {
    "claude-opus-5-6": { input: 4, cacheWrite: 5, cacheRead: 0.2, output: 20 },
    "claude-sonnet-5-6": { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 },
    "claude-haiku-5-5": { input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5 },
  },
};
export const DEFAULT_PROVIDER = "gemini";
export const defaultModel: Record<string, string> = {
  gemini: "gemini-3.5-flash-lite",
  anthropic: "claude-opus-5-6",
};

export type Usage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens: number | null;
  cache_read_input_tokens: number | null;
};

export const costOf = (price: Prices, usage: Usage) =>
  (usage.input_tokens * price.input +
    (usage.cache_creation_input_tokens ?? 0) * price.cacheWrite +
    (usage.cache_read_input_tokens ?? 0) * price.cacheRead +
    usage.output_tokens * price.output) /
  1_000_000;

/** More than a request can cost: nothing comes from the cache and the answer has the full length. */
export function worstCost(price: Prices, request: string, maxTokens: number) {
  // A Khmer letter can be two tokens. In English, a token is about four letters.
  const other = request.replace(/[\u0020-\u007e]/g, "").length;
  const tokens = (request.length - other) / 2.5 + other * 2 + 1000;
  return (tokens * Math.max(price.input, price.cacheWrite) + maxTokens * price.output) / 1_000_000;
}

export type { Prices };
