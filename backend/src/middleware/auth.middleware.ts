import { FastifyRequest, FastifyReply } from "fastify";
import { createClient } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { db, profiles, UserRole } from "../db";
import { env } from "../config/env";

const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY);

declare module "fastify" {
  interface FastifyRequest {
    user?: typeof profiles.$inferSelect;
  }
}

export async function authenticate(req: FastifyRequest, res: FastifyReply) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    return res
      .status(401)
      .send({ message: "Token autentikasi tidak ditemukan" });
  }

  const token = authHeader.split(" ")[1];

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token);

  if (error || !user) {
    return res
      .status(401)
      .send({ message: "Sesi tidak valid atau telah berakhir" });
  }

  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, user.id));

  if (!profile) {
    return res.status(403).send({ message: "Profil pengguna tidak ditemukan" });
  }

  req.user = profile;
}

export function requireRole(allowedRoles: Array<UserRole>) {
  return async (req: FastifyRequest, res: FastifyReply) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).send({
        message: "Anda tidak memiliki izin untuk mengakses fitur ini",
      });
    }
  };
}
