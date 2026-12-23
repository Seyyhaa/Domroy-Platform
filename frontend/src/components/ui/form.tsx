import { tr } from "@/lib/i18n"
import { useId, useState, type ComponentProps, type ReactNode } from "react"
import { LuEye, LuEyeOff } from "react-icons/lu"
import { cn } from "@/lib/utils"

const control =
  "min-h-11 w-full rounded-lg border border-line bg-bg px-3.5 text-[15px] text-ink transition-colors placeholder:text-muted hover:border-link/60 focus:border-link focus:outline-none aria-invalid:border-2 aria-invalid:border-acc"

function Field({ id, label, hint, error, className, children }: { id: string; label: string; hint?: string; error?: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold text-ink">{label}</label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p>}
      <p id={`${id}-error`} aria-live="polite" className="text-xs font-medium text-acc empty:hidden">{error}</p>
    </div>
  )
}
type Extra = { label: string; hint?: string; error?: string }

export function Input({ label, hint, error, className, ...props }: ComponentProps<"input"> & Extra) {
  const id = useId()
  const [shown, setShown] = useState(false)
  const secret = props.type === "password"
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <div className="relative">
        <input id={id} aria-invalid={!!error} aria-describedby={`${id}-hint ${id}-error`} {...props} type={secret && shown ? "text" : props.type} className={cn(control, secret && "pr-11")} />
        {secret && (
          <button type="button" aria-label={shown ? tr("Hide password") : tr("Show password")} onClick={() => setShown(!shown)} className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-lg text-muted hover:text-ink">
            {shown ? <LuEyeOff className="size-4.5" /> : <LuEye className="size-4.5" />}
          </button>
        )}
      </div>
    </Field>
  )
}

export function Textarea({ label, hint, error, className, ...props }: ComponentProps<"textarea"> & Extra) {
  const id = useId()
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <textarea id={id} rows={4} aria-invalid={!!error} aria-describedby={`${id}-hint ${id}-error`} {...props} className={cn(control, "py-3")} />
    </Field>
  )
}

export function Select({ label, hint, error, className, children, ...props }: ComponentProps<"select"> & Extra) {
  const id = useId()
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <select id={id} {...props} className={control}>{children}</select>
    </Field>
  )
}

export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
  hideLabel,
  className,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  hideLabel?: boolean
  className?: string
}) {
  return (
    <div className={className}>
      <p className={hideLabel ? "sr-only" : "mb-1.5 text-sm font-semibold text-ink"}>{label}</p>
      <div role="group" aria-label={label} className="flex w-fit flex-wrap gap-1 rounded-lg border border-line bg-panel/60 p-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
            className={cn(
              "min-h-9 rounded-md px-3.5 text-sm font-semibold transition-all",
              o.value === value ? "bg-blue text-sky shadow-sm [color-scheme:dark]" : "text-muted hover:text-ink",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Check({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-lg py-2 transition-colors">
      <span>
        <span className="text-[15px] font-medium text-ink">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className="relative inline-flex shrink-0 items-center">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e: { target: { checked: boolean } }) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="relative h-5 w-9 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-bg after:shadow after:transition-transform peer-checked:bg-acc peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-link"
        />
      </span>
    </label>
  )
}
