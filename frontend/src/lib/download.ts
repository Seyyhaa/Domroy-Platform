type ClaudeHost = { use: (name: string) => Promise<{ save: (file: { filename: string; data: string }) => Promise<unknown> } | null> }
const host = () => (window as unknown as { claude?: ClaudeHost }).claude

/** On your own site this is a normal download. Inside Claude it asks the viewer first. */
export async function saveFile(filename: string, data: string): Promise<"saved" | "declined" | "unavailable"> {
  const claude = host()
  if (claude?.use) {
    const downloads = await claude.use("downloads")
    if (!downloads) return "unavailable"
    try { await downloads.save({ filename, data }); return "saved" } catch { return "declined" }
  }
  const url = URL.createObjectURL(new Blob([data], { type: "text/html" }))
  const a = Object.assign(document.createElement("a"), { href: url, download: filename })
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
  return "saved"
}
export const canPrint = () => window.self === window.top
export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}
