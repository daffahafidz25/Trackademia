// Cek hasil MP4: durasi, resolusi, audio terdecode, dan beberapa frame.
//   node verify.mjs <prefix-output-jpg>
import { chromium } from "playwright-core";
import path from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";
import fs from "node:fs";

const MP4 = path.join(path.dirname(fileURLToPath(import.meta.url)), "trackademia-launch.mp4");
const srv = http.createServer((req, res) => {
  if (req.url !== "/v.mp4") {
    res.writeHead(200, { "content-type": "text/html" });
    return res.end(`<body style="margin:0;background:#000"><video id="v" src="/v.mp4" style="width:1920px;height:1080px" muted></video></body>`);
  }
  const size = fs.statSync(MP4).size;
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || "");
  if (m) {
    const s = +m[1], e = m[2] ? +m[2] : size - 1;
    res.writeHead(206, { "content-type": "video/mp4", "accept-ranges": "bytes", "content-range": `bytes ${s}-${e}/${size}`, "content-length": e - s + 1 });
    fs.createReadStream(MP4, { start: s, end: e }).pipe(res);
  } else {
    res.writeHead(200, { "content-type": "video/mp4", "accept-ranges": "bytes", "content-length": size });
    fs.createReadStream(MP4).pipe(res);
  }
}).listen(7998);

const b = await chromium.launch({ channel: "msedge", args: ["--autoplay-policy=no-user-gesture-required"] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto("http://localhost:7998/");
console.log(await p.evaluate(async () => {
  const v = document.getElementById("v");
  if (v.readyState < 1) await new Promise((r) => (v.onloadedmetadata = r));
  return { dur: v.duration, w: v.videoWidth, h: v.videoHeight };
}));
const out = process.argv[2];
for (const t of [5, 32.5, 50, 70, 92]) {
  await p.evaluate((t) => new Promise((r) => { const v = document.getElementById("v"); v.onseeked = r; v.currentTime = t; }), t);
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}_${t}.jpg`, type: "jpeg", quality: 60 });
}
await p.evaluate(() => { const v = document.getElementById("v"); v.currentTime = 49; return v.play(); });
await p.waitForTimeout(2500);
console.log("audioBytesDecoded", await p.evaluate(() => document.getElementById("v").webkitAudioDecodedByteCount));
await b.close();
srv.close();
