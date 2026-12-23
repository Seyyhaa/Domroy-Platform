import type { Database } from "../db/open.js";
import { toLatLng, type AreaPoint } from "../geo.js";
import type { Listing, ListingInput, ListingQuery, PropertyType } from "./types.js";

export const defaultImage: Record<PropertyType, string> = {
  Shophouse: "/img/shophouse.jpg",
  Office: "/img/office.jpg",
  Retail: "/img/shopfront.jpg",
};

type Row = Record<string, string | number | null>;

function toListing(row: Row, client: string | null): Listing {
  return {
    id: row.id as string,
    title: row.title as string,
    type: row.type as Listing["type"],
    deal: row.deal as Listing["deal"],
    price: row.price as number,
    size: row.size as number,
    areaId: row.area_id as string,
    x: row.x as number,
    y: row.y as number,
    lat: row.lat as number,
    lng: row.lng as number,
    verified: row.verified === 1,
    features: JSON.parse(row.features as string) as string[],
    description: row.description as string,
    agent: row.agent as string,
    imageUrl: row.image as string,
    photos: JSON.parse(row.photos as string) as string[],
    status: row.status as Listing["status"],
    isDemo: row.is_demo === 1,
    mine: client !== null && row.owner === client,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

const order = {
  new: "is_demo ASC, created_at DESC, position ASC, id ASC",
  low: "price ASC, id ASC",
  high: "price DESC, id ASC",
  size: "size DESC, id ASC",
} as const;

/** All SQL for listings is here, so moving to another database changes only this folder and src/db. */
export class ListingRepo {
  constructor(private readonly db: Database) {}

  search(query: ListingQuery, client: string | null): { items: Listing[]; total: number } {
    const where = ["(status = 'Published' OR owner = ?)"];
    const values: (string | number | null)[] = [client];
    const add = (sql: string, ...more: (string | number)[]) => {
      where.push(sql);
      values.push(...more);
    };
    if (query.deal) add("deal = ?", query.deal);
    if (query.type) add("type = ?", query.type);
    if (query.areaId) add("area_id = ?", query.areaId);
    if (query.minPrice !== undefined) add("price >= ?", query.minPrice);
    if (query.maxPrice !== undefined) add("price <= ?", query.maxPrice);
    if (query.minSize !== undefined) add("size >= ?", query.minSize);
    if (query.maxSize !== undefined) add("size <= ?", query.maxSize);
    if (query.verified) add("verified = 1");
    if (query.ids) add(`id IN (${query.ids.map(() => "?").join(", ") || "NULL"})`, ...query.ids);
    if (query.bbox) {
      const { south, north, west, east } = query.bbox;
      add("lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?", south, north, west, east);
    }
    if (query.q) {
      const like = `%${query.q.toLowerCase().replace(/[\\%_]/g, "\\$&")}%`;
      add("lower(title || ' ' || type || ' ' || features) LIKE ? ESCAPE '\\'", like);
    }
    const filter = where.join(" AND ");
    const { total } = this.db
      .prepare(`SELECT count(*) AS total FROM listings WHERE ${filter}`)
      .get(...values) as { total: number };
    const rows = this.db
      .prepare(
        `SELECT * FROM listings WHERE ${filter} ORDER BY ${order[query.sort]} LIMIT ? OFFSET ?`,
      )
      .all(...values, query.pageSize, (query.page - 1) * query.pageSize) as Row[];
    return { items: rows.map((row) => toListing(row, client)), total };
  }

  /** Drafts are only found by their owner. */
  find(id: string, client: string | null): Listing | null {
    const row = this.db
      .prepare("SELECT * FROM listings WHERE id = ? AND (status = 'Published' OR owner = ?)")
      .get(id, client) as Row | undefined;
    return row ? toListing(row, client) : null;
  }

  exists(id: string): boolean {
    return this.db.prepare("SELECT 1 FROM listings WHERE id = ?").get(id) !== undefined;
  }

  area(id: string): AreaPoint | null {
    return (
      (this.db.prepare("SELECT x, y, lat, lng FROM areas WHERE id = ?").get(id) as unknown as
        AreaPoint | undefined) ?? null
    );
  }

  insert(id: string, owner: string, input: ListingInput, area: AreaPoint): void {
    const now = new Date().toISOString();
    const { lat, lng } = toLatLng(input, area);
    this.db
      .prepare(
        `INSERT INTO listings (id, owner, title, type, deal, price, size, area_id, x, y, lat, lng,
           features, description, agent, image, photos, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        owner,
        input.title,
        input.type,
        input.deal,
        input.price,
        input.size,
        input.areaId,
        input.x,
        input.y,
        lat,
        lng,
        JSON.stringify(input.features),
        input.description,
        input.agent,
        input.photos[0] ?? defaultImage[input.type],
        JSON.stringify(input.photos),
        input.status,
        now,
        now,
      );
  }

  update(id: string, input: ListingInput, area: AreaPoint): void {
    const { lat, lng } = toLatLng(input, area);
    this.db
      .prepare(
        `UPDATE listings SET title = ?, type = ?, deal = ?, price = ?, size = ?, area_id = ?,
           x = ?, y = ?, lat = ?, lng = ?, features = ?, description = ?, agent = ?, image = ?,
           photos = ?, status = ?, updated_at = ? WHERE id = ?`,
      )
      .run(
        input.title,
        input.type,
        input.deal,
        input.price,
        input.size,
        input.areaId,
        input.x,
        input.y,
        lat,
        lng,
        JSON.stringify(input.features),
        input.description,
        input.agent,
        input.photos[0] ?? defaultImage[input.type],
        JSON.stringify(input.photos),
        input.status,
        new Date().toISOString(),
        id,
      );
  }

  delete(id: string): void {
    this.db.prepare("DELETE FROM listings WHERE id = ?").run(id);
  }
}
