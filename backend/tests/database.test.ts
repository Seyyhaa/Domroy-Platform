import { once } from "node:events";
import { connect, createServer, type AddressInfo } from "node:net";
import { MongoClient } from "mongodb";
import { afterAll, beforeAll, expect, test } from "vitest";
import { keepConnecting } from "../src/db/client.js";
import { testDatabase } from "./helpers/database.js";

let database: Awaited<ReturnType<typeof testDatabase>>;
beforeAll(async () => {
  database = await testDatabase();
}, 120_000);
afterAll(() => database.stop());

test("the database works after a start while it was down", async () => {
  // A door to the real database that is closed at first.
  const real = new URL(database.uri);
  const door = createServer((socket) => {
    const onward = connect(Number(real.port || 27017), real.hostname);
    socket.pipe(onward).pipe(socket);
    socket.on("error", () => onward.destroy());
    onward.on("error", () => socket.destroy());
  });
  door.listen(0, "127.0.0.1");
  await once(door, "listening");
  const { port } = door.address() as AddressInfo;
  door.close();
  await once(door, "close");

  const client = new MongoClient(`mongodb://127.0.0.1:${port}/?directConnection=true`, {
    serverSelectionTimeoutMS: 300,
  });
  const connected = keepConnecting(client, 50);
  await expect(client.db("test").command({ ping: 1 })).rejects.toThrow();

  door.listen(port, "127.0.0.1");
  await connected;
  expect(await client.db("test").command({ ping: 1 })).toMatchObject({ ok: 1 });

  await client.close();
  door.close();
});
