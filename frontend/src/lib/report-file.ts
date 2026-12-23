import { money, radiusLabel, sources, type Analysis } from "@/data/engine"
import { dateLabel, type Report } from "./store"

const esc = (v: string | number) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const list = (items: string[]) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`

export const reportText = (r: Report, a: Analysis) =>
  [`${r.title} (sample data)`, `Score: ${a.score} of 100, ${a.verdict.toLowerCase()}`, `Demand ${a.demand}, access ${a.access}, room to compete ${a.room}`, "", ...a.reasons.map((x) => `- ${x}`)].join("\n")

/** One self-contained A4 page. Open it in a browser to read, print or save as PDF. */
export const reportHtml = (r: Report, a: Analysis) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(r.title)}</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>
@page{size:A4;margin:16mm}body{font:15px/1.55 Inter,Arial,sans-serif;color:#0c1a2e;max-width:178mm;margin:32px auto;padding:0 16px}h1{font-size:28px;margin:0}h2{font-size:18px;margin:28px 0 8px;break-after:avoid}
.score{font-size:56px;font-weight:800;line-height:1.1}.m{color:#4a5a70}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid #d3dce7}tr{break-inside:avoid}ul{padding-left:20px}</style></head><body>
<h1>${esc(r.title)}</h1><p class="m">${esc(radiusLabel(a.place))}. Created ${esc(dateLabel(r.created))}. Sample data, for demonstration only.</p>
<div class="score">${a.score}</div><p><strong>${esc(a.verdict)}</strong>, out of 100. Demand ${a.demand}, access ${a.access}, room to compete ${a.room}.${a.budget ? ` Budget ${esc(money(a.budget))} a month.` : ""}</p>
<h2>Strengths</h2>${list(a.strengths)}<h2>Weaknesses</h2>${list(a.weaknesses)}
<h2>People passing per hour on a weekday</h2><table><tr>${a.footfall.map((f) => `<th>${esc(f.hour)}</th>`).join("")}</tr><tr>${a.footfall.map((f) => `<td>${f.people}</td>`).join("")}</tr></table>
<h2>Closest competitors (${a.competitors.length} in total)</h2><table><tr><th>Name</th><th>Type</th><th>Label</th><th>Distance</th><th>Rating</th></tr>${a.competitors.slice(0, 10).map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.type)}</td><td>${c.direct ? "Direct" : "Indirect"}</td><td>${c.meters} m</td><td>${c.rating}</td></tr>`).join("")}</table>
<h2>Properties</h2>${a.properties.length ? `<table><tr><th>Property</th><th>Type</th><th>Size</th><th>Price</th></tr>${a.properties.map((l) => `<tr><td>${esc(l.title)}</td><td>${esc(l.type)}</td><td>${esc(l.size)} m²</td><td>${esc(money(l.price))}${l.deal === "rent" ? " a month" : ""}</td></tr>`).join("")}</table>` : "<p>None listed inside this area.</p>"}
<h2>Sources</h2>${list(sources.map((s) => `${s.name}: ${s.detail}`))}</body></html>`
