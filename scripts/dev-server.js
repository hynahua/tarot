// Local preview without Vercel: serves public/ and the /api/* functions.
// Run: ANTHROPIC_API_KEY=... npm run dev   then open http://localhost:3000
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import handler from "../api/reading.js";
import tidyHandler from "../api/tidy.js";
import followupHandler from "../api/followup.js";
import journalHandler from "../api/journal.js";
import configHandler from "../api/config.js";
import translateHandler from "../api/translate.js";
import screenHandler from "../api/screen.js";

const ROUTES = { "/api/reading": handler, "/api/tidy": tidyHandler, "/api/followup": followupHandler, "/api/journal": journalHandler, "/api/config": configHandler, "/api/screen": screenHandler, "/api/translate": translateHandler };

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (ROUTES[url.pathname]) {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    try { req.body = JSON.parse(raw || "{}"); } catch { req.body = {}; }
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (obj) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(obj)); };
    return ROUTES[url.pathname](req, res);
  }
  const file = path.join(root, path.normalize(url.pathname === "/" ? "/index.html" : url.pathname));
  if (!file.startsWith(root)) { res.statusCode = 403; return res.end(); }
  try {
    const data = await readFile(file);
    res.setHeader("Content-Type", TYPES[path.extname(file)] ?? "application/octet-stream");
    res.end(data);
  } catch {
    res.statusCode = 404;
    res.end("Not found");
  }
}).listen(process.env.PORT ?? 3000, () => console.log(`http://localhost:${process.env.PORT ?? 3000}`));
