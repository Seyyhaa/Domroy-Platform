import { tr } from "@/lib/i18n"

/** Says what went wrong and offers another try. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">
      <p>{tr(message)}</p>
      <button type="button" onClick={onRetry} className="mt-1 font-semibold text-link underline underline-offset-4">{tr("Try again")}</button>
    </div>
  )
}
