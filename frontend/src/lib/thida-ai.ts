/**
 * Thida's answers from the language model on our API (backend/src/modules/thida). The model writes the sentences,
 * and the cards and sources under them are made here from the data. Returns nothing when the fixed rules should answer.
 */
import facts from "@/data/facts.json"
import { ApiError, askThidaAi, getThidaStatus, type ThidaCard } from "./api"
import { trIn, type Language } from "./i18n"
import { count, listingPriceIn, listingTitleIn, sangkatName } from "./labels"
import { mapHref } from "./map-link"
import { loadSangkats, type Item, type Reply } from "./thida"
import type { Message } from "./thida-chat"

export type AiProvider = "gemini" | "anthropic" | "deepseek"
let status: AiProvider | false | undefined
/** The company whose model writes the answers, or false. Asks once per visit, and a server that didn't answer again. */
export async function aiProvider(): Promise<AiProvider | false> {
  try { status ??= (await getThidaStatus()).provider ?? false } catch { return false }
  return status
}

export async function askAi(question: string, page: Language, hex_id: string | null, before: Message[]): Promise<Reply | undefined> {
  if (!(await aiProvider())) return
  const history = before.slice(-6).map((m) => ({ from: m.from, text: (m.from === "you" ? m.text : m.lines.join("\n")).slice(0, 600) }))
  try {
    const answer = await askThidaAi({ question, language: page, hex_id, history })
    if (!answer.in_scope) return
    const { language, paragraphs, cards, sources } = answer
    const t = (text: string, ...values: (string | number)[]) => trIn(language, text, ...values)
    const sangkats = cards.length ? new Map((await loadSangkats()).map((s) => [s.sangkat_id, s])) : new Map()
    const items = new Map(cards.map((c): [string, Item] => {
      const item = itemOf(c, language, sangkatName(sangkats.get(c.sangkat_id), language))
      return [item.href, item]
    }))
    const names = {
      open_data: `${t("Domroy open data")}, ${facts.data_date}`, odc: "Open Development Cambodia",
      listings: t("Marketplace listings"), demo_listings: `${t("Marketplace listings")} (${t("Demo data")})`,
    }
    return {
      language, lines: [...new Set(paragraphs)], items: [...items.values()],
      source: [t("Written by AI"), ...(sources.length ? [t("Source: {0}", sources.map((s) => names[s]).join(" · "))] : [])].join(" · "),
    }
  } catch (error) {
    /* Off or out of money: the fixed rules answer for the rest of the visit. */
    if (error instanceof ApiError && error.status === 503) status = false
    return
  }
}

function itemOf(c: ThidaCard, language: Language, place: string): Item {
  const t = (text: string, ...values: (string | number)[]) => trIn(language, text, ...values)
  if (c.kind === "listing") return {
    title: `${listingTitleIn(language, c)}, ${place}`,
    detail: `${listingPriceIn(language, c)}${c.is_demo ? ` · ${t("Demo data")}` : ""}`,
    href: `/marketplace/${c.id}`,
  }
  const [first = 0, second = 0] = c.values
  const detail = c.kind === "clinic" ? t("+{0} people", count(first))
    : c.kind === "school" ? t("+{0} children", count(first))
    : c.kind === "room" ? t("{0}/100, competitors within 1 km: {1}", first, count(second))
    : t("Show on the map")
  return { title: c.rank ? `${c.rank}. ${place}` : place, detail, href: mapHref(c.layer, c.hex_id) }
}
