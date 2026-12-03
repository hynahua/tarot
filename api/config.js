// Vercel serverless function: GET /api/config → how the browser should sign in.
// Only public values: the Clerk publishable key is meant to be shown to browsers.
import { publicConfig } from "../lib/auth.js";

export default function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json(publicConfig());
}
