import type { OpenData } from "../../data/load.js";
import { HttpError } from "../../middleware/errors.js";
import { buildContext } from "./context.js";
import { collect, rowsNamedIn, unproven } from "./evidence.js";
import { instructions } from "./prompt.js";
import type { Provider, Result } from "./provider.js";
import { reply } from "./reply.js";
import { createTools, type Card, type FindListings, type Source } from "./tools.js";

/** Calls to the model for one question: looking things up, answering and one correction. */
const MAX_CALLS = 6;
const LAST_LOOKUP = 4;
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

const failed = () => new HttpError(502, "ai_failed", "Thida's AI could not answer this time.");
const link = /https?:|www\.|\b[a-z0-9-]+\.(com|net|org|io|me|kh)\b/i;

type Options = { data: OpenData; provider: Provider; findListings?: FindListings };

export function thidaService({ data, provider, findListings }: Options) {
  const context = buildContext(data);
  const system = `${instructions}\n\n# Data\n${context.text}`;

  async function answer(q: Question): Promise<Answer> {
    const signal = AbortSignal.timeout(TIME_LIMIT_MS);
    const tools = createTools(data, context, findListings, q.hex_id);
    const evidence = new Set(context.always);
    const said = [...q.history.map((h) => h.text), q.question].join("\n");
    // Repeating a number that is already in the chat is fine.
    collect(said, evidence);

    const open = q.hex_id ? data.hexById.get(q.hex_id) : undefined;
    const openIn = open && data.sangkatById.get(open.sangkat_id)?.name;
    const chat = provider.start({
      system,
      history: q.history,
      situation: `(From the website: the page is in ${q.language === "km" ? "Khmer" : "English"}. ${openIn ? `An area in Sangkat ${openIn} is open on the map; its place is "here".` : "No area is open on the map."})`,
      question: q.question,
    });

    let cost = 0;
    let corrected = false;
    for (let call = 1; call <= MAX_CALLS; call++) {
      const { step, usd } = await chat.next(call <= LAST_LOOKUP, signal);
      cost += usd;
      if (step.kind === "stopped") break;
      if (step.kind === "lookups") {
        const results: Result[] = [];
        for (const asked of step.calls) {
          const { result, failed } = await tools.call(asked.name, asked.input);
          if (!failed) collect(result, evidence);
          results.push({ call: asked, result, failed });
        }
        chat.results(results);
        continue;
      }

      const parsed = reply.safeParse(step.answer);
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
      chat.correct(
        `(From the website: this answer was not shown. ${wrong.length ? `These numbers are not in the data you received: ${wrong.join(", ")}. Copy numbers exactly, name the area they belong to, and don't calculate.` : "It must have text and no web addresses."} Answer the last question again.)`,
      );
    }
    throw failed();
  }

  return {
    provider: provider.name,
    model: provider.model,
    async answer(q: Question): Promise<Answer> {
      try {
        return await answer(q);
      } catch (error) {
        if (error instanceof HttpError) throw error;
        // Only these fields, so a question or a key can never reach the log.
        const { name, status, reason } = error as {
          name?: string;
          status?: number;
          reason?: string;
        };
        console.error(JSON.stringify({ level: "error", thida: name, status, reason }));
        throw failed();
      }
    },
  };
}

export type Thida = ReturnType<typeof thidaService>;
