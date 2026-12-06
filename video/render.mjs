// Render video Trackademia.
//   node render.mjs stills <out.png> t1 t2 ...   → contact sheet frame tertentu (cek cepat)
//   node render.mjs full                         → frames/ + sfx.wav + trackademia-launch.mp4
import { chromium } from "playwright-core";
import { readFileSync, mkdirSync, writeFileSync, openSync, writeSync, closeSync, existsSync, readdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const FPS = 30;
// durasi dibaca dari video.html (const ... DUR = xx)
const DUR = parseFloat(/DUR = ([\d.]+)/.exec(readFileSync(path.join(ROOT, "video.html"), "utf8"))[1]);
const N = Math.round(FPS * DUR);
const VO_DIR = path.join(ROOT, process.env.VO_DIR || "vo-el");
const mode = process.argv[2];
const browser = await chromium.launch({ channel: "msedge", args: ["--autoplay-policy=no-user-gesture-required"] });

async function openVideo() {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await page.goto(pathToFileURL(path.join(ROOT, "video.html")).href);
  await page.evaluate(() => window.__ready);
  return page;
}

if (mode === "stills") {
  const out = process.argv[3];
  const times = process.argv.slice(4).map(Number);
  const page = await openVideo();
  const tmp = path.join(path.dirname(out), "_stills");
  mkdirSync(tmp, { recursive: true });
  const files = [];
  for (const t of times) {
    await page.evaluate((t) => window.seek(t), t);
    const f = path.join(tmp, `s_${String(t).replace(".", "_")}.jpg`);
    await page.screenshot({ path: f, type: "jpeg", quality: 80 });
    files.push([t, f]);
  }
  const sheet = await browser.newPage({ viewport: { width: 1920, height: 400 } });
  const html = path.join(tmp, "sheet.html");
  const cols = times.length > 4 ? 3 : 2;
  writeFileSync(html, `<body style="margin:0;background:#333;display:grid;grid-template-columns:repeat(${cols},1fr);gap:6px;font:22px monospace;color:#ff0">${files.map(([t, f]) => `<div style="position:relative"><img src="${pathToFileURL(f).href}" style="width:100%;display:block"><b style="position:absolute;left:8px;top:6px;background:#000">${t}s</b></div>`).join("")}</body>`);
  await sheet.goto(pathToFileURL(html).href);
  await sheet.waitForTimeout(500);
  await sheet.screenshot({ path: out, fullPage: true });
  console.log("sheet", out);
}

if (mode === "full") {
  const FR = path.join(ROOT, "frames");
  mkdirSync(FR, { recursive: true });
  const have = new Set(readdirSync(FR));
  const WORKERS = 4;
  const t0 = Date.now();
  await Promise.all(Array.from({ length: WORKERS }, async (_, w) => {
    const page = await openVideo();
    for (let i = w; i < N; i += WORKERS) {
      const name = `f${String(i).padStart(5, "0")}.jpg`;
      if (have.has(name)) continue;
      await page.evaluate((t) => window.seek(t), i / FPS);
      await page.screenshot({ path: path.join(FR, name), type: "jpeg", quality: 93 });
      if (i % 300 === 0) console.log(`frame ${i}/${N}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    await page.close();
  }));
  console.log("frames done");

  const vp = await openVideo();
  const vo = {};
  for (const f of readdirSync(VO_DIR).filter((f) => /\.(wav|mp3)$/.test(f))) vo[f.replace(/\.(wav|mp3)$/, "")] = readFileSync(path.join(VO_DIR, f)).toString("base64");
  const wav = await vp.evaluate((vo) => window.renderAudioWav(vo), vo);
  writeFileSync(path.join(ROOT, "trackademia-sfx.wav"), Buffer.from(wav, "base64"));
  console.log("audio done");
  await vp.close();

  const enc = await browser.newPage();
  enc.on("console", (m) => console.log("enc:", m.text()));
  enc.on("pageerror", (e) => console.log("ENC ERROR", e.message));
  const outFile = path.join(ROOT, "trackademia-launch.mp4");
  const fd = openSync(outFile, "w");
  await enc.exposeFunction("writeChunk", (b64, pos) => { const b = Buffer.from(b64, "base64"); writeSync(fd, b, 0, b.length, pos); });
  // origin localhost virtual (secure context, gambar tidak "tainted")
  await enc.route("http://localhost:7999/**", (route) => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname).slice(1);
    route.fulfill({ path: path.join(ROOT, rel) });
  });
  await enc.goto("http://localhost:7999/encode.html");
  await enc.evaluate(async ({ N, FPS, wav, frameBase }) => window.encodeAll(N, FPS, wav, frameBase), { N, FPS, wav, frameBase: "http://localhost:7999/frames/" });
  closeSync(fd);
  console.log("mp4 done", outFile, `${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
await browser.close();
