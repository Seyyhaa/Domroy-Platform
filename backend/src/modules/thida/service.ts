import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { OpenData } from "../../data/load.js";
import { HttpError } from "../../middleware/errors.js";
import type { Budget } from "./budget.js";
import { buildContext } from "./context.js";
import { collect, rowsNamedIn, unproven } from "./evidence.js";
import { costOf, worstCost, type Prices } from "./models.js";
import { instructions } from "./prompt.js";
import { createTools, toolList, type Card, type FindListings, type Source } from "./tools.js";

/** Calls to the model for one question: looking things up, answering and one correction. */
const MAX_CALLS = 6;
const LAST_LOOKUP = 4;
const MAX_TOKENS = 4000;
const TIME_LIMIT_MS = 45_000;

export type Question = {
  question: string;
  language: "en" | "km";
  hex_id: string | null;
  history: { from: "you" | "thida"; text: string }[];
};
export type Answer =
  | { in_scope: false }
  | {
      in_scope: true;
      language: "en" | "km";
      paragraphs: string[];
      cards: Card[];
      sources: Source[];
    };

const reply = z.object({
  in_scope: z.boolean(),
  language: z.enum(["en", "km"]),
  paragraphs: z.array(z.string()),
  map_refs: z.array(z.string()),
});

/** The one part of the SDK that Thida uses, so tests can answer in its place. */
export type Model = Pick<Anthropic["messages"], "create">;

const failed = () => new HttpError(502, "ai_failed", "Thida's AI could not answer this time.");
const link = /https?:|www\.|\b[a-z0-9-]+\.(com|net|org|io|me|kh)\b/i;

type Options = {
  data: OpenData;
  model: Model;
  modelId: string;
  price: Prices;
  budget: Budget;
  findListings?: FindListings;
};

export function thidaService(options: Options) {
  const { data, model, modelId, price, budget, findListings } = options;
  const context = buildContext(data);
  const system: Anthropic.TextBlockParam[] = [
    {
      type: "text",
      text: `${instructions}\n\n# Data\n${context.text}`,
      cache_control: { type: "ephemeral" },
    },
  ];
  const format = zodOutputFormat(reply);

  async function ask(messages: Anthropic.MessageParam[], look: boolean, signal: AbortSignal) {
    const request = {
      model: modelId,
      max_tokens: MAX_TOKENS,
      system,
      tools: toolList,
      tool_choice: { type: look ? ("auto" as const) : ("none" as const) },
      output_config: { effort: "low" as const, format },
      messages,
    };
    const most = worstCost(price, JSON.stringify(request), MAX_TOKENS);
    const settle = await budget.reserve(most);
    try {
      const response = await model.create(request, { signal });
      const usd = costOf(price, response.usage);
      await settle(usd);
      return { response, usd };
    } catch (error) {
      // A refused request is free. One that broke off may still be billed.
      const free = error instanceof Anthropic.APIError && typeof error.status === "number";
      await settle(free ? 0 : most);
      throw error;
    }
  }

  async function answer(q: Question): Promise<Answer> {
    const signal = AbortSignal.timeout(TIME_LIMIT_MS);
    const tools = createTools(data, context, findListings, q.hex_id);
    const evidence = new Set(context.always);
    const said = [...q.history.map((h) => h.text), q.question].join("\n");
    // Repeating a number that is already in the chat is fine.
    collect(said, evidence);

    const open = q.hex_id ? data.hexById.get(q.hex_id) : undefined;
    const openIn = open && data.sangkatById.get(open.sangkat_id)?.name;
    const messages: Anthropic.MessageParam[] = [
      ...q.history.map((h): Anthropic.MessageParam => ({
        role: h.from === "you" ? "user" : "assistant",
        content: h.text,
      })),
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `(From the website: the page is in ${q.language === "km" ? "Khmer" : "English"}. ${openIn ? `An area in Sangkat ${openIn} is open on the map; its place is "here".` : "No area is open on the map."})`,
          },
          { type: "text", text: q.question },
        ],
      },
    ];

    let cost = 0;
    let corrected = false;
    for (let call = 1; call <= MAX_CALLS; call++) {
      const { response, usd } = await ask(messages, call <= LAST_LOOKUP, signal);
      cost += usd;
      messages.push({ role: "assistant", content: response.content });

      if (response.stop_reason === "tool_use") {
        const results: Anthropic.ToolResultBlockParam[] = [];
        for (const block of response.content) {
          if (block.type !== "tool_use") continue;
          const { result, failed } = await tools.call(block.name, block.input);
          if (!failed) collect(result, evidence);
          results.push({
            type: "tool_result",
            tool_use_id: block.id,
            content: JSON.stringify(result),
            is_error: failed,
          });
        }
        messages.push({ role: "user", content: results });
        continue;
      }
      if (response.stop_reason !== "end_turn") break;

      const text = response.content.map((b) => (b.type === "text" ? b.text : "")).join("");
      const parsed = reply.safeParse(json(text));
      if (!parsed.success) break;
      const { in_scope, language, map_refs } = parsed.data;
      const paragraphs = parsed.data.paragraphs.map((p) => p.trim()).filter(Boolean);
      const log = (result: string) =>
        console.log(JSON.stringify({ level: "info", thida: result, calls: call, usd: cost }));
      if (!in_scope) {
        log("out_of_scope");
        return { in_scope: false };
      }

      const written = paragraphs.join("\n");
      const named = rowsNamedIn(`${said}\n${written}`, context.rows);
      const wrong = unproven(written, new Set([...evidence, ...named]));
      if (paragraphs.length && !wrong.length && !link.test(written)) {
        log("answered");
        const cards = [...new Set(map_refs)].flatMap((ref) => tools.cards.get(ref) ?? []);
        if (/\d|[០-៩]/.test(written) || cards.some((c) => c.kind !== "listing")) {
          if (!tools.sources.size) tools.sources.add("open_data");
        }
        return {
          in_scope: true,
          language,
          paragraphs: paragraphs.slice(0, 6),
          cards: cards.slice(0, 5),
          sources: [...tools.sources],
        };
      }
      if (corrected) break;
      corrected = true;
      messages.push({
        role: "user",
        content: `(From the website: this answer was not shown. ${wrong.length ? `These numbers are not in the data you received: ${wrong.join(", ")}. Copy numbers exactly, name the area they belong to, and don't calculate.` : "It must have text and no web addresses."} Answer the last question again.)`,
      });
    }
    throw failed();
  }

  return {
    model: modelId,
    async answer(q: Question): Promise<Answer> {
      try {
        return await answer(q);
      } catch (error) {
        if (error instanceof HttpError) throw error;
        // No question text here, and the SDK's errors never hold the key.
        const status = error instanceof Anthropic.APIError ? error.status : undefined;
        const name = error instanceof Error ? error.name : "unknown";
        console.error(JSON.stringify({ level: "error", thida: name, status }));
        throw failed();
      }
    },
  };
}

function json(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export type Thida = ReturnType<typeof thidaService>;
