require("dns").setDefaultResultOrder("ipv4first");
require("dotenv").config();
const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const guidanceRoute = require("./routes/guidance");

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api", guidanceRoute);

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// Serve the built frontend if it exists (production: one deployed service
// serves both the API and the React app, same origin, no CORS headaches).
// In local dev this folder won't exist yet - frontend runs separately via
// `npm run dev` in /frontend, so this block is simply skipped.
const frontendDist = path.join(__dirname, "../frontend/dist");
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));

  // Anything that isn't /api/* falls through to index.html so React Router
  // can handle client-side routes like /home, /result, etc.
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    res.sendFile(path.join(frontendDist, "index.html"));
  });
}

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Scripture Guide backend running on port ${PORT}`);
  console.log(fs.existsSync(frontendDist) ? "Serving built frontend from /frontend/dist" : "Frontend not built yet - run `npm run build` in /frontend");
});
