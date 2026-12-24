import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { Budget } from "./budget.js";
import { costOf, worstCost, type Prices } from "./models.js";
import { MAX_TOKENS, type Provider, type Step } from "./provider.js";
import { reply } from "./reply.js";
import { toolList } from "./tools.js";

/** The one part of the SDK that Thida uses, so tests can answer in its place. */
export type Messages = Pick<Anthropic["messages"], "create">;

type Options = { messages: Messages; model: string; price: Prices; budget: Budget };

/** Claude from Anthropic. Every request costs money, so each one goes through the budget. */
export function claude({ messages: api, model, price, budget }: Options): Provider {
  const format = zodOutputFormat(reply);
  return {
    name: "anthropic",
    model,
    start({ system, history, situation, question }) {
      const messages: Anthropic.MessageParam[] = [
        ...history.map((h): Anthropic.MessageParam => ({
          role: h.from === "you" ? "user" : "assistant",
          content: h.text,
        })),
        {
          role: "user",
          content: [
            { type: "text", text: situation },
            { type: "text", text: question },
          ],
        },
      ];
      return {
        async next(look, signal) {
          const request = {
            model,
            max_tokens: MAX_TOKENS,
            system: [
              {
                type: "text" as const,
                text: system,
                cache_control: { type: "ephemeral" as const },
              },
            ],
            tools: toolList,
            tool_choice: { type: look ? ("auto" as const) : ("none" as const) },
            output_config: { effort: "low" as const, format },
            messages,
          };
          const most = worstCost(price, JSON.stringify(request), MAX_TOKENS);
          const settle = await budget.reserve(most);
          let response: Anthropic.Message;
          try {
            response = await api.create(request, { signal });
          } catch (error) {
            // A refused request is free. One that broke off may still be billed.
            const free = error instanceof Anthropic.APIError && typeof error.status === "number";
            await settle(free ? 0 : most);
            throw error;
          }
          const usd = costOf(price, response.usage);
          await settle(usd);
          messages.push({ role: "assistant", content: response.content });
          return { step: stepOf(response), usd };
        },
        results(list) {
          messages.push({
            role: "user",
            content: list.map(({ call, result, failed }) => ({
              type: "tool_result",
              tool_use_id: call.id,
              content: JSON.stringify(result),
              is_error: failed,
            })),
          });
        },
        correct(note) {
          messages.push({ role: "user", content: note });
        },
      };
    },
  };
}

function stepOf(response: Anthropic.Message): Step {
  if (response.stop_reason === "tool_use") {
    const calls = response.content.flatMap((b) =>
      b.type === "tool_use" ? { id: b.id, name: b.name, input: b.input } : [],
    );
    return { kind: "lookups", calls };
  }
  if (response.stop_reason !== "end_turn") return { kind: "stopped" };
  const text = response.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  try {
    return { kind: "answer", answer: JSON.parse(text) };
  } catch {
    return { kind: "stopped" };
  }
}
