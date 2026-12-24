import Image from "next/image"
import picture from "@/assets/thida.svg"
import { cn } from "@/lib/utils"

/** Thida's profile picture, an original drawing. Her name is always written next to it, so it has no alt text. */
export const ThidaPicture = ({ className }: { className?: string }) => (
  <Image src={picture} alt="" unoptimized className={cn("size-9 shrink-0 rounded-full", className)} />
)

/** For a menu. The same size as the line icons in the sidebar, with a little more room for the face. */
export const ThidaIcon = ({ size = 18 }: { size?: number; className?: string }) => (
  <Image src={picture} alt="" unoptimized width={size} height={size} className="shrink-0 scale-[1.35] rounded-full" />
)
