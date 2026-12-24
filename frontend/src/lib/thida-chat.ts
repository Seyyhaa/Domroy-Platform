import { useSyncExternalStore } from "react"
import { getLanguage } from "./i18n"
import { askThida, type Memory, type Reply } from "./thida"
import { aiProvider, askAi, type AiProvider } from "./thida-ai"

export type Message = { from: "you"; text: string } | ({ from: "thida" } & Reply)
/** `ai` is known once the server says that a language model is on. */
type Chat = { open: boolean; thinking: boolean; ai: AiProvider | false; messages: Message[] }

/**
 * The conversation is kept in this browser tab only. When the language model is on, a question and the last few
 * messages go to our API and on to the company of the model. Our API doesn't save them.
 */
const KEY = "domroy-thida"
const empty: Chat = { open: false, thinking: false, ai: false, messages: [] }
let chat = empty
let memory: Memory = {}
if (typeof window !== "undefined") try { chat = { ...empty, ...JSON.parse(sessionStorage.getItem(KEY) ?? "{}") } } catch { /* start empty */ }

const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
function set(change: Partial<Chat>) {
  chat = { ...chat, ...change }
  listeners.forEach((fn) => fn())
  try { sessionStorage.setItem(KEY, JSON.stringify({ open: chat.open, messages: chat.messages })) } catch { /* the chat still works */ }
}
const add = (message: Message) => [...chat.messages, message].slice(-40)

export const useThida = () => useSyncExternalStore(subscribe, () => chat, () => empty)
export const openThida = (open: boolean) => set({ open })
export const checkAi = async () => { const ai = await aiProvider(); if (ai !== chat.ai) set({ ai }) }
export const clearThida = () => { memory = {}; set({ messages: [] }) }

export async function ask(question: string) {
  const text = question.trim().slice(0, 300)
  if (!text || chat.thinking) return
  const turn = chat.messages.filter((m) => m.from === "thida").length
  const before = chat.messages
  set({ messages: add({ from: "you", text }), thinking: true })
  const hex = window.location.pathname === "/explore" ? new URLSearchParams(window.location.search).get("hex") : null
  try {
    const written = await askAi(text, getLanguage(), hex, before)
    if (written) { set({ messages: add({ from: "thida", ...written }) }); return }
    /* A short pause, so an answer doesn't jump in while the question is still moving. */
    const [answer] = await Promise.all([askThida(text, getLanguage(), hex, memory, turn), new Promise((done) => setTimeout(done, 400))])
    memory = answer.memory
    set({ messages: add({ from: "thida", ...answer.reply }) })
  } finally {
    set({ thinking: false })
  }
}
