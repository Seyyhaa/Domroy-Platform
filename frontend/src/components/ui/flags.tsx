/* National flags keep their official colors, so these are the one exception to the color variables. */
const box = "h-4 w-6 shrink-0 rounded-[3px] ring-1 ring-ink/20"

export function CambodiaFlag() {
  return (
    <svg viewBox="0 0 30 20" className={box} aria-hidden="true">
      <path fill="#032ea1" d="M0 0h30v20H0z" />
      <path fill="#e00025" d="M0 5h30v10H0z" />
      {/* Angkor Wat */}
      <path fill="#fff" d="M8 14.2v-1.1h.9v-1.3h.7v-1.6c0-.9.4-1.5.9-2.1.5.6.9 1.2.9 2.1v.7h1.9V9.1c0-1.3.8-2.2 1.7-3.2.9 1 1.7 1.9 1.7 3.2v1.8h1.9v-.7c0-.9.4-1.5.9-2.1.5.6.9 1.2.9 2.1v1.6h.7v1.3h.9v1.1z" />
      <path stroke="#e00025" strokeWidth=".45" d="M9.4 13h11.2M14.2 14.2v-2.4h1.6v2.4M11.7 14.2v-1.8M18.3 14.2v-1.8" fill="none" />
    </svg>
  )
}

export function UnitedKingdomFlag() {
  return (
    <svg viewBox="0 0 30 20" className={box} aria-hidden="true">
      <path fill="#012169" d="M0 0h30v20H0z" />
      <path stroke="#fff" strokeWidth="4" d="m0 0 30 20M30 0 0 20" />
      <path stroke="#c8102e" strokeWidth="1.5" d="m0 0 30 20M30 0 0 20" />
      <path stroke="#fff" strokeWidth="6.6" d="M15 0v20M0 10h30" />
      <path stroke="#c8102e" strokeWidth="4" d="M15 0v20M0 10h30" />
    </svg>
  )
}
