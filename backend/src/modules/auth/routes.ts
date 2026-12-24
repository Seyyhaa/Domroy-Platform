import { Router } from "express";
import { z } from "zod";
import { HttpError, parse } from "../../middleware/errors.js";
import type { Auth } from "./auth.js";
import { currentUser, requireUser } from "./guards.js";

export function accountRoutes(auth: Auth, sendsEmail: boolean) {
  const router = Router();

  router.get("/me", async (req, res) => {
    res.json({ user: (await currentUser(auth, req)) ?? null, sends_email: sendsEmail });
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
