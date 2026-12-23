"use client"

import { Button } from "@/components/ui/button"

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">This page couldn&apos;t load</h1>
        <p className="mt-2 mb-8 text-muted">Your saved work is safe. Try loading the page again.</p>
        <Button onClick={reset}>Try again</Button>
      </div>
    </main>
  )
}
