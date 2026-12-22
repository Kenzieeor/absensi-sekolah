import { relations } from "drizzle-orm";
import {
  date,
  index,
  pgSchema,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export type UserRole = "guru" | "wali_kelas" | "admin";

export type AttendanceStatus = "hadir" | "terlambat" | "sakit";

export type NotificationStatus = "menunggu" | "terkirim" | "gagal";

export type StudentStatus = "aktif" | "nonaktif";

const auth = pgSchema("auth");

export const authUsers = auth.table("users", {
  id: uuid("id").primaryKey(),
});

export const profiles = pgTable("profiles", {
  id: uuid("id")
    .primaryKey()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  nama: text("nama").notNull(),
  email: text("email").notNull().unique(),
  avatarUrl: text("avatar_url"),
  role: text("role").$type<UserRole>().notNull().default("guru"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const classes = pgTable(
  "classes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nama: text("nama").notNull(),
    waliKelasId: uuid("wali_kelas_id").references(() => profiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("classes_nama_unique").on(table.nama)],
);

export const students = pgTable(
  "students",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nis: text("nis").notNull().unique(),
    nama: text("nama").notNull(),
    alamat: text("alamat").notNull(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "restrict" }),
    qrToken: uuid("qr_token").notNull().defaultRandom().unique(),
    status: text("status").$type<StudentStatus>().notNull().default("aktif"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("students_class_id_index").on(table.classId)],
);

export const guardians = pgTable("guardians", {
  id: uuid("id").primaryKey().defaultRandom(),
  nama: text("nama").notNull(),
  whatsappNumber: text("whatsapp_number").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const studentGuardians = pgTable(
  "student_guardians",
  {
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    guardianId: uuid("guardian_id")
      .notNull()
      .references(() => guardians.id, { onDelete: "cascade" }),
    relationship: text("relationship").notNull(),
  },
  (table) => [
    uniqueIndex("student_guardians_student_guardian_unique").on(
      table.studentId,
      table.guardianId,
    ),
  ],
);

export const attendances = pgTable(
  "attendances",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "restrict" }),
    attendanceDate: date("attendance_date", { mode: "string" }).notNull(),
    scannedAt: timestamp("scanned_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    status: text("status").$type<AttendanceStatus>().notNull().default("hadir"),
    scannedByProfileId: uuid("scanned_by_profile_id").references(
      () => profiles.id,
      {
        onDelete: "set null",
      },
    ),
  },
  (table) => [
    uniqueIndex("attendances_student_date_unique").on(
      table.studentId,
      table.attendanceDate,
    ),
    index("attendances_date_index").on(table.attendanceDate),
  ],
);

export const attendanceNotifications = pgTable(
  "attendance_notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    attendanceId: uuid("attendance_id")
      .notNull()
      .references(() => attendances.id, { onDelete: "cascade" }),
    guardianId: uuid("guardian_id")
      .notNull()
      .references(() => guardians.id, { onDelete: "restrict" }),
    status: text("status")
      .$type<NotificationStatus>()
      .notNull()
      .default("menunggu"),
    providerMessageId: text("provider_message_id"),
    errorMessage: text("error_message"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("attendance_notifications_attendance_guardian_unique").on(
      table.attendanceId,
      table.guardianId,
    ),
  ],
);

export const profileRelations = relations(profiles, ({ many }) => ({
  managedClasses: many(classes),
  scannedAttendances: many(attendances),
}));

export const classRelations = relations(classes, ({ one, many }) => ({
  waliKelas: one(profiles, {
    fields: [classes.waliKelasId],
    references: [profiles.id],
  }),
  students: many(students),
}));

export const studentRelations = relations(students, ({ one, many }) => ({
  class: one(classes, {
    fields: [students.classId],
    references: [classes.id],
  }),
  guardians: many(studentGuardians),
  attendances: many(attendances),
}));

export const guardianRelations = relations(guardians, ({ many }) => ({
  students: many(studentGuardians),
  notifications: many(attendanceNotifications),
}));

export const studentGuardianRelations = relations(
  studentGuardians,
  ({ one }) => ({
    student: one(students, {
      fields: [studentGuardians.studentId],
      references: [students.id],
    }),
    guardian: one(guardians, {
      fields: [studentGuardians.guardianId],
      references: [guardians.id],
    }),
  }),
);

export const attendanceRelations = relations(attendances, ({ one, many }) => ({
  student: one(students, {
    fields: [attendances.studentId],
    references: [students.id],
  }),
  scannedBy: one(profiles, {
    fields: [attendances.scannedByProfileId],
    references: [profiles.id],
  }),
  notifications: many(attendanceNotifications),
}));

export const attendanceNotificationRelations = relations(
  attendanceNotifications,
  ({ one }) => ({
    attendance: one(attendances, {
      fields: [attendanceNotifications.attendanceId],
      references: [attendances.id],
    }),
    guardian: one(guardians, {
      fields: [attendanceNotifications.guardianId],
      references: [guardians.id],
    }),
  }),
);
