/** What Thida needs from a company's language model. claude.ts, deepseek.ts and gemini.ts fill this in. */

export type Call = { id: string; name: string; input: unknown };
export type Result = { call: Call; result: unknown; failed: boolean };

/** What the model did in one step. "stopped" means that it refused or was cut off. */
export type Step =
  { kind: "lookups"; calls: Call[] } | { kind: "answer"; answer: unknown } | { kind: "stopped" };

export type Opening = {
  /** The rules and the data. The same text for every question. */
  system: string;
  history: { from: "you" | "thida"; text: string }[];
  /** What the website knows, such as the area that is open on the map. */
  situation: string;
  question: string;
};

export type Conversation = {
  /** Asks the model for its next step. Without `look`, it has to answer. */
  next(look: boolean, signal: AbortSignal): Promise<{ step: Step; usd: number }>;
  results(list: Result[]): void;
  /** Tells the model that its answer was not shown, and why. */
  correct(note: string): void;
};

export type Provider = {
  /** The key in models.ts, such as "gemini". */
  name: string;
  model: string;
  start(opening: Opening): Conversation;
};

export const MAX_TOKENS = 4000;
