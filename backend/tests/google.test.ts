import { exportJWK, generateKeyPair, SignJWT } from "jose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createAuth } from "../src/modules/auth/auth.js";
import { openData } from "./helpers/data.js";
import { testDatabase } from "./helpers/database.js";

const siteUrl = "http://localhost:5173";
const secret = "test-secret-that-is-longer-than-32-characters";
const password = "a long test sentence";
const google = { clientId: "test-client", clientSecret: "test-client-secret" };

let database: Awaited<ReturnType<typeof testDatabase>>;
let app: ReturnType<typeof createApp>;
/** What the pretend Google says about the person who signs in. */
let profile: Record<string, unknown>;
let people = 0;

const build = (withGoogle: boolean) => {
  const { client, db } = database;
  const options = { client, db, secret, baseURL: siteUrl, rateLimit: false };
  const auth = createAuth({ ...options, ...(withGoogle && { google }) });
  return createApp({ data: openData, accounts: { auth, db, siteUrl } });
};

beforeAll(async () => {
  database = await testDatabase();
  app = build(true);
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const key = { ...(await exportJWK(publicKey)), kid: "test", alg: "RS256" };
  vi.stubGlobal("fetch", async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.startsWith("https://www.googleapis.com/oauth2/v3/certs")) {
      return Response.json({ keys: [key] });
    }
    if (!url.startsWith("https://oauth2.googleapis.com/token"))
      throw new Error(`Not faked: ${url}`);
    const id_token = await new SignJWT(profile)
      .setProtectedHeader({ alg: "RS256", kid: "test" })
      .setIssuer("https://accounts.google.com")
      .setAudience(google.clientId)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(privateKey);
    return Response.json({ access_token: "google-token", id_token, token_type: "Bearer" });
  });
}, 120_000);
afterAll(async () => {
  vi.unstubAllGlobals();
  await database.stop();
});
beforeEach(() => {
  people += 1;
  const email = `google${people}@example.com`;
  profile = { sub: `google-${people}`, email, email_verified: true, name: "Dara" };
});

const agent = () => request.agent(app).set("Origin", siteUrl);
const pages = {
  callbackURL: "/explore?layer=clinic&hex=8865846999fffff",
  newUserCallbackURL: "/sign-up?google=1&next=%2Fmy-properties%2Fnew",
  errorCallbackURL: "/sign-in?next=%2Fexplore",
};
const start = (client: ReturnType<typeof agent>, body = {}) =>
  client.post("/api/auth/sign-in/social").send({ provider: "google", ...pages, ...body });
/** Presses the button, then comes back from the pretend Google. */
async function comeBack(client: ReturnType<typeof agent>, answer = "code=test") {
  const url = new URL((await start(client)).body.url);
  return client.get(`/api/auth/callback/google?${answer}&state=${url.searchParams.get("state")}`);
}
const me = async (client: ReturnType<typeof agent>) => (await client.get("/api/me")).body.user;

describe("Continue with Google", () => {
  it("is only offered when it is set up", async () => {
    expect((await agent().get("/api/sign-in-options")).body).toEqual({ google: true });
    const without = request(build(false));
    expect((await without.get("/api/sign-in-options")).body).toEqual({ google: false });
    const res = await without
      .post("/api/auth/sign-in/social")
      .set("Origin", siteUrl)
      .send({ provider: "google", ...pages });
    expect(res.status).toBe(404);
  });

  it("sends people to Google and back to the public website", async () => {
    const url = new URL((await start(agent())).body.url);
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("redirect_uri")).toBe(`${siteUrl}/api/auth/callback/google`);
    expect(url.searchParams.get("scope")?.split(" ").sort()).toEqual([
      "email",
      "openid",
      "profile",
    ]);
    expect(url.href).not.toContain(google.clientSecret);
  });

  it("makes a plain account once, then signs in to the same one", async () => {
    profile.role = "admin";
    const first = agent();
    expect((await comeBack(first)).headers.location).toBe(pages.newUserCallbackURL);
    const user = await me(first);
    expect(user).toMatchObject({ name: "Dara", email: profile.email, role: "user" });
    expect((await first.patch("/api/me/role").send({ role: "landlord" })).status).toBe(200);

    const again = agent();
    expect((await comeBack(again)).headers.location).toBe(pages.callbackURL);
    expect(await me(again)).toEqual({ ...user, role: "landlord" });
  });

  it("does not store a readable Google token", async () => {
    await comeBack(agent());
    const account = await database.db
      .collection("account")
      .findOne({ accountId: `google-${people}` });
    expect(account?.accessToken).toBeTruthy();
    expect(account?.accessToken).not.toContain("google-token");
  });

  it("never joins a password account, because its email was not checked", async () => {
    const body = { name: "Test", email: profile.email, password };
    expect((await agent().post("/api/auth/sign-up/email").send(body)).status).toBe(200);
    const visitor = agent();
    const { location } = (await comeBack(visitor)).headers;
    expect(location).toBe(`${pages.errorCallbackURL}&error=account_not_linked`);
    expect(await me(visitor)).toBeNull();
  });

  it("joins a password account after its email was confirmed", async () => {
    const owner = agent();
    const body = { name: "Test", email: profile.email, password };
    await owner.post("/api/auth/sign-up/email").send(body);
    await database.db
      .collection("user")
      .updateOne({ email: profile.email }, { $set: { emailVerified: true } });
    const visitor = agent();
    expect((await comeBack(visitor)).headers.location).toBe(pages.callbackURL);
    expect((await me(visitor)).id).toBe((await me(owner)).id);
    // This account has a password, so deleting it needs the password, also after Google.
    expect((await visitor.post("/api/auth/delete-user").send({})).status).toBe(400);
  });

  it("deletes an account without a password only right after signing in", async () => {
    const dara = agent();
    await comeBack(dara);
    const { body } = await dara.get("/api/me");
    expect(body).toMatchObject({ has_password: false, user: { email_confirmed: true } });
    const sessions = database.db.collection("session");
    const signedInAt = async (minutesAgo: number) => {
      const createdAt = new Date(Date.now() - minutesAgo * 60_000);
      await sessions.updateMany({}, { $set: { createdAt } });
    };
    await signedInAt(11);
    expect((await dara.post("/api/auth/delete-user").send({})).status).toBe(400);
    expect(await me(dara)).not.toBeNull();
    await signedInAt(5);
    expect((await dara.post("/api/auth/delete-user").send({})).status).toBe(200);
    expect(await me(dara)).toBeNull();
    expect(await database.db.collection("user").countDocuments({ email: profile.email })).toBe(0);
  });

  it("goes back to the sign-in page when someone cancels", async () => {
    const { location } = (await comeBack(agent(), "error=access_denied")).headers;
    expect(location).toBe(`${pages.errorCallbackURL}&error=access_denied`);
  });

  it("refuses an answer that another browser started", async () => {
    const url = new URL((await start(agent())).body.url);
    const other = agent();
    await other.get(`/api/auth/callback/google?code=test&state=${url.searchParams.get("state")}`);
    expect(await me(other)).toBeNull();
  });

  it("never sends people to another website afterwards", async () => {
    const res = await start(agent(), { callbackURL: "https://evil.example/" });
    expect(res.status).toBe(403);
  });
});
