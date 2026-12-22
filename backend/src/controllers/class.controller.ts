import { FastifyRequest, FastifyReply } from "fastify";
import { classes, db } from "../db";
import { eq } from "drizzle-orm";

export interface ClassBody {
  nama: string;
  waliKelasId?: string | null;
}

interface UpdateClassBody {
  nama?: string;
  waliKelasId?: string | null;
}

export interface ClassParams {
  id: string;
}

export async function getAllClasses(req: FastifyRequest, res: FastifyReply) {
  try {
    const data = await db.query.classes.findMany({
      with: {
        waliKelas: true,
      },
    });

    return res.send({ data });
  } catch (error) {
    req.log.error(error);
    return res.status(500).send("Gagal mengambil data kelas");
  }
}

export async function createClass(
  req: FastifyRequest<{ Body: ClassBody }>,
  res: FastifyReply,
) {
  try {
    const nama = req.body.nama.trim().toUpperCase();
    if (!nama) {
      return res.status(400).send({ message: "Nama kelas tidak boleh kosong" });
    }

    const [newClass] = await db
      .insert(classes)
      .values({ nama, waliKelasId: req.body.waliKelasId })
      .returning();

    return res.status(201).send({ data: newClass });
  } catch (error) {
    req.log.error(error);
    return res.status(500).send({ message: "Gagal membuat kelas" });
  }
}

export async function updateClass(
  req: FastifyRequest<{ Params: ClassParams; Body: UpdateClassBody }>,
  res: FastifyReply,
) {
  try {
    const { nama, waliKelasId } = req.body;

    if (nama === undefined && waliKelasId === undefined) {
      return res.status(400).send({
        message: "Minimal satu field (nama atau waliKelasId) harus diisi",
      });
    }

    const updateData: UpdateClassBody & { updatedAt: Date } = {
      updatedAt: new Date(),
    };

    if (nama !== undefined) {
      const namaBersih = nama.trim().toUpperCase();
      if (!namaBersih) {
        return res
          .status(400)
          .send({ message: "Nama kelas tidak boleh kosong" });
      }
      updateData.nama = namaBersih;
    }

    if (waliKelasId !== undefined) {
      updateData.waliKelasId = waliKelasId;
    }

    const [updatedClass] = await db
      .update(classes)
      .set(updateData)
      .where(eq(classes.id, req.params.id))
      .returning();

    if (!updatedClass) {
      return res.status(404).send({ message: "Kelas tidak ditemukan" });
    }

    return res.send({
      message: "Kelas berhasil diperbarui",
      data: updatedClass,
    });
  } catch (error) {
    req.log.error(error);
    return res.status(500).send({ message: "Gagal memperbarui kelas" });
  }
}

export async function deleteClass(
  req: FastifyRequest<{ Params: ClassParams }>,
  res: FastifyReply,
) {
  try {
    const [deletedClass] = await db
      .delete(classes)
      .where(eq(classes.id, req.params.id))
      .returning();

    if (!deletedClass) {
      return res.status(404).send({ message: "Kelas tidak ditemukan" });
    }

    return res.send({
      message: "Kelas berhasil dihapus",
      data: deletedClass,
    });
  } catch (error) {
    req.log.error(error);
    return res.status(500).send({ message: "Gagal menghapus kelas" });
  }
}
