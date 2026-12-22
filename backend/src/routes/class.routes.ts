import { FastifyInstance } from "fastify";
import {
  ClassBody,
  ClassParams,
  createClass,
  deleteClass,
  getAllClasses,
  updateClass,
} from "../controllers/class.controller";
import { authenticate, requireRole } from "../middleware/auth.middleware";

const createBodySchema = {
  type: "object",
  required: ["nama"],
  properties: {
    nama: { type: "string", minLength: 1 },
    waliKelasId: { type: ["string", "null"], format: "uuid" },
  },
};

const updateClassBodySchema = {
  type: "object",
  properties: {
    nama: { type: "string", minLength: 1 },
    waliKelasId: { type: ["string", "null"], format: "uuid" },
  },
};

const uuidParamSchema = {
  type: "object",
  required: ["id"],
  properties: {
    id: { type: "string", format: "uuid" },
  },
};

export async function classRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);
  fastify.get("/", getAllClasses);
  fastify.post<{ Body: ClassBody }>(
    "/",
    {
      preHandler: [requireRole(["admin", "wali_kelas"])],
      schema: { body: createBodySchema },
    },
    createClass,
  );

  fastify.patch(
    "/:id",
    { schema: { params: uuidParamSchema, body: updateClassBodySchema } },
    updateClass,
  );

  fastify.delete<{ Params: ClassParams }>(
    "/:id",
    {
      preHandler: [requireRole(["admin", "wali_kelas"])],
      schema: { params: uuidParamSchema },
    },
    deleteClass,
  );
}
