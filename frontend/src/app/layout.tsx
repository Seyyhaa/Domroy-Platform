import type { Metadata } from "next"
import { Inter, Kantumruy_Pro, Plus_Jakarta_Sans } from "next/font/google"
import type { ReactNode } from "react"
import { Providers } from "./providers"
import "./globals.css"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" })
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" })
const kantumruy = Kantumruy_Pro({ subsets: ["khmer"], variable: "--font-kantumruy", display: "swap" })

export const metadata: Metadata = {
  title: { default: "Domroy", template: "%s | Domroy" },
  description: "Location intelligence and property discovery for Cambodia.",
}

/* Runs before the first paint, so a saved dark theme never flashes white. */
const themeScript = `try{var t=JSON.parse(localStorage.getItem("domroy-v1")||"{}").theme;if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning className={`${inter.variable} ${jakarta.variable} ${kantumruy.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
