import L from "leaflet"
import { useEffect, useMemo } from "react"
import { Circle, GeoJSON, MapContainer, Marker, Polygon, useMap } from "react-leaflet"
import { PHNOM_PENH, ResizeWatcher, Tiles } from "@/components/app/base-map"
import { SangkatLines } from "@/components/app/sangkat-lines"
import type { HexMap, HexProps, Listing, Radius, Site } from "@/lib/api"
import { listingPrice, listingTitle } from "@/lib/labels"
import { stepOf, type LayerId } from "./layers"

type Props = {
  hexes: HexMap
  layer: LayerId
  values: Map<string, number | null>
  selected: HexProps | null
  radius: Radius
  sites: Site[]
  listings: Listing[]
  label: (hex: HexProps) => string
  onSelect: (hex: HexProps | null) => void
  onOpenListing: (id: string) => void
  onReady: (map: L.Map) => void
}

const credit = 'Data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, <a href="https://overturemaps.org">Overture Maps Foundation</a>, <a href="https://www.worldpop.org">WorldPop</a>'

function Ready({ onReady }: { onReady: (m: L.Map) => void }) {
  const map = useMap()
  useEffect(() => onReady(map), [map, onReady])
  return null
}

export default function MapView({ hexes, layer, values, selected, radius, sites, listings, label, onSelect, onOpenListing, onReady }: Props) {
  const byId = useMemo(() => new Map(hexes.features.map((f) => [f.properties.hex_id, f])), [hexes])
  const shape = selected && byId.get(selected.hex_id)

  /* Leaflet reads these only when it draws the layer, so the key redraws it when they change. */
  const cells = useMemo(() => (
    <GeoJSON
      key={`${layer}-${values.size}`}
      data={hexes}
      attribution={credit}
      style={(f) => {
        const step = stepOf(layer, values.get((f?.properties as HexProps).hex_id))
        return { className: `dr-hex dr-step-${step ?? "none"}` }
      }}
      onEachFeature={(f, l) => {
        const hex = f.properties as HexProps
        l.bindTooltip(() => label(hex), { sticky: true, direction: "top", className: "dr-tip" })
        l.on("click", (e: L.LeafletMouseEvent) => { L.DomEvent.stopPropagation(e); onSelect(hex) })
      }}
    />
  ), [hexes, layer, values, label, onSelect])

  return (
    <MapContainer center={PHNOM_PENH} zoom={11} minZoom={10} zoomControl={false} className="absolute inset-0 z-0">
      <Tiles />
      {cells}
      <SangkatLines />
      <ResizeWatcher />
      <Ready onReady={onReady} />
      {shape && selected && (
        <>
          <Circle center={[selected.lat, selected.lon]} radius={radius} interactive={false} className="dr-radius" />
          <Polygon positions={shape.geometry.coordinates[0].map(([lon, lat]) => [lat, lon])} interactive={false} className="dr-selected" />
        </>
      )}
      {sites.map((s) => {
        const hex = byId.get(s.hex_id)?.properties
        return hex && (
          <Marker
            key={s.hex_id}
            position={[s.lat, s.lon]}
            title={`${s.rank}. ${s.sangkat}`}
            alt={`${s.rank}. ${s.sangkat}`}
            zIndexOffset={1000}
            icon={L.divIcon({ className: "dr-icon", iconSize: [0, 0], html: `<span class="dr-rank">${s.rank}</span>` })}
            eventHandlers={{ click: () => onSelect(hex), keypress: (e) => { if (e.originalEvent.key === "Enter") onSelect(hex) } }}
          />
        )
      })}
      {listings.map((l) => (
        <Marker
          key={l.id}
          position={[l.lat, l.lon]}
          title={listingTitle(l)}
          alt={listingTitle(l)}
          icon={L.divIcon({ className: "dr-icon", iconSize: [0, 0], html: `<span class="dr-price">${listingPrice(l)}</span>` })}
          eventHandlers={{ click: () => onOpenListing(l.id) }}
        />
      ))}
    </MapContainer>
  )
}
