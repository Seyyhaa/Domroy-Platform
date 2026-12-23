import type { Metadata } from "next"
import { Inter, Kantumruy_Pro, Plus_Jakarta_Sans } from "next/font/google"
import type { ReactNode } from "react"
import { Providers } from "./providers"
import "./globals.css"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" })
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" })
const kantumruy = Kantumruy_Pro({ subsets: ["khmer", "latin"], variable: "--font-kantumruy", display: "swap" })

export const metadata: Metadata = {
  title: { default: "Domroy", template: "%s | Domroy" },
  description: "Location intelligence and property discovery for Cambodia.",
}

/* Runs before the first paint, so a saved dark theme never flashes white and Khmer readers never see
   the English page the server sends. The page shows after 3 seconds even if something goes wrong. */
const firstPaint = `try{var s=JSON.parse(localStorage.getItem("domroy-v1")||"{}"),r=document.documentElement;if(s.theme==="light"||s.theme==="dark")r.dataset.theme=s.theme;if(s.language==="km"){r.lang="km";r.dataset.wait="";setTimeout(function(){delete r.dataset.wait},3000)}}catch(e){}`

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning className={`${inter.variable} ${jakarta.variable} ${kantumruy.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: firstPaint }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
