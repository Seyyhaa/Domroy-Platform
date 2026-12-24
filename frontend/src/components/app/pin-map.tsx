import L from "leaflet"
import { MapContainer, Marker, useMapEvents } from "react-leaflet"
import { CityOnly, PHNOM_PENH, ResizeWatcher, Tiles } from "./base-map"
import { SangkatLines } from "./sangkat-lines"

const icon = L.divIcon({ className: "dr-icon", iconSize: [0, 0], html: '<span class="dr-pin"><span></span></span>' })

function Clicks({ onPick }: { onPick: (lat: number, lon: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) })
  return null
}

/** A small map with one pin. With onPick, a click moves the pin. */
export default function PinMap({ pin, onPick }: { pin: { lat: number; lon: number } | null; onPick?: (lat: number, lon: number) => void }) {
  return (
    <MapContainer center={pin ? [pin.lat, pin.lon] : PHNOM_PENH} zoom={pin ? 14 : 11} minZoom={10} scrollWheelZoom={!!onPick} className={`size-full ${onPick ? "!cursor-crosshair" : ""}`}>
      <Tiles />
      <CityOnly />
      <SangkatLines />
      <ResizeWatcher />
      {onPick && <Clicks onPick={onPick} />}
      {pin && <Marker position={[pin.lat, pin.lon]} icon={icon} interactive={false} />}
    </MapContainer>
  )
}
