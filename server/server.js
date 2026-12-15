import "dotenv/config";
import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { connectDB } from "./config/db.js";
import { seed } from "./seed/seed.js";
import authRoutes from "./routes/auth.js";
import employeeRoutes from "./routes/employees.js";
import attendanceRoutes from "./routes/attendance.js";
import leaveRoutes from "./routes/leaves.js";
import expenseRoutes from "./routes/expenses.js";
import taskRoutes from "./routes/tasks.js";
import dashboardRoutes from "./routes/dashboard.js";
import reportRoutes from "./routes/reports.js";
import masterRoutes from "./routes/masters.js";
import advanceRoutes from "./routes/advances.js";
import payrollRoutes from "./routes/payroll.js";
import dailyWorkRoutes from "./routes/dailyWork.js";
import regularizationRoutes from "./routes/regularizations.js";
import chatRoutes from "./routes/chat.js";

process.env.JWT_SECRET ||= "kp-industries-dev-secret";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    name: "KP Industries EMS",
    company: "KP Technologies",
    db: app.locals.dbMode || "starting",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/leaves", leaveRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/masters", masterRoutes);
app.use("/api/advances", advanceRoutes);
app.use("/api/payroll", payrollRoutes);
app.use("/api/daily-work", dailyWorkRoutes);
app.use("/api/regularizations", regularizationRoutes);
app.use("/api/chat", chatRoutes);

const candidateDistPaths = [
  path.resolve(__dirname, "../client/dist"),
  path.resolve(__dirname, "client/dist"),
  path.resolve(process.cwd(), "client/dist"),
  path.resolve(process.cwd(), "../client/dist"),
];
const clientDistPath = candidateDistPaths.find((p) =>
  fs.existsSync(path.join(p, "index.html")),
);

if (clientDistPath) {
  app.use(express.static(clientDistPath));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api") || req.path.startsWith("/uploads")) {
      return next();
    }
    res.sendFile(path.join(clientDistPath, "index.html"));
  });
} else {
  console.warn(
    "Frontend build (index.html) not found. Checked:",
    candidateDistPaths,
  );
}

app.use((error, _req, res, _next) => {
  if (error?.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({
      message:
        error.field === "file"
          ? "Chat attachment exceeds the 25MB limit"
          : "File exceeds the 5MB limit",
    });
  }
  if (error?.message === "CHAT_INVALID_FILE_TYPE") {
    return res.status(400).json({
      message:
        "Unsupported chat attachment. Share images, videos, audio or documents (PDF, DOC, DOCX, XLS, XLSX, TXT, CSV).",
    });
  }
  if (error?.message === "INVALID_FILE_TYPE") {
    return res
      .status(400)
      .json({ message: "Only images and PDF files are allowed" });
  }
  console.error(error);
  res
    .status(error.status || 500)
    .json({ message: error.message || "Server error" });
});

const db = await connectDB();
app.locals.dbMode = db.mode;
await seed();

app.listen(PORT, () => {
  console.log(`KP Industries API listening on http://localhost:${PORT}`);
});
