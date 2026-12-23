import { config } from "./config"

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

const KEY = "domroy-client"
let memoryId: string | undefined
/** Random ID for this browser. It lets this browser, and nobody else, edit what it added. */
function clientId() {
  if (memoryId) return memoryId
  try { memoryId = localStorage.getItem(KEY) ?? undefined } catch { /* storage is blocked */ }
  if (!memoryId) {
    memoryId = Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, "0")).join("")
    try { localStorage.setItem(KEY, memoryId) } catch { /* lasts until the page closes */ }
  }
  return memoryId
}

/** Calls the Domroy API. Throws ApiError for an error answer, with status 0 when there was no answer. */
export async function api<T = void>(method: string, path: string, body?: unknown, timeout = 8000): Promise<T> {
  let res: Response
  try {
    res = await fetch(config.apiUrl + path, {
      method,
      headers: { "X-Domroy-Client": clientId(), ...(body !== undefined && { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    })
  } catch {
    throw new ApiError(0, "The Domroy API didn't answer")
  }
  if (res.status === 204) return undefined as T
  const json = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, json?.error?.message ?? `The Domroy API answered ${res.status}`)
  return json as T
}
