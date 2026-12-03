// Automatic checks run by GitHub Actions on every push and pull request.
// Run locally: npm run check
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const problems = [];
const ok = (msg) => console.log(`✓ ${msg}`);

// 1. Every JavaScript file parses (no typos that would break the site).
const files = execFileSync("git", ["ls-files", "*.js"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
for (const f of files) {
  try { execFileSync(process.execPath, ["--check", path.join(root, f)], { stdio: "pipe" }); }
  catch (err) { problems.push(`${f} 有语法错误：\n${err.stderr}`); }
}
ok(`检查了 ${files.length} 个 JS 文件的语法`);

// 2. The deck is complete and every card image exists.
for (const src of ["public/data/cards.json"]) {
  const cards = JSON.parse(readFileSync(path.join(root, src), "utf8"));
  if (cards.length !== 78) problems.push(`${src} 应该有 78 张牌，现在是 ${cards.length} 张`);
  for (const c of cards) {
    for (const img of [c.image, c.imageHd].filter(Boolean)) {
      if (!existsSync(path.join(root, "public", img))) problems.push(`${c.name} 的图片不存在：${img}`);
    }
  }
  ok(`${src}：${cards.length} 张牌，图片都在`);
}
const { default: libCards } = await import(path.join(root, "lib/cards.js"));
if (libCards.length !== 78) problems.push(`lib/cards.js 应该有 78 张牌，现在是 ${libCards.length} 张`);

// 3. No secrets were committed (API keys must live in Vercel's settings, never in code).
const SECRET = [
  [/sk-ant-[A-Za-z0-9_-]{20,}/, "Anthropic API 密钥"],
  [/AKIA[0-9A-Z]{16}/, "AWS 密钥"],
  [/gh[pousr]_[A-Za-z0-9]{30,}/, "GitHub 令牌"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "私钥"],
  [/(APP_PASSWORD|API_KEY|TOKEN)\s*[=:]\s*["'][^"'\s]{6,}["']/, "写死的密码或令牌"],
];
const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split("\n")
  .filter((f) => f && !/\.(webp|png|jpe?g|gif|ico)$/i.test(f) && f !== "package-lock.json");
for (const f of tracked) {
  if (/(^|\/)\.env(\.|$)/.test(f)) problems.push(`${f} 不应该提交到仓库（里面通常放密钥）`);
  const text = readFileSync(path.join(root, f), "utf8");
  for (const [re, what] of SECRET) if (re.test(text)) problems.push(`${f} 里疑似有${what}`);
}
ok(`扫描了 ${tracked.length} 个文件，没有发现密钥`);

// 4. On Vercel, the API refuses everyone when no password is configured.
process.env.VERCEL = "1";
delete process.env.APP_PASSWORD;
const { checkPassword } = await import(path.join(root, "lib/reading.js"));
if (checkPassword("anything")) problems.push("线上没设密码时，接口竟然放行了");
const testPassword = "test-pass"; // a throwaway value only for this check
process.env.APP_PASSWORD = testPassword;
if (checkPassword("wrong") || !checkPassword(testPassword)) problems.push("密码检查不正确");
ok("密码保护正常");

// 5. The site actually starts and serves the page.
const port = 3917;
const server = spawn(process.execPath, [path.join(root, "scripts/dev-server.js")], { env: { ...process.env, PORT: String(port), VERCEL: "" }, stdio: "pipe" });
try {
  let page = null;
  for (let i = 0; i < 50 && !page; i++) {
    await new Promise((r) => setTimeout(r, 100));
    try { const res = await fetch(`http://localhost:${port}/`); if (res.ok) page = await res.text(); } catch {}
  }
  if (!page) problems.push("本地服务器启动失败，打不开首页");
  else if (!page.includes("app.js")) problems.push("首页内容不完整（没有加载 app.js）");
  else ok("网站能正常启动，首页打得开");
} finally { server.kill(); }

if (problems.length) {
  console.error(`\n✗ 发现 ${problems.length} 个问题：\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("\n全部检查通过 ✨");
