const { app, BrowserWindow, dialog } = require("electron");
const { autoUpdater } = require("electron-updater");
const path = require("path");

// 1. Muat file .env dari folder resources (.exe) atau dari folder backend (mode dev)
const envPath = app.isPackaged
  ? path.join(process.resourcesPath, ".env")
  : path.join(__dirname, "../backend/.env");

require("dotenv").config({ path: envPath });

// 2. Jalankan server Fastify setelah process.env terisi
require("../backend/dist/index.js");

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    title: "Aplikasi Presensi Sekolah",
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  setTimeout(() => {
    win.loadURL("http://127.0.0.1:3000");
  }, 1500);
}

// 3. Notifikasi otomatis saat update dari GitHub selesai diunduh
autoUpdater.on("update-downloaded", (info) => {
  dialog
    .showMessageBox({
      type: "info",
      title: "Pembaruan Aplikasi Tersedia",
      message: `Versi baru (${info.version}) sudah siap dipasang.`,
      detail: "Aplikasi akan dimulai ulang untuk menerapkan pembaruan.",
      buttons: ["Restart Sekarang", "Nanti"],
    })
    .then((result) => {
      if (result.response === 0) {
        autoUpdater.quitAndInstall();
      }
    });
});

app.whenReady().then(() => {
  createWindow();

  // Cek pembaruan otomatis saat dijalankan sebagai .exe
  if (app.isPackaged) {
    autoUpdater.checkForUpdates();
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
    process.exit(0);
  }
});
