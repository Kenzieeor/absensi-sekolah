import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import path from "path";
import { env } from "./config/env";
import { classRoutes } from "./routes/class.routes";
import { studentRoutes } from "./routes/student.routes";
import { attendanceRoutes } from "./routes/attendance.routes";

const app = Fastify({ logger: true });

// 1. Daftarkan seluruh route API
app.register(
  async (api) => {
    api.register(classRoutes, { prefix: "/classes" });
    api.register(studentRoutes, { prefix: "/students" });
    api.register(attendanceRoutes, { prefix: "/attendances" });
  },
  { prefix: "/api" },
);

const frontendPath = path.join(__dirname, "../../frontend/dist");
app.register(fastifyStatic, {
  root: frontendPath,
  prefix: "/",
});

// 3. Fallback SPA untuk React Router (jika halaman di-refresh)
app.setNotFoundHandler((req, res) => {
  if (req.url.startsWith("/api")) {
    return res.code(404).send({ message: "Endpoint API tidak ditemukan" });
  }
  return res.sendFile("index.html");
});

const start = async () => {
  try {
    await app.listen({ port: env.PORT, host: "0.0.0.0" });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
