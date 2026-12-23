import { useCallback, useSyncExternalStore } from "react"

/** True while the CSS media query matches. Always false on the server. */
export function useMedia(query: string) {
  const subscribe = useCallback((fn: () => void) => {
    const m = window.matchMedia(query)
    m.addEventListener("change", fn)
    return () => m.removeEventListener("change", fn)
  }, [query])
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false)
}
