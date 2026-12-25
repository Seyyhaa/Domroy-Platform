/** Every request to the API goes through this file. Contract: docs/PARENT.md section 5. */
import { useCallback, useEffect, useState } from "react"
import { checkPerson } from "./person"

export type Vertical = "clinic" | "school"
/** A kind of shop or business, such as "coffee_shop". The API lists them all. */
export type PlaceType = { id: string; name: string; name_km?: string; group?: string; has_score: boolean; note?: string }
export type PlaceTypes = { groups?: { id: string; name: string; name_km?: string }[]; place_types: PlaceType[] }
export type Radius = 500 | 1000 | 2000
export type Role = "user" | "landlord" | "broker" | "admin"
export type User = { id: string; name: string; email: string; email_confirmed: boolean; role: Role }

export type HexProps = {
  hex_id: string; sangkat_id: string; population: number; lat: number; lon: number
  nearest_clinic_km: number; clinic_count_1km: number; newly_reached_clinic: number; gap_score_clinic: number
  nearest_school_km: number; school_count_1km: number; newly_reached_school: number; gap_score_school: number
  land_price_band: "low" | "mid" | "high" | "no data"
}
export type HexMap = { type: "FeatureCollection"; features: { type: "Feature"; properties: HexProps; geometry: { type: "Polygon"; coordinates: number[][][] } }[] }
export type Sangkat = { sangkat_id: string; name: string; name_km: string; khan: string; label_lat: number; label_lon: number }

export type Site = {
  rank: number; hex_id: string; lat: number; lon: number; sangkat: string; khan: string
  newly_reached: number; newly_reached_running_total: number; status: "strong" | "sensitive" | "unconfirmed"
  explanation_en: string[]; explanation_km: string[]
}
export type Top5 = { meta: { khmer_approved_by: string | null }; clinic: Site[]; school: Site[] }

export type NearPlace = { id: string; name: string | null; type?: string; lat: number; lon: number; distance_m: number }
export type GapMetrics = { gap_score: number; people_within: number; newly_reached: number; facility_count: number; nearest: NearPlace[] }
export type AreaAnalysis = { hex_id: string; radius_m: number; clinic: GapMetrics; school: GapMetrics }
export type BusinessArea = {
  hex_id: string; people_within: number; competitors: number; residents_per_shop: number | null
  room_score: number | null; room_steady: boolean | null; demand_score: number | null
}
export type BusinessDetail = BusinessArea & { nearest: NearPlace[] }

export const propertyTypes = ["house", "apartment", "land", "shop_house", "commercial"] as const
export type PropertyType = (typeof propertyTypes)[number]
export type Deal = "rent" | "sale"
export type ListingInput = { transaction_type: Deal; property_type: PropertyType; price_usd: number; size_m2: number; lat: number; lon: number; contact: string; title: string; description: string; features: string[] }
export type ListingStatus = "active" | "inactive"
export type Listing = Omit<ListingInput, "contact"> & {
  /** Only on your own listings. Everyone else asks for one with getContact. */
  contact?: string
  /** Addresses of the photos people added, at most four. */
  photos: string[]
  id: string; h3_id: string; sangkat_id: string; is_demo: boolean; status: ListingStatus; created_at: string; updated_at: string
}

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message) }
}

/** The free API host sleeps when nobody visits and needs about a minute to wake up. */
const WAKE_UP = 75_000

async function request<T>(path: string, init: RequestInit = {}, timeout = WAKE_UP): Promise<T> {
  if (!path.startsWith("/api/")) return ask<T>(path, init, timeout)
  /* Thida has fixed answers to fall back on, so nobody waits long for the check there. */
  const must = init.method !== undefined && path !== "/api/thida"
  await checkPerson({ must })
  try { return await ask<T>(path, init, timeout) } catch (e) {
    /* The server doesn't know this browser yet, or its check is too old. */
    if (!(e instanceof ApiError && e.code === "need_person")) throw e
    await checkPerson({ must: must || init.method === undefined, again: true })
    return ask<T>(path, init, timeout)
  }
}

