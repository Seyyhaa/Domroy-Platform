"use client"

import { useEffect } from "react"
import { useGo } from "@/lib/routes"
import { setSignedIn } from "@/lib/session"
import Workspace from "./Workspace"

export function ExploreScreen() {
  const go = useGo()

  // Opening the map counts as signing in (UI only, there are no real accounts yet).
  useEffect(() => setSignedIn(true), [])

  return (
    <Workspace
      onSignOut={() => {
        setSignedIn(false)
        go("/")
      }}
    />
  )
}
