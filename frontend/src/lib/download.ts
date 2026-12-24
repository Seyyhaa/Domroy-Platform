export function saveFile(filename: string, data: Blob) {
  const url = URL.createObjectURL(data)
  const a = Object.assign(document.createElement("a"), { href: url, download: filename })
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}
export const canPrint = () => window.self === window.top
export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}
