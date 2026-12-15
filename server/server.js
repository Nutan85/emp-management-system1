import "dotenv/config";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { seed } from "./seed/seed.js";

const db = await connectDB();
app.locals.dbMode = db.mode;
await seed();

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`KP Industries API listening on http://localhost:${PORT}`);
});