async function ask<T>(path: string, init: RequestInit, timeout: number): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, { ...init, headers: init.body ? { "Content-Type": "application/json" } : undefined, signal: AbortSignal.timeout(timeout) })
  } catch {
    throw new ApiError(0, "offline", "The server can't be reached right now.")
  }
  const body = await res.json().catch(() => null) as (T & { error?: { code: string; message: string }; code?: string; message?: string }) | null
  if (res.ok && body !== null) return body
  /* Our API sends { error }, and the sign-in library sends { code, message }. */
  throw new ApiError(res.status, body?.error?.code ?? body?.code ?? "offline", body?.error?.message ?? body?.message ?? "The server can't be reached right now.")
}
const send = <T,>(method: string, path: string, body: object = {}) => request<T>(path, { method, body: JSON.stringify(body) })

/** Asks the API first. After 5 seconds it uses the copy of the same frozen file on this website. */
async function withCopy<T>(ask: (timeout: number) => Promise<T>, copy: string): Promise<T> {
  try { return await ask(5000) } catch { return request<T>(copy) }
}

/** Thida's answers from the language model. Cards name an area or a listing, and the website writes the text on them. */
export type ThidaCard =
  | { kind: "clinic" | "school" | "room" | "area"; layer: string; hex_id: string; sangkat_id: string; rank?: number; values: number[] }
  | ({ kind: "listing" } & Pick<Listing, "id" | "title" | "price_usd" | "transaction_type" | "property_type" | "is_demo" | "sangkat_id">)
export type ThidaAnswer = { in_scope: false } | {
  in_scope: true; language: "en" | "km"; paragraphs: string[]; cards: ThidaCard[]; sources: ("open_data" | "odc" | "listings" | "demo_listings")[]
}
export type ThidaQuestion = { question: string; language: "en" | "km"; hex_id: string | null; history: { from: "you" | "thida"; text: string }[] }
/** Short, so the fixed rules can answer while a sleeping server wakes up. */
export const getThidaStatus = () => request<{ ai: boolean; provider: "gemini" | "anthropic" | "deepseek" | null }>("/api/thida", {}, 6000)
export const askThidaAi = (question: ThidaQuestion) => request<ThidaAnswer>("/api/thida", { method: "POST", body: JSON.stringify(question) }, 50_000)

/** Frozen answers never change during a visit, so every screen shares one request. */
const answers = new Map<string, Promise<unknown>>()
function once<T>(key: string, load: () => Promise<T>) {
  const known = answers.get(key) as Promise<T> | undefined
  if (known) return known
  const answer = load()
  answers.set(key, answer)
  answer.catch(() => answers.delete(key))
  return answer
}

/** The frozen files on this website, without asking the API. */
export const getStatic = <T,>(file: string) => request<T>(`/data/${file}`)

export const getHexes = () => once("hexes", () => withCopy((t) => request<HexMap>("/api/hexes.geojson", {}, t), "/data/hexes.geojson"))
export const getTop5 = () => once("top5", () => withCopy(async (t): Promise<Top5> => {
  const [clinic, school] = await Promise.all((["clinic", "school"] as const).map((v) => request<{ meta: Top5["meta"]; sites: Site[] }>(`/api/recommend?vertical=${v}`, {}, t)))
  return { meta: clinic.meta, clinic: clinic.sites, school: school.sites }
}, "/data/top5.json"))
export const getSangkats = () => once("sangkats", async () => (await withCopy((t) => request<{ sangkats: Sangkat[] }>("/api/sangkats", {}, t), "/data/sangkats.json")).sangkats)

export const getAnalysis = (hex: Pick<HexProps, "lat" | "lon">, radius: Radius) => request<AreaAnalysis>(`/api/analyze?lat=${hex.lat}&lon=${hex.lon}&radius=${radius}`)
export const getExplanation = (hexId: string, vertical: Vertical) => request<{ text: string[] }>(`/api/explain?engine=infrastructure&vertical=${vertical}&id=${hexId}`)
export const getPlaceTypes = () => once("types", () => request<PlaceTypes>("/api/place-types"))
/** One real place from open data, for a pin on the map. */
export type MapPlace = { id: string; type: string; name: string | null; name_en: string | null; lat: number; lon: number; distance_m: number; sources: string[]; licences: string[] }
/** The API sends at most this many pins for one type, closest first. */
export const PIN_LIMIT = 2000
export const getPlaces = async (types: string[], hex: Pick<HexProps, "lat" | "lon">, radius: Radius) => {
  const answers = await Promise.all(types.map((type) => request<{ total: number; places: MapPlace[] }>(`/api/places?type=${encodeURIComponent(type)}&lat=${hex.lat}&lon=${hex.lon}&radius=${radius}&limit=${PIN_LIMIT}`)))
  return { total: answers.reduce((sum, a) => sum + a.total, 0), places: answers.flatMap((a) => a.places) }
}
export type AroundType = { id: string; name: string; name_km: string; count: number; nearest_m: number | null }
export type AroundGroup = { id: string; name: string; name_km: string; types: AroundType[] }
export const getAround = async (hex: Pick<HexProps, "lat" | "lon">, radius: Radius) =>
  (await request<{ groups: AroundGroup[] }>(`/api/nearby?lat=${hex.lat}&lon=${hex.lon}&radius=${radius}`)).groups

