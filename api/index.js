import app from "../server/app.js";
import { connectDB } from "../server/config/db.js";
import { seed } from "../server/seed/seed.js";

// Connect + seed once per serverless instance (warm reuse via globalThis).
const globalForDb = globalThis;
globalForDb.__kpEmsReady ||= (async () => {
  const db = await connectDB();
  app.locals.dbMode = db.mode;
  await seed();
  return db.mode;
})();

export default async function handler(req, res) {
  try {
    await globalForDb.__kpEmsReady;
  } catch (error) {
    console.error("Database initialization failed", error);
    return res.status(503).json({ message: "Database unavailable" });
  }

  // Vercel rewrites /api/:path* here; depending on runtime the URL may arrive
  // as "/api/auth/login" or stripped to "/auth/login". Normalize to the
  // Express app's /api mount either way.
  const url = req.url || "/";
  if (!url.startsWith("/api") && !url.startsWith("/uploads")) {
    req.url = url === "/" ? "/api/health" : `/api${url}`;
  }

  return app(req, res);
}
