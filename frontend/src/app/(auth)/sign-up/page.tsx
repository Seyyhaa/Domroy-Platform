import type { Metadata } from "next"
import { SignUp } from "@/views/auth"

export const metadata: Metadata = { title: "Create your account" }

export default function Page() {
  return <SignUp />
}
