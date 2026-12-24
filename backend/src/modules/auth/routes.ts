import { Router } from "express";
import { z } from "zod";
import { HttpError, parse } from "../../middleware/errors.js";
import type { Auth } from "./auth.js";
import { currentUser, requireUser } from "./guards.js";

export function accountRoutes(auth: Auth, sendsEmail: boolean) {
  const router = Router();

  // The website shows a button only for the ways to sign in that are set up.
  router.get("/sign-in-options", (_req, res) => {
    res.json({ google: Boolean(auth.options.socialProviders?.google) });
  });

  router.get("/me", async (req, res) => {
    const user = await currentUser(auth, req);
    const { internalAdapter } = await auth.$context;
    // Someone who only uses Google has no password.
    const has_password = user
      ? Boolean(await internalAdapter.findCredentialAccount(user.id))
      : false;
    res.json({ user: user ?? null, sends_email: sendsEmail, has_password });
  });

  // People describe themselves here. It is not proof, and admin is never a choice.
  router.patch("/me/role", async (req, res) => {
    const user = await requireUser(auth, req);
    const { role } = parse(
      z.strictObject({ role: z.enum(["user", "landlord", "broker"]) }),
      req.body,
    );
    if (user.role === "admin") {
      throw new HttpError(403, "not_allowed", "An admin account cannot change its type here.");
    }
    const { internalAdapter } = await auth.$context;
    await internalAdapter.updateUser(user.id, { role });
    res.json({ user: { ...user, role } });
  });

  return router;
}
