import type { Metadata } from "next"
import { ForgotPassword } from "@/views/auth"

export const metadata: Metadata = { title: "Reset your password" }

export default function Page() {
  return <ForgotPassword />
}
