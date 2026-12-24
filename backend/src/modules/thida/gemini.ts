import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import { MAX_TOKENS, type Call, type Provider, type Step } from "./provider.js";
import { reply } from "./reply.js";
import { toolList } from "./tools.js";

/** Holds Google's short reason, such as RESOURCE_EXHAUSTED, and never the key or the question. */
export class GeminiError extends Error {
  override name = "GeminiError";
  constructor(
    readonly status: number,
    readonly reason: string,
  ) {
    super(`Gemini failed (${status}): ${reason}`);
  }
}

// Loose, because everything the model said has to go back unchanged, with its signatures.
const part = z.looseObject({
  functionCall: z
    .looseObject({ name: z.string(), id: z.string().optional(), args: z.unknown() })
    .optional(),
});
const response = z.object({
  candidates: z
    .array(
      z.object({
        content: z.looseObject({ parts: z.array(part).default([]) }).optional(),
        finishReason: z.string().optional(),
      }),
    )
    .default([]),
});
const failure = z.object({
  error: z.object({
    status: z.string(),
    details: z.array(z.looseObject({ reason: z.string().optional() })).default([]),
  }),
});

/**
 * The model answers by calling this function. Forcing a function call works on every Gemini
 * model, and combining lookups with a fixed answer format is still a preview there.
 */
const ANSWER = "give_answer";
const answerSchema = z.toJSONSchema(reply);
delete answerSchema.$schema;
const functions = [
  ...toolList.map(({ name, description, input_schema }) => ({
    name,
    description,
    parametersJsonSchema: input_schema,
  })),
  {
    name: ANSWER,
    description: "Gives your answer to the visitor. Call it once, alone, when you are ready.",
    parametersJsonSchema: answerSchema,
  },
];

type Content = { role: "user" | "model"; parts: object[] };
type Options = { key: string; model: string; ask?: typeof fetch; pauseMs?: number };

/** Gemini from Google. Its free tier needs no bank card, and stops by itself when it is used up. */
export function gemini({ key, model, ask = fetch, pauseMs = 1000 }: Options): Provider {
  // Fixed, so a setting can't send the data to another provider.
  const address = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  async function send(body: object, signal: AbortSignal) {
    for (let attempt = 1; ; attempt++) {
      const res = await ask(address, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(body),
        signal,
      });
      const json: unknown = await res.json().catch(() => undefined);
      if (res.ok) return response.parse(json);
      // The free tier is often busy for a moment.
      if (attempt === 1 && (res.status === 500 || res.status === 503)) {
        await wait(pauseMs, undefined, { signal });
        continue;
      }
      const error = failure.safeParse(json).data?.error;
      // "API_KEY_INVALID" helps more than "INVALID_ARGUMENT".
      const reason = error?.details.find((d) => d.reason)?.reason ?? error?.status ?? "unknown";
      throw new GeminiError(res.status, reason);
    }
  }

  return {
    name: "gemini",
    model,
    start({ system, history, situation, question }) {
      const contents: Content[] = [
        ...history.map((h): Content => ({
          role: h.from === "you" ? "user" : "model",
          parts: [{ text: h.text }],
        })),
        { role: "user", parts: [{ text: situation }, { text: question }] },
      ];
      let open: Call[] = [];
      // Google gives a call an id only sometimes, and wants it back only then.
      const givenIds = new Set<string>();
      const answerCalls = (responseOf: (call: Call) => object) => {
        contents.push({
          role: "user",
          parts: open.map((call) => ({
            functionResponse: {
              ...(givenIds.has(call.id) && { id: call.id }),
              name: call.name,
              response: responseOf(call),
            },
          })),
        });
      };

      return {
        async next(look, signal) {
          const { candidates } = await send(
            {
              systemInstruction: { parts: [{ text: system }] },
              contents,
              tools: [{ functionDeclarations: functions }],
              toolConfig: {
                functionCallingConfig: {
                  mode: "ANY",
                  ...(!look && { allowedFunctionNames: [ANSWER] }),
                },
              },
              generationConfig: {
                maxOutputTokens: MAX_TOKENS,
                thinkingConfig: { thinkingLevel: "LOW" },
              },
            },
            signal,
          );
          const [first] = candidates;
          const parts = first?.content?.parts ?? [];
          open = parts.flatMap(({ functionCall: call }, i) => {
            if (!call) return [];
            if (call.id) givenIds.add(call.id);
            return { id: call.id ?? `call-${i}`, name: call.name, input: call.args ?? {} };
          });
          contents.push({ role: "model", parts });
          return { step: stepOf(first?.finishReason, open), usd: 0 };
        },
        results(list) {
          answerCalls((call) => {
            const found = list.find((r) => r.call.id === call.id);
            return found?.failed ? { error: found.result } : { output: found?.result ?? null };
          });
        },
        correct(note) {
          answerCalls(() => ({ error: note }));
        },
      };
    },
  };
}

function stepOf(finish: string | undefined, calls: Call[]): Step {
  if (finish !== "STOP" || !calls.length) return { kind: "stopped" };
  const answer = calls.find((c) => c.name === ANSWER);
  return answer ? { kind: "answer", answer: answer.input } : { kind: "lookups", calls };
}
