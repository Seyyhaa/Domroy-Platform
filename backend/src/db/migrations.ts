/** Add new migrations to the end. Never edit one that has already been merged. */
export const migrations: string[] = [
  `
  CREATE TABLE areas (
    id    TEXT PRIMARY KEY,
    name  TEXT NOT NULL,
    khmer TEXT NOT NULL,
    x     REAL NOT NULL,
    y     REAL NOT NULL,
    lat   REAL NOT NULL,
    lng   REAL NOT NULL
  ) STRICT;

  CREATE TABLE area_scores (
    area_id     TEXT NOT NULL REFERENCES areas(id) ON DELETE CASCADE,
    category    TEXT NOT NULL,
    score       INTEGER NOT NULL,
    demand      INTEGER NOT NULL,
    access      INTEGER NOT NULL,
    room        INTEGER NOT NULL,
    competitors INTEGER NOT NULL,
    direct      INTEGER NOT NULL,
    PRIMARY KEY (area_id, category)
  ) STRICT;

  CREATE TABLE chat_answers (
    area_id  TEXT NOT NULL,
    category TEXT NOT NULL,
    intent   TEXT NOT NULL,
    en       TEXT NOT NULL,
    km       TEXT NOT NULL,
    PRIMARY KEY (area_id, category, intent)
  ) STRICT;

  CREATE TABLE listings (
    id          TEXT PRIMARY KEY,
    owner       TEXT,
    title       TEXT NOT NULL,
    type        TEXT NOT NULL CHECK (type IN ('Shophouse', 'Office', 'Retail')),
    deal        TEXT NOT NULL CHECK (deal IN ('rent', 'sale')),
    price       REAL NOT NULL CHECK (price > 0),
    size        REAL NOT NULL CHECK (size > 0),
    area_id     TEXT NOT NULL REFERENCES areas(id),
    x           REAL NOT NULL,
    y           REAL NOT NULL,
    lat         REAL NOT NULL,
    lng         REAL NOT NULL,
    verified    INTEGER NOT NULL DEFAULT 0,
    features    TEXT NOT NULL DEFAULT '[]',
    description TEXT NOT NULL DEFAULT '',
    agent       TEXT NOT NULL,
    image       TEXT NOT NULL,
    photos      TEXT NOT NULL DEFAULT '[]',
    status      TEXT NOT NULL DEFAULT 'Published' CHECK (status IN ('Published', 'Draft')),
    is_demo     INTEGER NOT NULL DEFAULT 0,
    position    INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
  ) STRICT;
  CREATE INDEX listings_search ON listings (status, deal, area_id, type, price);
  CREATE INDEX listings_map ON listings (lat, lng);
  CREATE INDEX listings_owner ON listings (owner);

  CREATE TABLE saved_listings (
    client     TEXT NOT NULL,
    listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (client, listing_id)
  ) STRICT;

  CREATE TABLE inquiries (
    id         TEXT PRIMARY KEY,
    client     TEXT NOT NULL,
    listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    message    TEXT NOT NULL,
    created_at TEXT NOT NULL
  ) STRICT;
  CREATE INDEX inquiries_client ON inquiries (client, created_at);
  `,
];
