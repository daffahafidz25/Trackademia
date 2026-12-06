// Ambil screenshot tampilan ASLI Trackademia (akun demo) untuk bagian demo video.
// Pakai: node capture.mjs [light|dark] [nama-shot ...]
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const theme = process.argv[2] || "dark";
const only = process.argv.slice(3);
const BASE = "http://localhost:3000";
const OUT = new URL(`./assets/app-${theme}/`, import.meta.url);
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "msedge" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 });
await ctx.addInitScript((t) => {
  localStorage.setItem("trackademia-theme", t);
  localStorage.setItem("trackademia-skip-delete-confirm", "1");
}, theme);
const page = await ctx.newPage();

async function go(path, wait = 4500) {
  await page.goto(BASE + path, { waitUntil: "networkidle" });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.waitForTimeout(wait);
  await page.mouse.move(1430, 800);
}
async function shot(name) {
  await page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, OUT)) });
  console.log("ok", name);
}

const shots = {
  async landing() { await go("/", 9000); await shot("landing"); },
  async dashboard() { await go("/dashboard"); await shot("dashboard"); },
  async notif() {
    await go("/dashboard");
    await page.getByRole("button", { name: /notifikasi/i }).first().click();
    await page.waitForTimeout(1200); await shot("notif");
  },
  async tugas() { await go("/tugas"); await shot("tugas"); },
  async tugasDetail() {
    await go("/tugas");
    await page.getByText("ERD Sistem Perpustakaan").first().click();
    await page.waitForTimeout(1500); await shot("tugas-detail");
  },
  async tugasBaru() {
    await go("/tugas");
    await page.getByRole("button", { name: /tambah/i }).first().click();
    await page.waitForTimeout(1500); await shot("tugas-baru");
  },
  async jadwal() { await go("/jadwal"); await shot("jadwal"); },
  async jadwalDetail() {
    await go("/jadwal");
    await page.locator("[aria-label^='Basis Data, ']").first().click();
    await page.waitForTimeout(1500); await shot("jadwal-detail");
  },
  async jadwalGrid() {
    await go("/jadwal");
    await page.locator("[aria-label^='Basis Data, ']").first().scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 250); await page.waitForTimeout(1200); await shot("jadwal-grid");
  },
  async myfile() { await go("/my-file", 6000); await shot("myfile"); },
  async upload() {
    await go("/my-file", 6000);
    await page.getByRole("button", { name: /unggah|upload/i }).first().click();
    await page.waitForTimeout(1500); await shot("upload");
  },
  async focus() { await go("/focus"); await shot("focus"); },
  async wrapped() { await go("/wrapped", 6000); await shot("wrapped"); },
};

for (const [name, fn] of Object.entries(shots)) {
  if (only.length && !only.includes(name)) continue;
  try { await fn(); } catch (e) { console.log("FAIL", name, e.message.split("\n")[0]); }
}
await browser.close();
