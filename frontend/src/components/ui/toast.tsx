"use client"

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react"

const ToastContext = createContext<(message: string) => void>(() => {})
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("")
  const timer = useRef<number | undefined>(undefined)
  const show = useCallback((next: string) => {
    window.clearTimeout(timer.current)
    setMessage(next)
    timer.current = window.setTimeout(() => setMessage(""), 5000)
  }, [])

  return (
    <ToastContext value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-6 z-50 flex justify-center">
        {message && <p className="max-w-md rounded-lg border border-sky/40 bg-deep px-6 py-4 text-[15px] text-white">{message}</p>}
      </div>
    </ToastContext>
  )
}
