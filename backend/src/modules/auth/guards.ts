import { fromNodeHeaders } from "better-auth/node";
import type { Request } from "express";
import { HttpError } from "../../middleware/errors.js";
import { isRole, type Auth, type Role } from "./auth.js";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  email_confirmed: boolean;
  role: Role;
};

/** The signed-in person, or undefined. The role always comes from the database. */
export async function currentUser(auth: Auth, req: Request): Promise<CurrentUser | undefined> {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session) return undefined;
  const { id, name, email, emailVerified, role } = session.user;
  return { id, name, email, email_confirmed: emailVerified, role: isRole(role) ? role : "user" };
}

export async function requireUser(auth: Auth, req: Request): Promise<CurrentUser> {
  const user = await currentUser(auth, req);
  if (!user) throw new HttpError(401, "sign_in_required", "Please sign in first.");
  return user;
}

export async function requireRole(auth: Auth, req: Request, allowed: Role[]) {
  const user = await requireUser(auth, req);
  if (!allowed.includes(user.role)) {
    throw new HttpError(403, "not_allowed", "Your account type cannot do this.");
  }
  return user;
}
