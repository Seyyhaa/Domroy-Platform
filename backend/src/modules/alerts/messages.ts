import type { OpenData } from "../../data/load.js";
import type { AlertArea, FoundPlace } from "./area.js";

const LISTED = 5;
type Subject = { type: string; area: AlertArea };

const distance = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);
const radiusName = (r: string) => (r === "500" ? "500 m" : `${Number(r) / 1000} km`);
const typeName = (data: OpenData, type: string) => data.places.typeById.get(type)?.name ?? type;

function areaName(data: OpenData, area: AlertArea) {
  if (area.kind === "sangkat")
    return `in Sangkat ${data.sangkatById.get(area.id)?.name ?? area.id}`;
  const place = data.areaById.get(area.id);
  return `within ${radiusName(area.radius)} of the area you chose in ${place?.sangkat ?? area.id}`;
}

export const subject = (data: OpenData, { type, area }: Subject) =>
  `${typeName(data, type)} ${areaName(data, area)}`;

const line = (area: AlertArea) => (p: FoundPlace) => {
  const name = p.name?.slice(0, 80) ?? "No published name";
  return area.kind === "hex" ? `• ${name}, ${distance(p.distance_m)} away` : `• ${name}`;
};

const mapLink = (siteUrl: string, { type, area }: Subject) => {
  const url = new URL("/explore", siteUrl);
  url.searchParams.set("layer", type);
  if (area.kind === "hex") url.searchParams.set("hex", area.id);
  return `Map: ${url.href}`;
};

const sourceLine = (places: FoundPlace[]) =>
  `Source: ${[...new Set(places.flatMap((p) => p.sources))].join(", ")}`;

export function newPlaces(data: OpenData, siteUrl: string, alert: Subject, fresh: FoundPlace[]) {
  const listed = fresh.slice(0, LISTED);
  return [
    `New in the open data: ${fresh.length} × ${subject(data, alert)}`,
    "",
    ...listed.map(line(alert.area)),
    ...(fresh.length > LISTED ? [`and ${fresh.length - LISTED} more`] : []),
    "",
    "It may have opened earlier and only now been added to the data. Check on the ground.",
    sourceLine(listed),
    mapLink(siteUrl, alert),
  ].join("\n");
}

export function alertOn(data: OpenData, siteUrl: string, alert: Subject, now: FoundPlace[]) {
  return [
    `Alert on: ${subject(data, alert)}`,
    `The open data has ${now.length} there today. The real number can be higher.`,
    "I will write when an update of the open data adds one.",
    mapLink(siteUrl, alert),
  ].join("\n");
}

/** Shows what an alert looks like with a real place, and says clearly that it is not new. */
export function example(data: OpenData, siteUrl: string, alert: Subject, now: FoundPlace[]) {
  const nearest = now.slice(0, 1);
  return [
    "TEST. This is what an alert looks like. The place below is real, but it is not new.",
    "",
    subject(data, alert),
    ...(nearest.length
      ? [...nearest.map(line(alert.area)), sourceLine(nearest)]
      : ["The open data has none here yet."]),
    mapLink(siteUrl, alert),
  ].join("\n");
}

export const help = [
  "Domroy tells you when open data shows a new competitor near an area you chose.",
  "",
  "/alerts shows your alerts",
  "/remove 1 deletes the first alert in that list",
  "/test shows what an alert looks like",
  "/stop disconnects this chat",
].join("\n");