/** Layers from Open Development Cambodia. They sit beside the scores and never change them. */
export type OpenSource = { name: string; publisher: string; dataset: string; licence: string }
export type OpenLayer = { id: string; name: string; name_km: string; kind: "point" | "line" | "area"; year: string; about: string; limit: string; features: number; source: OpenSource }
export type OpenCity = { primary_pupils_per_class: number; public_schools: number; public_pupils: number }
type OpenAround = {
  public_schools: number; public_pupils: number; primary_schools: number; primary_pupils_per_class: number | null; schools_in_2013_flood_area: number
  insured_health: number; ev_charging: number; bus_lines: string[]
}
type OpenAreaBase = { piped_water_2017_pct: number; nearest_public_school_m: number; nearest_insured_health_m: number }
export type OpenArea = OpenAreaBase & OpenAround
export type OpenFeature = { name: string; name_km?: string | null; type: string; year: number; source: string; licence: string; approximate?: boolean; pupils?: number; classes?: number; from?: string; to?: string; every?: string | null; plugs?: string | null; hours?: string | null; flood_2013?: boolean }
export const getOpenLayers = () => withCopy((t) => request<{ city: OpenCity; layers: OpenLayer[] }>("/api/open-data", {}, t), "/data/odc/layers.json")
type OpenShapes = GeoJSON.FeatureCollection<GeoJSON.Geometry, OpenFeature>
const openShapes = new Map<string, OpenShapes>()
/** Kept after the first load, so switching a layer off and on again is instant. */
export const getOpenShapes = async (id: string) => {
  const shapes = openShapes.get(id) ?? await withCopy((t) => request<OpenShapes>(`/api/open-data/layers/${id}`, {}, t), `/data/odc/${id}.geojson`)
  openShapes.set(id, shapes)
  return shapes
}
export const getOpenArea = async (hexId: string, radius: Radius): Promise<OpenArea> => {
  try { return await request<OpenArea>(`/api/open-data/areas/${hexId}?radius=${radius}`, {}, 5000) } catch {
    const { radius: byRadius, ...rest } = (await getStatic<Record<string, OpenAreaBase & { radius: Record<string, OpenAround> }>>("odc/areas.json"))[hexId]
    return { ...rest, ...byRadius[radius] }
  }
}

export const getBusinessMap = (type: string) => once(`room-${type}`, async () => (await request<{ areas: BusinessArea[] }>(`/api/suitability?type=${encodeURIComponent(type)}&limit=1000`)).areas)
export const getBusiness = (hexId: string, type: string, radius: Radius) => request<BusinessDetail>(`/api/suitability/${hexId}?type=${encodeURIComponent(type)}&radius=${radius}`)

