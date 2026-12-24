"use client"

import type { ReactNode } from "react"
import { Page, Panel, textLink } from "@/components/app/parts"
import facts from "@/data/facts.json"
import { tr } from "@/lib/i18n"
import { count } from "@/lib/labels"

const sources = [
  { name: "WorldPop", use: "People and ages, 2025 estimate", licence: "CC BY 4.0", url: "https://www.worldpop.org" },
  { name: "© OpenStreetMap contributors", use: "Health and education places", licence: "ODbL 1.0", url: "https://www.openstreetmap.org/copyright" },
  { name: "Overture Maps Foundation", use: "Places, businesses, city boundary", licence: "CDLA-Permissive-2.0, ODbL 1.0", url: "https://overturemaps.org" },
  { name: "Open Development Cambodia", use: "Official health and school lists, Sangkats, 2011 land tax value, and map layers for public schools, NSSF health places, bus lines, piped water and EV charging", licence: "CC BY, CC BY-SA 4.0", url: "https://data.opendevelopmentmekong.net" },
]
const Points = ({ children }: { children: ReactNode[] }) => <ul className="grid list-disc gap-2 pl-5">{children.map((c, i) => <li key={i}>{c}</li>)}</ul>

export function Methodology() {
  return (
    <Page sample={false} title={tr("Data and method")} text={tr("Where every number comes from, how the scores work, and what they can't tell you.")}>
      <div className="grid gap-4">
        <Panel title={tr("Open data sources")}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-[15px]">
              <thead><tr className="text-sm text-muted"><th className="pb-2 font-medium">{tr("Source")}</th><th className="pb-2 font-medium">{tr("Used for")}</th><th className="pb-2 font-medium">{tr("Licence")}</th></tr></thead>
              <tbody>{sources.map((s) => <tr key={s.name} className="border-t border-line"><td className="py-2.5 pr-4"><a href={s.url} className={textLink}>{s.name}</a></td><td className="py-2.5 pr-4">{tr(s.use)}</td><td className="py-2.5 text-muted">{s.licence}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="mt-4 text-sm text-muted">{tr("Downloaded on {0}. {1} people, {2} health places, {3} education places and {4} hexagons.", facts.data_date, count(facts.people), count(facts.health_places), count(facts.education_places), facts.hexes)}</p>
        </Panel>
        <Panel title={tr("How the gap score works")}>
          <Points>
            {[
              tr("We count the people who are not within 1 km of a clinic or hospital today, and would be if one opened at the centre of a hexagon. For schools we count children aged 5 to 17."),
              tr("The hexagon that reaches the most people gets 100. The others are compared with it. There are no hidden weights."),
              tr("The Top 5 are chosen together, so nobody is counted twice. That's why they are not simply the five highest scores."),
              tr("Health places are clinics, hospitals, doctors and health centres. Pharmacies are not counted."),
            ]}
          </Points>
        </Panel>
        <Panel title={tr("How the business score works")}>
          <Points>
            {[
              tr("Room to compete ranks areas by residents per shop, counting your own. 80 means more room than 80% of the areas."),
              tr("It doesn't know rent, visitors, office workers or sales. It is not a chance of success."),
            ]}
          </Points>
        </Panel>
        <Panel title={tr("What to keep in mind")}>
          <Points>
            {[
              tr("Places can be missing. With only OpenStreetMap and the official lists, 29.2% of people would be beyond 1 km from a health place instead of 14.8%."),
              tr("The map layers from Open Development Cambodia are from 2012 to 2025, and each one shows its year. They never change a score."),
              tr("Population is a model estimate for 2025."),
              tr("1 km is a straight line, not walking distance or travel time. Rivers and bridges matter."),
              tr("With 500 m or 2 km, most of the Top 5 sites change."),
              tr("The land value is the 2011 tax value, not a market price. No score uses it."),
              tr("We have no ratings, visitor numbers or traffic data, and nobody visited the sites."),
            ]}
          </Points>
        </Panel>
        <Panel title={tr("Listings and AI")}>
          <Points>
            {[
              tr("Listings and payments never change a score or the Top 5."),
              tr("Listings marked \"Demo data\" are invented examples. Domroy doesn't check the others."),
              tr("Scores come from a fixed calculation. AI helped to word the Top 5 explanations, and a script checks every number in them. The Khmer version is a draft until a Khmer reader approves it."),
            ]}
          </Points>
        </Panel>
      </div>
    </Page>
  )
}
