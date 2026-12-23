import { answer } from "@/data/assistant"
import { localName } from "@/data/engine"
import { placeLatLng } from "@/data/latlng"
import { api } from "./api"
import { config } from "./config"
import { getLanguage } from "./i18n"
import { allListings, getState, type MapFocus, type Message } from "./store"

/** What POST /api/chat sends back. See docs/06_integration.md. */
type ChatReply = {
  reply: string; sources: string[]; suggestedListingIds: string[]
  mapFocus: MapFocus | null; link: { label: string; route: string } | null
}

/** Answers from the API in "api" mode, and from the sample data otherwise or when the API is away. */
export async function askDomroy(question: string): Promise<Message> {
  const { place, category } = getState()
  const offline = () => { const s = getState(); return answer(question, s.place, s.category, allListings(s)) }
  if (config.chatMode === "mock") {
    await new Promise((done) => setTimeout(done, 500))
    return offline()
  }
  try {
    const r = await api<ChatReply>("POST", "/api/chat", {
      message: question, category, language: getLanguage(),
      context: place && { ...placeLatLng(place), radius: Math.max(50, place.radius), label: localName(place).slice(0, 120) },
    })
    return { from: "domroy", text: r.reply, sources: r.sources, listingIds: r.suggestedListingIds, focus: r.mapFocus ?? undefined, link: r.link ?? undefined }
  } catch {
    return { ...offline(), offline: true }
  }
}
