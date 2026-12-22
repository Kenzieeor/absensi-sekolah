import { FastifyReply, FastifyRequest } from "fastify";
import { desc, eq } from "drizzle-orm";
import {
  attendanceNotifications,
  attendances,
  AttendanceStatus,
  db,
  students,
} from "../db";
import { env } from "../config/env";

export interface ScanAttendanceBody {
  qrToken: string;
}

export interface ManualAttendanceBody {
  studentId: string;
  attendanceDate: string;
  status: AttendanceStatus;
}

export interface GetAttendanceQuery {
  date?: string;
}

const BATAS_JAM = 7;
const BATAS_MENIT = 15;

// Helper waktu WIB (Asia/Jakarta) yang aman dari perbedaan timezone server
function getWIBDateTime(now = new Date()) {
  const wibString = now.toLocaleString("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  // Format wibString: "2026-12-22, 07:10:05"
  const [datePart, timePart] = wibString.split(", ");
  const [hourStr, minuteStr] = timePart.split(":");

  const tanggalIndo = now.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const hour = Number(hourStr);
  const minute = Number(minuteStr);

  const isLate =
    hour > BATAS_JAM || (hour === BATAS_JAM && minute > BATAS_MENIT);

  return {
    attendanceDate: datePart,
    tanggalIndo, // "YYYY-MM-DD"
    timeWIB: `${hourStr}:${minuteStr}`, // "HH:mm"
    status: (isLate ? "terlambat" : "hadir") as AttendanceStatus,
  };
}

// Placeholder fungsi pengiriman WhatsApp (ganti isi dalamnya dengan API Fonnte/Wablas/Cloud API)
async function sendWhatsAppMessage(
  to: string,
  message: string,
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    // Ubah "+628123456789" menjadi "628123456789" sesuai standar Fonnte
    const targetNumber = to.replace(/^\+/, "");

    const response = await fetch("https://api.fonnte.com/send", {
      method: "POST",
      headers: {
        Authorization: env.FONNTE_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        target: targetNumber,
        message,
        countryCode: "62",
      }),
    });

    const data = await response.json();

    if (!data.status) {
      return {
        success: false,
        error: data.reason || "Gagal mengirim WA via Fonnte",
      };
    }

    return {
      success: true,
      messageId: Array.isArray(data.id) ? String(data.id[0]) : undefined,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unknown WA error",
    };
  }
}

export async function scanAttendance(
  req: FastifyRequest<{ Body: ScanAttendanceBody }>,
  res: FastifyReply,
) {
  try {
    const { qrToken } = req.body;

    // 1. Cari siswa berdasarkan qrToken beserta kelas dan walinya
    const student = await db.query.students.findFirst({
      where: eq(students.qrToken, qrToken),
      with: {
        class: true,
        guardians: {
          with: {
            guardian: true,
          },
        },
      },
    });

    if (!student) {
      return res
        .status(404)
        .send({ message: "QR Code tidak valid / siswa tidak ditemukan" });
    }

    if (student.status !== "aktif") {
      return res.status(400).send({
        message: `Siswa ${student.nama} berstatus nonaktif dan tidak dapat absen`,
      });
    }

    const now = new Date();
    const { attendanceDate, timeWIB, tanggalIndo, status } =
      getWIBDateTime(now);

    // 2. Simpan presensi & buat antrean notifikasi dalam satu transaksi
    const { newAttendance, createdNotifications } = await db.transaction(
      async (tx) => {
        const [insertedAttendance] = await tx
          .insert(attendances)
          .values({
            studentId: student.id,
            attendanceDate,
            scannedAt: now,
            status,
            scannedByProfileId: req.user?.id,
          })
          .returning();

        const notifRows = [];
        for (const sg of student.guardians) {
          const [notif] = await tx
            .insert(attendanceNotifications)
            .values({
              attendanceId: insertedAttendance.id,
              guardianId: sg.guardian.id,
              status: "menunggu",
            })
            .returning();

          notifRows.push({
            notifId: notif.id,
            guardian: sg.guardian,
            relationship: sg.relationship,
          });
        }

        return {
          newAttendance: insertedAttendance,
          createdNotifications: notifRows,
        };
      },
    );

    // 3. Kirim pesan WhatsApp ke setiap wali & update status di database
    for (const item of createdNotifications) {
      const pesan = [
        "*NOTIFIKASI PRESENSI SEKOLAH*",
        "",
        `Yth. Bapak/Ibu *${item.guardian.nama}* (${item.relationship}),`,
        "Ananda berikut telah tercatat melakukan presensi di sekolah:",
        "",
        `• *Nama*: ${student.nama}`,
        `• *NIS*: ${student.nis}`,
        `• *Kelas*: ${student.class.nama}`,
        `• *Tanggal*: ${tanggalIndo}`,
        `• *Waktu*: ${timeWIB} WIB`,
        `• *Status*: ${status.toUpperCase()}`,
        "",
        "Terima kasih.",
      ].join("\n");

      const waResult = await sendWhatsAppMessage(
        item.guardian.whatsappNumber,
        pesan,
      );

      if (waResult.success) {
        await db
          .update(attendanceNotifications)
          .set({
            status: "terkirim",
            providerMessageId: waResult.messageId ?? null,
            sentAt: new Date(),
          })
          .where(eq(attendanceNotifications.id, item.notifId));
      } else {
        await db
          .update(attendanceNotifications)
          .set({
            status: "gagal",
            errorMessage: waResult.error ?? "Gagal mengirim notifikasi",
          })
          .where(eq(attendanceNotifications.id, item.notifId));
      }
    }

    return res.status(201).send({
      message: `Presensi berhasil: ${student.nama} (${status.toUpperCase()})`,
      data: {
        attendance: newAttendance,
        student: {
          id: student.id,
          nis: student.nis,
          nama: student.nama,
          kelas: student.class.nama,
        },
        waktuWIB: timeWIB,
      },
    });
  } catch (error) {
    req.log.error(error);
    return res.status(500).send({ message: "Gagal memproses presensi QR" });
  }
}

export async function manualAttendance(
  req: FastifyRequest<{ Body: ManualAttendanceBody }>,
  res: FastifyReply,
) {
  try {
    const { studentId, attendanceDate, status } = req.body;

    const [created] = await db
      .insert(attendances)
      .values({
        studentId,
        attendanceDate,
        status,
        scannedByProfileId: req.user?.id ?? null,
      })
      .returning();

    return res.status(201).send({
      message: "Presensi manual berhasil dicatat",
      data: created,
    });
  } catch (error) {
    req.log.error(error);
    return res.status(500).send({ message: "Gagal mencatat presensi manual" });
  }
}

export async function getAttendances(
  req: FastifyRequest<{ Querystring: GetAttendanceQuery }>,
  res: FastifyReply,
) {
  try {
    const { date } = req.query;

    const data = await db.query.attendances.findMany({
      where: date ? eq(attendances.attendanceDate, date) : undefined,
      with: {
        student: {
          with: {
            class: true,
          },
        },
        scannedBy: true,
        notifications: {
          with: {
            guardian: true,
          },
        },
      },
      orderBy: [desc(attendances.scannedAt)],
    });

    return res.send({ data });
  } catch (error) {
    req.log.error(error);
    return res.status(500).send({ message: "Gagal mengambil data presensi" });
  }
}