export type ListingFilter = Partial<{ h3_id: string; sangkat_id: string; transaction_type: Deal; property_type: PropertyType; max_price: string }>
export const getListings = async (filter: ListingFilter = {}) => {
  const query = new URLSearchParams(Object.entries(filter).filter((e): e is [string, string] => Boolean(e[1])))
  return (await request<{ listings: Listing[] }>(`/api/listings?${query}`)).listings
}
export const getListing = async (id: string) => (await request<{ listing: Listing }>(`/api/listings/${encodeURIComponent(id)}`)).listing
/** Separate from the listing, so nobody can collect every owner's phone number at once. */
export const getContact = async (id: string) => (await request<{ contact: string }>(`/api/listings/${encodeURIComponent(id)}/contact`)).contact
export const getMyListings = async () => (await request<{ listings: Listing[] }>("/api/me/listings")).listings
export const addListing = async (listing: ListingInput & Pick<Listing, "status">) => (await send<{ listing: Listing }>("POST", "/api/listings", listing)).listing
export const deleteListing = (id: string) => send("DELETE", `/api/listings/${encodeURIComponent(id)}`)
/** Takes the photos in order: an address from the API stays, and a new JPEG data URL is uploaded. */
export const setListingPhotos = (id: string, photos: string[]) => send("PUT", `/api/listings/${encodeURIComponent(id)}/photos`, { photos: photos.map((p) => p.slice((p.startsWith("data:") ? p.indexOf(",") : p.lastIndexOf("/")) + 1)) })
export const changeListing = (id: string, change: Partial<ListingInput & Pick<Listing, "status">>) => send("PATCH", `/api/listings/${encodeURIComponent(id)}`, change)

/** Telegram alerts about new competitors. Without a bot on the server, every call answers 503. */
export type AlertArea = { hex_id: string; radius: Radius } | { sangkat_id: string }
export type Alert = { id: string; type: string; area: { kind: "hex"; id: string; radius: string } | { kind: "sangkat"; id: string } }
export const getAlerts = () => request<{ connected: boolean; alerts: Alert[] }>("/api/alerts")
export const addAlert = (type: string, area: AlertArea) => send("POST", "/api/alerts", { type, ...area, ...("radius" in area && { radius: String(area.radius) }) })
export const removeAlert = (id: string) => send("DELETE", `/api/alerts/${encodeURIComponent(id)}`)
export const getTelegramLink = async () => (await send<{ url: string }>("POST", "/api/telegram/link")).url

/** `sends_email`: the server has an email service, so new listings need a confirmed address. */
export const getMe = () => request<{ user: User | null; sends_email: boolean; has_password: boolean }>("/api/me")
export const sendConfirmEmail = (email: string) => send("POST", "/api/auth/send-verification-email", { email })
export const confirmEmail = (token: string) => request<object>(`/api/auth/verify-email?token=${encodeURIComponent(token)}`)
/** The answer is the same when nobody has this email address. */
export const askNewPassword = (email: string) => send("POST", "/api/auth/request-password-reset", { email })
export const saveNewPassword = (token: string, newPassword: string) => send("POST", "/api/auth/reset-password", { token, newPassword })
export const setRole = async (role: Exclude<Role, "admin">) => (await send<{ user: User }>("PATCH", "/api/me/role", { role })).user
export const signIn = (email: string, password: string) => send("POST", "/api/auth/sign-in/email", { email, password })
export const signUp = (name: string, email: string, password: string) => send("POST", "/api/auth/sign-up/email", { name, email, password })
/** Which other ways to sign in are set up on the server. */
export const getSignInOptions = () => request<{ google: boolean }>("/api/sign-in-options")
/** Gives the address of Google's page. Google sends people back to one of these pages of this website. */
export const startGoogle = async (pages: { callbackURL: string; newUserCallbackURL?: string; errorCallbackURL: string }) =>
  (await send<{ url: string }>("POST", "/api/auth/sign-in/social", { provider: "google", ...pages })).url
export const changeName = (name: string) => send("POST", "/api/auth/update-user", { name })
/** Also deletes the listings, photos and alerts of this account. */
export const deleteAccount = (password?: string) => send("POST", "/api/auth/delete-user", { password })
export const signOut = () => send("POST", "/api/auth/sign-out")

type State<T> = { key: string; data?: T; error?: ApiError }
/** Loads data for a page. A null key loads nothing. A new key drops the old answer. */
export function useData<T>(key: string | null, load: () => Promise<T>) {
  const [state, setState] = useState<State<T> | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (key === null) return
    let current = true
    load().then(
      (data) => { if (current) setState({ key, data }) },
      (error: unknown) => { if (current) setState({ key, error: error instanceof ApiError ? error : new ApiError(0, "offline", String(error)) }) },
    )
    return () => { current = false }
    // The key says what to load, so a new load function alone must not start another request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])
  const reload = useCallback(() => { setState(null); setAttempt((n) => n + 1) }, [])
  const mine = state?.key === key ? state : null
  return { data: mine?.data, error: mine?.error, loading: key !== null && !mine, reload }
}
