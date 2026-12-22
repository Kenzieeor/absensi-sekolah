import { FastifyInstance } from "fastify";
import {
  createStudent,
  CreateStudentBody,
  deleteStudent,
  getAllStudents,
  StudentParams,
  updateStudent,
  UpdateStudentBody,
} from "../controllers/student.controller";
import { authenticate, requireRole } from "../middleware/auth.middleware";

const createStudentBodySchema = {
  type: "object",
  required: ["nis", "nama", "alamat", "classId"],
  properties: {
    nis: { type: "string", minLength: 1 },
    nama: { type: "string", minLength: 1 },
    alamat: { type: "string", minLength: 1 },
    classId: { type: "string", format: "uuid" },
    status: { type: "string", enum: ["aktif", "nonaktif"] },
    guardians: {
      type: "array",
      items: {
        type: "object",
        required: ["nama", "whatsappNumber", "relationship"],
        properties: {
          nama: { type: "string", minLength: 1 },
          whatsappNumber: { type: "string", minLength: 8 },
          relationship: { type: "string", minLength: 1 },
        },
      },
    },
  },
};

const uuidParamSchema = {
  type: "object",
  required: ["id"],
  properties: {
    id: { type: "string", format: "uuid" },
  },
};

const updateStudentBodySchema = {
  type: "object",
  properties: {
    nis: { type: "string", minLength: 1 },
    nama: { type: "string", minLength: 1 },
    alamat: { type: "string", minLength: 1 },
    classId: { type: "string", format: "uuid" },
    status: { type: "string", enum: ["aktif", "nonaktif"] },
    guardians: {
      type: "array",
      items: {
        type: "object",
        required: ["nama", "whatsappNumber", "relationship"],
        properties: {
          nama: { type: "string", minLength: 1 },
          whatsappNumber: { type: "string", minLength: 8 },
          relationship: { type: "string", minLength: 1 },
        },
      },
    },
  },
};

export async function studentRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);
  fastify.get("/", getAllStudents);
  fastify.post<{ Body: CreateStudentBody }>(
    "/",
    {
      preHandler: [requireRole(["admin", "wali_kelas"])],
      schema: { body: createStudentBodySchema },
    },
    createStudent,
  );

  fastify.patch<{ Params: StudentParams; Body: UpdateStudentBody }>(
    "/:id",
    {
      preHandler: [requireRole(["admin", "wali_kelas"])],
      schema: { params: uuidParamSchema, body: updateStudentBodySchema },
    },
    updateStudent,
  );

  fastify.delete<{ Params: StudentParams }>(
    "/:id",
    {
      preHandler: [requireRole(["admin", "wali_kelas"])],
      schema: { params: uuidParamSchema },
    },
    deleteStudent,
  );
}
