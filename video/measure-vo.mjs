import { chromium } from "playwright-core";
import fs from "node:fs";
const dir = process.argv[2];
const b = await chromium.launch({ channel: "msedge" });
const p = await b.newPage();

const files = fs.readdirSync(dir).filter(f=>f.endsWith(".mp3")).sort();
const out = {};
for (const f of files) {
  const b64 = fs.readFileSync(dir + "/" + f).toString("base64");
  out[f] = await p.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const ac = new OfflineAudioContext(1, 44100, 44100);
    const buf = await ac.decodeAudioData(bin.buffer);
    const d = buf.getChannelData(0), sr = buf.sampleRate, win = Math.round(sr * 0.02);
    const env = [];
    for (let i = 0; i < d.length; i += win) { let s = 0; for (let j = i; j < Math.min(i + win, d.length); j++) s += d[j] * d[j]; env.push(Math.sqrt(s / win)); }
    const peak = Math.max(...env), th = peak * 0.06;
    // segments of speech, merge gaps < 0.25s
    const seg = []; let on = -1;
    env.forEach((e, i) => { if (e > th && on < 0) on = i; if (e <= th && on >= 0) { seg.push([on, i]); on = -1; } });
    if (on >= 0) seg.push([on, env.length]);
    const m = [];
    for (const s of seg) { if (m.length && s[0] - m[m.length - 1][1] < 12) m[m.length - 1][1] = s[1]; else m.push([...s]); }
    return { dur: +buf.duration.toFixed(2), sr, speech: m.map(([a, z]) => [+(a * 0.02).toFixed(2), +(z * 0.02).toFixed(2)]) };
  }, b64);
}
console.log(JSON.stringify(out, null, 0).replace(/},/g, "},\n"));
await b.close();
