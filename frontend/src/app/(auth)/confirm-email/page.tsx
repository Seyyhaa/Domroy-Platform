import type { Metadata } from "next"
import { ConfirmEmail } from "@/views/auth"

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false } }

export default function Page() {
  return <ConfirmEmail />
}
