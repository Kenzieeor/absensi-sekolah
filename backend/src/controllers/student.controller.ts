import { FastifyReply, FastifyRequest } from "fastify";
import {
  db,
  guardians,
  studentGuardians,
  students,
  StudentStatus,
} from "../db";
import { eq } from "drizzle-orm";

interface GuardianInput {
  nama: string;
  whatsappNumber: string;
  relationship: string;
}

export interface CreateStudentBody {
  nis: string;
  nama: string;
  alamat: string;
  classId: string;
  status?: StudentStatus;
  guardians?: GuardianInput[];
}

export interface UpdateStudentBody {
  nis?: string;
  nama?: string;
  alamat?: string;
  classId?: string;
  status?: StudentStatus;
  guardians?: GuardianInput[];
}

export interface StudentParams {
  id: string;
}

function formatWhatsAppE164(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, "");
  if (cleaned.startsWith("08")) return "+62" + cleaned.slice(1);
  if (cleaned.startsWith("628")) return "+" + cleaned;
  return cleaned;
}

export async function getAllStudents(req: FastifyRequest, res: FastifyReply) {
  try {
    const data = await db.query.students.findMany({
      with: {
        class: true,
        guardians: {
          with: {
            guardian: true,
          },
        },
      },

      orderBy: (students, { asc }) => [asc(students.nama)],
    });

    return res.send({ data });
  } catch (error) {
    req.log.error(error);
    return res.status(500).send({ message: "Gagal mengambil data siswa" });
  }
}

export async function createStudent(
  req: FastifyRequest<{ Body: CreateStudentBody }>,
  res: FastifyReply,
) {
  try {
    const {
      nis,
      nama,
      alamat,
      classId,
      status,
      guardians: guardianList,
    } = req.body;

    const createdStudent = await db.transaction(async (tx) => {
      const [newStudent] = await tx
        .insert(students)
        .values({
          nis: nis.trim(),
          nama: nama.trim(),
          alamat: alamat.trim(),
          classId,
          status,
        })
        .returning();

      if (guardianList && guardianList.length > 0) {
        for (const item of guardianList) {
          const waFormatted = formatWhatsAppE164(item.whatsappNumber);

          let [existingGuardian] = await tx
            .select()
            .from(guardians)
            .where(eq(guardians.whatsappNumber, waFormatted));

          if (!existingGuardian) {
            [existingGuardian] = await tx
              .insert(guardians)
              .values({
                nama: item.nama.trim(),
                whatsappNumber: waFormatted,
              })
              .returning();
          }

          await tx
            .insert(studentGuardians)
            .values({
              studentId: newStudent.id,
              guardianId: existingGuardian.id,
              relationship: item.relationship.trim(),
            })
            .onConflictDoNothing();
        }
      }

      return newStudent;
    });

    const result = await db.query.students.findFirst({
      where: eq(students.id, createdStudent.id),
      with: {
        class: true,
        guardians: {
          with: {
            guardian: true,
          },
        },
      },
    });

    return res.status(201).send({
      message: "Data siswa berhasil ditambahkan",
      data: result,
    });
  } catch (error) {
    req.log.error(error);
    return res.status(500).send({ message: "Gagal menambahkan data siswa" });
  }
}

export async function updateStudent(
  req: FastifyRequest<{ Params: StudentParams; Body: UpdateStudentBody }>,
  res: FastifyReply,
) {
  try {
    const { id } = req.params;
    const {
      nis,
      nama,
      alamat,
      classId,
      status,
      guardians: guardianList,
    } = req.body;

    // 1. Cek apakah siswa ada di database
    const existingStudent = await db.query.students.findFirst({
      where: eq(students.id, id),
    });

    if (!existingStudent) {
      return res.status(404).send({ message: "Data siswa tidak ditemukan" });
    }

    // 2. Jalankan update dalam transaksi agar perubahan siswa & wali sinkron
    await db.transaction(async (tx) => {
      const updateData: Partial<typeof students.$inferInsert> = {
        updatedAt: new Date(),
      };

      if (nis !== undefined) updateData.nis = nis.trim();
      if (nama !== undefined) updateData.nama = nama.trim();
      if (alamat !== undefined) updateData.alamat = alamat.trim();
      if (classId !== undefined) updateData.classId = classId;
      if (status !== undefined) updateData.status = status;

      await tx.update(students).set(updateData).where(eq(students.id, id));

      // Jika field guardians dikirim, perbarui daftar wali siswa tersebut
      if (guardianList !== undefined) {
        // Hapus relasi wali lama siswa ini (data master di tabel guardians tetap aman)
        await tx
          .delete(studentGuardians)
          .where(eq(studentGuardians.studentId, id));

        for (const item of guardianList) {
          const waFormatted = formatWhatsAppE164(item.whatsappNumber);

          let [existingGuardian] = await tx
            .select()
            .from(guardians)
            .where(eq(guardians.whatsappNumber, waFormatted));

          if (!existingGuardian) {
            [existingGuardian] = await tx
              .insert(guardians)
              .values({
                nama: item.nama.trim(),
                whatsappNumber: waFormatted,
              })
              .returning();
          } else {
            // Perbarui nama orang tua jika diubah saat edit
            await tx
              .update(guardians)
              .set({ nama: item.nama.trim(), updatedAt: new Date() })
              .where(eq(guardians.id, existingGuardian.id));
          }

          await tx
            .insert(studentGuardians)
            .values({
              studentId: id,
              guardianId: existingGuardian.id,
              relationship: item.relationship.trim(),
            })
            .onConflictDoNothing();
        }
      }
    });

    // 3. Ambil ulang data lengkap beserta relasinya untuk dikembalikan ke client
    const result = await db.query.students.findFirst({
      where: eq(students.id, id),
      with: {
        class: true,
        guardians: {
          with: {
            guardian: true,
          },
        },
      },
    });

    return res.send({
      message: "Data siswa berhasil diperbarui",
      data: result,
    });
  } catch (error) {
    req.log.error(error);
    return res.status(500).send({ message: "Gagal memperbarui data siswa" });
  }
}

export async function deleteStudent(
  req: FastifyRequest<{ Params: StudentParams }>,
  res: FastifyReply,
) {
  try {
    const { id } = req.params;

    const [deletedStudent] = await db
      .delete(students)
      .where(eq(students.id, id))
      .returning();

    if (!deletedStudent) {
      return res.status(404).send({ message: "Data siswa tidak ditemukan" });
    }

    return res.send({
      message: "Data siswa berhasil dihapus",
      data: deletedStudent,
    });
  } catch (error) {
    req.log.error(error);
    return res.status(500).send({ message: "Gagal menghapus data siswa" });
  }
}
