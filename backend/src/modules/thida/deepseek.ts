import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import type { Budget } from "./budget.js";
import { costOf, worstCost, type Prices } from "./models.js";
import { MAX_TOKENS, type Call, type Provider, type Step } from "./provider.js";
import { reply } from "./reply.js";
import { toolList } from "./tools.js";

const reasons: Record<number, string> = {
  401: "WRONG_KEY",
  402: "NO_CREDIT",
  429: "TOO_MANY_REQUESTS",
};

/** DeepSeek's own message can hold a part of the key, so only the reason above is kept. */
export class DeepSeekError extends Error {
  override name = "DeepSeekError";
  readonly reason: string;
  constructor(readonly status: number) {
    const reason = reasons[status] ?? "UNKNOWN";
    super(`DeepSeek failed (${status}): ${reason}`);
    this.reason = reason;
  }
}

const toolCall = z.object({
  id: z.string(),
  function: z.object({ name: z.string(), arguments: z.string() }),
});
const choice = z.object({
  finish_reason: z.string().nullish(),
  message: z.object({
    content: z.string().nullish(),
    tool_calls: z.array(toolCall).nullish(),
  }),
});
const response = z.object({
  choices: z.tuple([choice], choice),
  usage: z.object({
    prompt_tokens: z.number(),
    completion_tokens: z.number(),
    prompt_cache_hit_tokens: z.number().default(0),
  }),
});

/** The model answers by calling this function, so an answer always has the right form. */
const ANSWER = "give_answer";
const answerSchema = z.toJSONSchema(reply);
delete answerSchema.$schema;
const tools = [
  ...toolList.map(({ name, description, input_schema }) => ({
    type: "function",
    function: { name, description, parameters: input_schema },
  })),
  {
    type: "function",
    function: {
      name: ANSWER,
      description: "Gives your answer to the visitor. Call it once, alone, when you are ready.",
      parameters: answerSchema,
    },
  },
];

type Options = {
  key: string;
  model: string;
  price: Prices;
  budget: Budget;
  ask?: typeof fetch;
  pauseMs?: number;
};

/** DeepSeek. Every request costs money, so each one goes through the budget. */
export function deepseek(options: Options): Provider {
  const { key, model, price, budget, ask = fetch, pauseMs = 1000 } = options;

  async function send(body: string, signal: AbortSignal) {
    for (let attempt = 1; ; attempt++) {
      // Fixed, so a setting can't send the data to another provider.
      const res = await ask("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body,
        signal,
      });
      if (res.ok) return response.parse(await res.json());
      if (attempt === 1 && (res.status === 500 || res.status === 503)) {
        await wait(pauseMs, undefined, { signal });
        continue;
      }
      throw new DeepSeekError(res.status);
    }
  }

  return {
    name: "deepseek",
    model,
    start({ system, history, situation, question }) {
      const messages: object[] = [
        { role: "system", content: system },
        ...history.map((h) => ({
          role: h.from === "you" ? "user" : "assistant",
          content: h.text,
        })),
        { role: "user", content: `${situation}\n\n${question}` },
      ];
      let open: Call[] = [];
      // Every call needs a result, or DeepSeek refuses the next request.
      const answerCalls = (resultOf: (call: Call) => unknown) => {
        for (const call of open) {
          const content = JSON.stringify(resultOf(call));
          messages.push({ role: "tool", tool_call_id: call.id, content });
        }
      };

      return {
        async next(look, signal) {
          const body = JSON.stringify({
            model,
            max_tokens: MAX_TOKENS,
            // DeepSeek can't be made to call a function while it is thinking.
            thinking: { type: "disabled" },
            tools,
            tool_choice: look ? "required" : { type: "function", function: { name: ANSWER } },
            messages,
          });
          const most = worstCost(price, body, MAX_TOKENS);
          const settle = await budget.reserve(most);
          let answer: z.infer<typeof response>;
          try {
            answer = await send(body, signal);
          } catch (error) {
            // A refused request is free. One that broke off may still be billed.
            await settle(error instanceof DeepSeekError ? 0 : most);
            throw error;
          }
          const { prompt_tokens, completion_tokens, prompt_cache_hit_tokens } = answer.usage;
          const usd = costOf(price, {
            input_tokens: prompt_tokens - prompt_cache_hit_tokens,
            output_tokens: completion_tokens,
            cache_creation_input_tokens: 0,
            cache_read_input_tokens: prompt_cache_hit_tokens,
          });
          await settle(usd);

          const { finish_reason, message } = answer.choices[0];
          const asked = message.tool_calls ?? [];
          messages.push({
            role: "assistant",
            content: message.content ?? "",
            ...(asked.length && {
              tool_calls: asked.map((call) => ({ ...call, type: "function" })),
            }),
          });
          open = asked.map(({ id, function: f }) => ({ id, name: f.name, input: read(f) }));
          return { step: stepOf(finish_reason, open), usd };
        },
        results(list) {
          answerCalls((call) => {
            const found = list.find((r) => r.call.id === call.id);
            return found?.failed ? { error: found.result } : (found?.result ?? null);
          });
        },
        correct(note) {
          answerCalls(() => ({ error: note }));
        },
      };
    },
  };
}

/** The model writes this JSON itself, so it can be broken. The check after this refuses it then. */
function read({ arguments: text }: { arguments: string }): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function stepOf(finish: string | null | undefined, calls: Call[]): Step {
  // A call that was forced by name can end with "stop".
  if ((finish !== "tool_calls" && finish !== "stop") || !calls.length) return { kind: "stopped" };
  const answer = calls.find((c) => c.name === ANSWER);
  return answer ? { kind: "answer", answer: answer.input } : { kind: "lookups", calls };
}
