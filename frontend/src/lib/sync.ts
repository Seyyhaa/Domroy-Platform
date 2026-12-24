import type { Listing } from "@/data/engine"
import { api, ApiError } from "./api"
import { config } from "./config"
import { getState, update } from "./store"

/**
 * Keeps the browser's data and the API in step. Pages change the store first, so they never wait,
 * and the functions here then tell the server. With no API address they do nothing and return true.
 */
type ApiListing = Listing & { imageUrl: string; mine: boolean; isDemo: boolean }

const absolute = (path: string) => (path.startsWith("/") ? config.apiUrl + path : path)
const relative = (url: string) => (url.startsWith(config.apiUrl) ? url.slice(config.apiUrl.length) : url)

const fromApi = (l: ApiListing): Listing => ({
  id: l.id, title: l.title, type: l.type, deal: l.deal, price: l.price, size: l.size, areaId: l.areaId, x: l.x, y: l.y,
  verified: l.verified, features: l.features, description: l.description, agent: l.agent, status: l.status,
  isDemo: l.isDemo, imageUrl: absolute(l.imageUrl), photos: (l.photos ?? []).map(absolute), ...(l.mine && { mine: true }),
})
const toApi = ({ id, title, type, deal, price, size, areaId, x, y, features, description, agent, status, photos }: Listing) => ({
  id, title, type, deal, price, size, areaId, x, y, features, description, agent, status, photos: (photos ?? []).map(relative),
})

const attempt = async (work: () => Promise<unknown>) => {
  if (!config.apiUrl) return true
  try { await work(); return true } catch (error) { console.warn("Domroy API:", error); return false }
}
const isMissing = (error: unknown) => error instanceof ApiError && error.status === 404

const lines = new Map<string, Promise<boolean>>()
/** Changes to one item are sent one at a time, so a slow first request can't undo a later one. */
function inLine(item: string, work: () => Promise<boolean>) {
  const next = (lines.get(item) ?? Promise.resolve(true)).then(work)
  lines.set(item, next)
  return next
}
/** Listings deleted on this visit. The first load may still be on its way and must not bring them back. */
const deleted = new Set<string>()

/** Sends the newest version of a listing. If it fails, the listing is marked and sent again on the next visit. */
export const pushListing = ({ id }: { id: string }) =>
  inLine(id, async () => {
    const listing = getState().myListings.find((l) => l.id === id)
    if (!listing || !config.apiUrl) return true
    const { id: _, ...changes } = toApi(listing)
    const ok = await attempt(() =>
      api("PATCH", `/api/listings/${id}`, changes, 30_000).catch((error) => {
        if (isMissing(error)) return api("POST", "/api/listings", { id, ...changes }, 30_000)
        throw error
      }))
    update((s) => ({ myListings: s.myListings.map((l) => (l.id === id ? { ...l, unsynced: !ok || undefined } : l)) }))
    return ok
  })

export function removeListing(id: string) {
  deleted.add(id)
  return inLine(id, async () => {
    const ok = await attempt(() => api("DELETE", `/api/listings/${id}`).catch((error) => { if (!isMissing(error)) throw error }))
    update((s) => ({ pendingDeletes: ok ? s.pendingDeletes.filter((x) => x !== id) : [...new Set([...s.pendingDeletes, id])] }))
    return ok
  })
}

/** Tells the API whether this property is saved right now. */
export const pushSaved = (id: string) =>
  inLine(`saved ${id}`, () =>
    attempt(() => api(getState().savedProperties.includes(id) ? "PUT" : "DELETE", `/api/saved/${encodeURIComponent(id)}`)))

export const sendInquiry = (listingId: string, message: string) =>
  attempt(() => api("POST", "/api/inquiries", { listingId, message }))

async function fetchListings() {
  const all: ApiListing[] = []
  for (let page = 1, pages = 1; page <= pages && page <= 20; page++) {
    const res = await api<{ items: ApiListing[]; totalPages: number }>("GET", `/api/listings?pageSize=100&page=${page}`)
    all.push(...res.items)
    pages = res.totalPages
  }
  return all
}

let started = false
/** Runs once when the site opens. If the API is down, pages keep the sample data. */
export async function startSync() {
  if (started || !config.apiUrl) return
  started = true
  await attempt(async () => {
    const items = await fetchListings()
    const { pendingDeletes, myListings } = getState()
    const mine = items.filter((l) => l.mine && !pendingDeletes.includes(l.id) && !deleted.has(l.id))
    const known = new Set(myListings.map((l) => l.id))
    update((s) => ({
      remote: items.filter((l) => !l.mine).map(fromApi),
      myListings: [...s.myListings, ...mine.filter((l) => !known.has(l.id)).map(fromApi)],
    }))
    /* Catch up on anything that changed while the API was away. */
    const onServer = new Set(mine.map((l) => l.id))
    await Promise.all([
      ...pendingDeletes.map(removeListing),
      ...myListings.filter((l) => l.unsynced || !onServer.has(l.id)).map(pushListing),
    ])
    const { items: saved } = await api<{ items: string[] }>("GET", "/api/saved")
    const wanted = getState().savedProperties
    await Promise.all([
      ...wanted.filter((id) => !saved.includes(id)).map(pushSaved),
      ...saved.filter((id) => !wanted.includes(id)).map(pushSaved),
    ])
  })
}
