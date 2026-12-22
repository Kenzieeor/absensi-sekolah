import { FastifyInstance } from "fastify";
import {
  getAttendances,
  GetAttendanceQuery,
  manualAttendance,
  ManualAttendanceBody,
  scanAttendance,
  ScanAttendanceBody,
} from "../controllers/attendance.controller";
import { authenticate, requireRole } from "../middleware/auth.middleware";

const scanBodySchema = {
  type: "object",
  required: ["qrToken"],
  properties: {
    qrToken: { type: "string", format: "uuid" },
  },
};

const manualBodySchema = {
  type: "object",
  required: ["studentId", "attendanceDate", "status"],
  properties: {
    studentId: { type: "string", format: "uuid" },
    attendanceDate: { type: "string", format: "date" },
    status: { type: "string", enum: ["hadir", "terlambat", "sakit"] },
  },
};

export async function attendanceRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);

  // Semua user yang login (guru, wali_kelas, admin) bisa melihat rekap presensi & scan QR
  fastify.get<{ Querystring: GetAttendanceQuery }>("/", getAttendances);

  fastify.post<{ Body: ScanAttendanceBody }>(
    "/scan",
    { schema: { body: scanBodySchema } },
    scanAttendance,
  );

  // Input manual (misal status "sakit") khusus wali_kelas & admin
  fastify.post<{ Body: ManualAttendanceBody }>(
    "/manual",
    {
      preHandler: [requireRole(["admin", "wali_kelas"])],
      schema: { body: manualBodySchema },
    },
    manualAttendance,
  );
}
