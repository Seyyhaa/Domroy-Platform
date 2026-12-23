import { describe, expect, it } from "vitest";
import { migrate, openDatabase } from "../src/db/open.js";
import { seed } from "../src/db/seed.js";

describe("database setup", () => {
  it("can run again without changing people's data", () => {
    const db = openDatabase();
    expect(seed(db)).toEqual({ areas: 8, scores: 48, listings: 14 });
    db.exec("INSERT INTO saved_listings VALUES ('someone', 'p1', '2026-12-24')");
    db.exec("UPDATE listings SET price = 1 WHERE id = 'p1'");

    expect(migrate(db)).toBe(0);
    seed(db);

    expect(db.prepare("SELECT count(*) AS n FROM listings").get()).toMatchObject({ n: 14 });
    expect(db.prepare("SELECT count(*) AS n FROM saved_listings").get()).toMatchObject({ n: 1 });
    expect(db.prepare("SELECT price FROM listings WHERE id = 'p1'").get()).toMatchObject({
      price: 1800,
    });
    db.close();
  });
});
