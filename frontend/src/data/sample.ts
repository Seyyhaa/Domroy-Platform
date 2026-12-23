/** All values in this file are made-up sample data. */
export type Area = {
  id: string; name: string; khmer: string; x: number; y: number
  demand: number; access: number; room: number; competitors: number; note: string
}

export const areas: Area[] = [
  { id: "bkk1", name: "BKK1", khmer: "បឹងកេងកង ១", x: 455, y: 465, demand: 90, access: 84, room: 72, competitors: 24, note: "Strong demand, but many cafes already compete here." },
  { id: "toul-kork", name: "Toul Kork", khmer: "ទួលគោក", x: 320, y: 235, demand: 76, access: 80, room: 66, competitors: 17, note: "Steady demand from families, schools and offices." },
  { id: "chroy-changvar", name: "Chroy Changvar", khmer: "ជ្រោយចង្វារ", x: 618, y: 125, demand: 52, access: 58, room: 73, competitors: 6, note: "Few competitors, with demand still growing." },
]

/** The score is the average of its three parts. */
export const scoreOf = (a: Area) => Math.round((a.demand + a.access + a.room) / 3)

export const footfall = [
  { hour: "6am", people: 180 }, { hour: "8am", people: 620 }, { hour: "10am", people: 410 },
  { hour: "12pm", people: 560 }, { hour: "2pm", people: 330 }, { hour: "4pm", people: 390 },
  { hour: "6pm", people: 480 }, { hour: "8pm", people: 260 },
]

export const properties = [
  { id: "p1", kind: "shophouse", title: "Corner shophouse", area: "BKK1", price: "$1,800", per: "a month", size: "96 m²", type: "Shophouse", verified: true },
  { id: "p2", kind: "office", title: "Third-floor office", area: "Toul Kork", price: "$1,250", per: "a month", size: "140 m²", type: "Office", verified: true },
  { id: "p3", kind: "retail", title: "Riverside retail unit", area: "Chroy Changvar", price: "$165,000", per: "for sale", size: "110 m²", type: "Retail", verified: false },
] as const
