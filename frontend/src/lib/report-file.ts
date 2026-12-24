/**
 * A report as a PDF, an Excel file or a short text, always in the current language.
 * The two file libraries are big, so the browser only loads them when someone downloads a report.
 */
import type { CanvasElement, Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces"
import type { SheetData } from "write-excel-file/browser"
import { listingLine, localName, money, radiusLabel, reportTitle, sourceNote, sourceOf, sources, type Analysis } from "@/data/engine"
import { PIN_LIMIT, type Radius } from "./api"
import { getLanguage, tr } from "./i18n"
import { count, meters, propertyName, radiusName } from "./labels"
import { dateLabel, type Report } from "./store"

const figure = (n: number | null) => n ?? tr("No data")
const noProperties = (a: Analysis) => (a.listed ? tr("None listed inside this area.") : tr("The listings can't be loaded right now"))
const sourceLines = () => sources.map((s) => `${tr(s.name)}: ${tr(s.detail)}`)

export const reportText = (r: Report, a: Analysis) =>
  [
    reportTitle(r),
    tr("Score: {0} of 100, {1}", figure(a.score), a.verdict.toLowerCase()),
    tr("Demand {0}, room to compete {1}", figure(a.demand), figure(a.room)),
    "",
    ...a.reasons.map((x) => `- ${x}`),
  ].join("\n")

/* ---------- PDF ---------- */

/* The light colors of globals.css. A PDF is always light, and can't read CSS variables. */
const color = { ink: "#0c1a2e", muted: "#4a5a70", line: "#dde4ee", panel: "#f2f5f9", blue: "#0f2c52", sky: "#7fb6ff", acc: "#ff6b57" }
/** A4 is 595 points wide. */
const margin = 48
const wide = 595 - margin * 2

/** Khmer has no spaces between words, so the places where a line may break are marked with an invisible character. */
function breakable(text: string) {
  if (typeof Intl.Segmenter !== "function") return text
  const words = new Intl.Segmenter("km", { granularity: "word" })
  return text.replace(/[\u1780-\u17d3]+/g, (run) => Array.from(words.segment(run), (w) => w.segment).join("\u200b"))
}

/** Everything the PDF font can't draw, such as Chinese, Thai or emoji. */
const missing = /[^\u0020-\u007e\u00a0-\u00ff\u1780-\u17dd\u17e0-\u17e9\u200b\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026]/
/** `width` is the room in the table cell. Names come from people and open maps, in any language. The few that the font can't draw become a small picture, made with the fonts of the device. */
function named(text: string, width: number): TableCell {
  if (!missing.test(text)) return breakable(text)
  const size = 9.5, sharp = 4
  const canvas = document.createElement("canvas")
  const font = `${size * sharp}px Inter, "Kantumruy Pro", "Noto Sans Khmer", "Khmer OS", system-ui, sans-serif`
  const pen = canvas.getContext("2d")
  if (!pen) return text
  pen.font = font
  /* A picture can't continue on a second line, so a very long name is cut. */
  const letters = Array.from(text)
  let shown = text
  while (letters.length > 1 && pen.measureText(shown).width > width * sharp) { letters.pop(); shown = `${letters.join("").trimEnd()}…` }
  canvas.width = Math.max(1, Math.ceil(pen.measureText(shown).width))
  canvas.height = Math.ceil(size * sharp * 1.5)
  /* Changing the size of a canvas also resets its font. */
  Object.assign(pen, { font, fillStyle: color.ink, textBaseline: "middle" })
  pen.fillText(shown, 0, canvas.height / 2)
  return { image: canvas.toDataURL("image/png"), fit: [width, size * 1.5] }
}

const bar = (share: number, width: number, fill: string): CanvasElement[] => [
  { type: "rect", x: 0, y: 0, w: width, h: 6, r: 3, color: color.line },
  ...(share > 0 ? [{ type: "rect" as const, x: 0, y: 0, w: Math.max(6, width * Math.min(1, share)), h: 6, r: 3, color: fill }] : []),
]
const heading = (text: string): Content => ({ text: breakable(text), style: "heading", headlineLevel: 1 })
const list = (items: string[]): Content => ({ ul: items.map(breakable), markerColor: color.muted })
const table = (widths: (number | "*")[], head: string[], rows: TableCell[][]): Content => ({
  table: { headerRows: 1, dontBreakRows: true, widths, body: [head.map((text) => ({ text: breakable(text), color: color.muted })), ...rows] },
  layout: { hLineWidth: (i, node) => (i === 0 || i === node.table.body.length ? 0 : 0.7), vLineWidth: () => 0, hLineColor: () => color.line, paddingLeft: (i) => (i ? 6 : 0), paddingRight: () => 6, paddingTop: () => 4, paddingBottom: () => 4 },
  fontSize: 9.5,
})

function pdfPages(r: Report, a: Analysis): TDocumentDefinitions {
  const title = reportTitle(r)
  const most = Math.max(1, ...a.rows.map((f) => f.people))
  const meter = (label: string, value: number | null): Content => ({
    margin: [0, 8, 0, 0],
    stack: [
      { columns: [breakable(label), { text: breakable(String(figure(value))), bold: true, alignment: "right" }] },
      { canvas: bar((value ?? 0) / 100, 330, color.blue), margin: [0, 3, 0, 0] },
    ],
  })
  return {
    pageSize: "A4",
    pageMargins: [margin, 44, margin, 52],
    info: { title, author: "Domroy", creator: "Domroy" },
    language: getLanguage(),
    defaultStyle: { font: "Kantumruy", fontSize: 10.5, lineHeight: getLanguage() === "km" ? 1.2 : 1.15, color: color.ink },
    styles: { heading: { fontSize: 13.5, bold: true, margin: [0, 20, 0, 6] }, note: { fontSize: 9, color: color.muted } },
    /* A heading never stays alone at the bottom of a page. */
    pageBreakBefore: (node, nodes) => node.headlineLevel === 1 && nodes.getFollowingNodesOnPage().length === 0,
    footer: (page, pages) => ({
      margin: [margin, 16, margin, 0], style: "note",
      columns: [{ text: breakable(`Domroy · ${title}`), width: "*" }, { text: tr("Page {0} of {1}", page, pages), width: "auto" }],
    }),
    content: [
      { text: "Domroy", bold: true, fontSize: 12, color: color.blue },
      { canvas: [{ type: "rect", x: 0, y: 0, w: 28, h: 3, color: color.acc }], margin: [0, 2, 0, 16] },
      { text: breakable(title), fontSize: 21, bold: true },
      { text: breakable([`${radiusLabel(a.place)}. ${tr("Created {0}", dateLabel(r.created))}`, a.budget && tr("Budget {0} a month", money(a.budget))].filter(Boolean).join(". ")), color: color.muted, margin: [0, 2, 0, 14] },
      {
        table: {
          widths: [110, "*"],
          body: [[
            { stack: [{ text: breakable(String(a.score ?? "–")), fontSize: 46, bold: true, color: color.blue, lineHeight: 1 }, { text: breakable(tr("out of 100")), style: "note" }], margin: [16, 12, 0, 12] },
            { stack: [{ text: breakable(a.verdict), fontSize: 13, bold: true }, meter(tr("Demand"), a.demand), meter(tr("Room to compete"), a.room)], margin: [0, 14, 16, 16] },
          ]],
        },
        layout: { defaultBorder: false, fillColor: () => color.panel },
      },
      { columns: [{ stack: [heading(tr("Strengths")), list(a.strengths.length ? a.strengths : [tr("None")])] }, { stack: [heading(tr("Weaknesses")), list(a.weaknesses)] }], columnGap: 24 },
      heading(tr("People living nearby, by distance")),
      ...a.rows.map((f): Content => ({
        columns: [
          { text: breakable(radiusName(f.radius as Radius)), width: 60 },
          { canvas: bar(f.people / most, wide - 150, f.radius === a.place.radius ? color.blue : color.sky), width: "*", margin: [0, 5, 0, 0] },
          { text: count(f.people), width: 70, bold: true, alignment: "right" },
        ],
        margin: [0, 2, 0, 2],
      })),
      heading(tr("Closest competitors ({0} in total)", count(a.competitors.length))),
      a.competitors.length
        ? table(["*", 100, 60, 58, 78], [tr("Name"), tr("Type"), tr("Label"), tr("Distance"), tr("Source")], a.competitors.slice(0, 10).map((c) => [named(c.label, 145), breakable(c.typeName), breakable(c.direct ? tr("Direct") : tr("Indirect")), meters(c.distance_m), sourceOf(c)]))
        : { text: breakable(tr("None")), color: color.muted },
      heading(tr("Properties")),
      a.properties.length
        ? table(["*", 90, 60, 120], [tr("Property"), tr("Type"), tr("Size"), tr("Price")], a.properties.map((l) => [named(listingLine(l).title, 185), breakable(propertyName(l.property_type)), `${count(l.size_m2)} m²`, breakable(listingLine(l).price)]))
        : { text: breakable(noProperties(a)), color: color.muted },
      heading(tr("Sources")),
      list(sourceLines()),
      { text: breakable(sourceNote()), style: "note", margin: [0, 8, 0, 0] },
    ],
  }
}

export async function reportPdf(r: Report, a: Analysis): Promise<Blob> {
  const { default: pdf } = await import("pdfmake/build/pdfmake")
  const file = (weight: string) => `${location.origin}/fonts/KantumruyPro-${weight}.ttf`
  pdf.setFonts({ Kantumruy: { normal: file("Regular"), bold: file("Bold") } })
  return pdf.createPdf(pdfPages(r, a)).getBlob()
}

/* ---------- Excel ---------- */

/** The same figures as real numbers, and every competitor, so people can sort, filter and add up. */
export async function reportExcel(r: Report, a: Analysis): Promise<Blob> {
  const { default: write } = await import("write-excel-file/browser")
  type Row = SheetData[number]
  const bold = (value: string) => ({ value, fontWeight: "bold" as const })
  const head = (names: string[]): Row => names.map((name) => ({ ...bold(name), backgroundColor: color.blue, textColor: "#ffffff", wrap: true, alignVertical: "center" as const }))
  const number = (value: number, format = "#,##0") => ({ value, type: Number, format })
  const amount = (value: number | null) => (value === null ? { value: tr("No data"), align: "right" as const } : number(value))
  const text = (value: string) => ({ value, type: String, wrap: true, alignVertical: "top" as const })
  const wideText = (value: string): Row => [{ ...text(value), columnSpan: 2 }, null]
  const part = (name: string, rows: Row[]): Row[] => [[], [bold(name)], ...rows]

  const summary: SheetData = [
    [{ ...bold(reportTitle(r)), fontSize: 16 }],
    [tr("Location"), localName(a.place)],
    [tr("Latitude"), number(a.place.lat, "0.00000")],
    [tr("Longitude"), number(a.place.lon, "0.00000")],
    [tr("Radius"), radiusName(a.place.radius)],
    [tr("Business type"), a.name],
    ...(a.budget ? [[tr("Monthly budget (USD)"), number(a.budget)]] : []),
    [tr("Created {0}", dateLabel(r.created))],
    ...part(tr("Score"), [
      [tr("Score out of 100"), amount(a.score)],
      [a.verdict],
      [tr("Demand"), amount(a.demand)],
      [tr("Room to compete"), amount(a.room)],
      [tr("Residents per shop"), amount(a.detail.residents_per_shop)],
      [tr("Competitors"), number(a.competitors.length)],
      [tr("Direct"), number(a.direct)],
    ]),
    ...part(tr("People living nearby, by distance"), a.rows.map((f) => [radiusName(f.radius as Radius), number(f.people)])),
    ...part(tr("Places inside the area"), a.counts.map((c) => [tr(c.kind), number(c.count)])),
    ...part(tr("Strengths"), (a.strengths.length ? a.strengths : [tr("None")]).map(wideText)),
    ...part(tr("Weaknesses"), a.weaknesses.map(wideText)),
  ]
  const competitors: SheetData = [
    head([tr("Name"), tr("Type"), tr("Label"), tr("Distance (m)"), tr("Latitude"), tr("Longitude"), tr("Source"), tr("Licence")]),
    ...a.competitors.map((c): Row => [text(c.label), c.typeName, c.direct ? tr("Direct") : tr("Indirect"), number(Math.round(c.distance_m)), number(c.lat, "0.00000"), number(c.lon, "0.00000"), text(c.sources.join(", ")), text(c.licences.join(", "))]),
    ...(a.cut ? [[tr("Only the {0} closest of each kind are listed.", count(PIN_LIMIT))]] : []),
  ]
  const properties: SheetData = [
    head([tr("Property"), tr("Type"), tr("Rent or sale"), tr("Size (m²)"), tr("Price (USD)"), tr("Latitude"), tr("Longitude"), tr("Note")]),
    ...a.properties.map((l): Row => [text(listingLine(l).title), propertyName(l.property_type), l.transaction_type === "rent" ? tr("Rent, each month") : tr("Sale"), number(l.size_m2), number(l.price_usd), number(l.lat, "0.00000"), number(l.lon, "0.00000"), l.is_demo ? tr("Demo data") : null]),
    ...(a.properties.length ? [] : [[noProperties(a)]]),
  ]
  const columns = (...widths: number[]) => widths.map((width) => ({ width }))
  return write([
    { sheet: tr("Summary"), data: summary, columns: columns(36, 48) },
    { sheet: tr("Competitors"), data: competitors, columns: columns(38, 24, 14, 14, 12, 12, 32, 32), stickyRowsCount: 1, orientation: "landscape" },
    { sheet: tr("Properties"), data: properties, columns: columns(38, 20, 18, 12, 14, 12, 12, 16), stickyRowsCount: 1, orientation: "landscape" },
    { sheet: tr("Sources"), data: [...sourceLines(), sourceNote()].map((line): Row => [text(line)]), columns: columns(100) },
  ]).toBlob()
}
