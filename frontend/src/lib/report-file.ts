import { money, priceOf, radiusLabel, reportTitle, sources, type Analysis } from "@/data/engine"
import { getLanguage, tr } from "./i18n"
import { dateLabel, type Report } from "./store"

const esc = (v: string | number) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const list = (items: string[]) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`
const row = (cells: (string | number)[], tag = "td") => `<tr>${cells.map((c) => `<${tag}>${esc(c)}</${tag}>`).join("")}</tr>`
const heading = (text: string) => `<h2>${esc(text)}</h2>`

export const reportText = (r: Report, a: Analysis) =>
  [
    tr("{0} (sample data)", reportTitle(r)),
    tr("Score: {0} of 100, {1}", a.score, a.verdict.toLowerCase()),
    tr("Demand {0}, access {1}, room to compete {2}", a.demand, a.access, a.room),
    "",
    ...a.reasons.map((x) => `- ${x}`),
  ].join("\n")

/** One self-contained A4 page in the current language. Open it in a browser to read, print or save as PDF. */
export function reportHtml(r: Report, a: Analysis) {
  const title = esc(reportTitle(r))
  const budget = a.budget ? ` ${esc(tr("Budget {0} a month.", money(a.budget)))}` : ""
  const competitors = a.competitors.slice(0, 10).map((c) => row([c.name, tr(c.type), c.direct ? tr("Direct") : tr("Indirect"), tr("{0} m", c.meters), c.rating])).join("")
  const properties = a.properties.map((l) => row([tr(l.title), tr(l.type), `${l.size} m²`, `${money(l.price)} ${priceOf(l).per}`])).join("")
  return `<!DOCTYPE html><html lang="${getLanguage()}"><head><meta charset="utf-8"><title>${title}</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>
@page{size:A4;margin:16mm}body{font:15px/1.55 Inter,"Kantumruy Pro","Khmer OS","Noto Sans Khmer",Arial,sans-serif;color:#0c1a2e;max-width:178mm;margin:32px auto;padding:0 16px}h1{font-size:28px;margin:0}h2{font-size:18px;margin:28px 0 8px;break-after:avoid}
.score{font-size:56px;font-weight:800;line-height:1.1}.m{color:#4a5a70}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid #d3dce7}tr{break-inside:avoid}ul{padding-left:20px}:lang(km){line-height:1.8}</style></head><body>
<h1>${title}</h1><p class="m">${esc(radiusLabel(a.place))}. ${esc(tr("Created {0}. Sample data, for demonstration only.", dateLabel(r.created)))}</p>
<div class="score">${a.score}</div><p><strong>${esc(a.verdict)}</strong>, ${esc(tr("out of 100"))}. ${esc(tr("Demand {0}, access {1}, room to compete {2}", a.demand, a.access, a.room))}.${budget}</p>
${heading(tr("Strengths"))}${list(a.strengths)}${heading(tr("Weaknesses"))}${list(a.weaknesses)}
${heading(tr("People passing per hour on a weekday"))}<table>${row(a.footfall.map((f) => tr(f.hour)), "th")}${row(a.footfall.map((f) => f.people))}</table>
${heading(tr("Closest competitors ({0} in total)", a.competitors.length))}<table>${row([tr("Name"), tr("Type"), tr("Label"), tr("Distance"), tr("Rating")], "th")}${competitors}</table>
${heading(tr("Properties"))}${properties ? `<table>${row([tr("Property"), tr("Type"), tr("Size"), tr("Price")], "th")}${properties}</table>` : `<p>${esc(tr("None listed inside this area."))}</p>`}
${heading(tr("Sources"))}${list(sources.map((s) => `${tr(s.name)}: ${tr(s.detail)}`))}</body></html>`
}
