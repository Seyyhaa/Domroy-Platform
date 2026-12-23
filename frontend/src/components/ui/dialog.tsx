import { tr } from "@/lib/i18n"
import { useEffect, useId, useRef, type ReactNode } from "react"
import { LuX } from "react-icons/lu"
import { Button } from "./button"

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e: { target: unknown }) => { if (e.target === ref.current) ref.current?.close() }}
      className="m-auto w-[min(480px,calc(100vw-32px))] rounded-lg border border-line bg-bg p-0 text-ink shadow-[0_32px_64px_-24px_rgb(0_0_0/0.5)]"
    >
      <div className="p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={id} className="text-xl font-bold">{title}</h2>
          <Button variant="icon" aria-label={tr("Close")} className="-mt-1.5 -mr-2 shrink-0" onClick={onClose}><LuX className="size-5" /></Button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function ConfirmDialog({ title, text, action, onConfirm, onClose }: { title: string; text: string; action: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p className="leading-relaxed text-muted">{text}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>{tr("Cancel")}</Button>
        <Button variant="danger" onClick={() => { onConfirm(); onClose() }}>{action}</Button>
      </div>
    </Dialog>
  )
}
