// Renders the card backs in designs.cjs to public/backs/<key>.webp at 2x (600x1054).
// Needs Playwright (Chromium) and Python with Pillow:  node scripts/card-backs/render.cjs
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const fs = require("fs"), path = require("path"), os = require("os");
const designs = require("./designs.cjs");
const out = path.join(__dirname, "../../public/backs");
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "backs-"));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 300, height: 527 }, deviceScaleFactor: 2 });
  for (const [key, svg] of Object.entries(designs)) {
    const sized = svg.replace("<svg ", '<svg width="300" height="527" ');
    await page.setContent(`<html><body style="margin:0;background:#0b0918">${sized}</body></html>`);
    const png = path.join(tmp, key + ".png");
    await page.screenshot({ path: png, clip: { x: 0, y: 0, width: 300, height: 527 } });
    execFileSync("python3", ["-c",
      "import sys;from PIL import Image;Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2],'WEBP',quality=88,method=6)",
      png, path.join(out, key + ".webp")]);
    console.log("wrote", key);
  }
  await browser.close();
})();
