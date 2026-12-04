"use client"

import { useEffect, useState } from "react"
import { motion, AnimatePresence, useReducedMotion } from "motion/react"
import { Topbar } from "@/components/layout/app-shell"
import { api, errorText } from "@/lib/api"

export type Wrapped = { start: string; end: string; ended: boolean; completed: number; topCourse: string | null; onTimeRate: number | null; averageLeadHours: number | null; productiveDay: string | null; files: number; focusMinutes: number; focusByCourse: {course:string; minutes:number}[]; persona:string }
const hours = (m: number) => `${(m/60).toLocaleString("id-ID", {maximumFractionDigits:1})} jam`
const rate = (n:number|null) => n === null ? "Belum ada data" : `${n}%`
const lead = (n:number|null) => n === null ? "Belum ada data" : n === 0 ? "Tepat saat deadline" : `${Math.abs(n)} jam ${n > 0 ? "lebih awal" : "terlambat"}`
function rows(w:Wrapped): [string,string][] {
  return [["Tugas selesai", String(w.completed)], ["Matkul dengan tugas terbanyak", w.topCourse ?? "Belum ada data"], ["Ketepatan waktu", rate(w.onTimeRate)], ["Rata-rata terhadap deadline", lead(w.averageLeadHours)], ["Hari paling produktif", w.productiveDay ?? "Belum ada data"], ["File tersimpan di My File", String(w.files)], ["Total fokus", hours(w.focusMinutes)]]
}
function download(w:Wrapped) {
  const canvas = document.createElement("canvas")
  canvas.width = 1080; canvas.height = 1350
  const c = canvas.getContext("2d"); if (!c) return
  const gradient = c.createLinearGradient(0,0,1080,1350); gradient.addColorStop(0,"#102760"); gradient.addColorStop(1,"#1d4ed8"); c.fillStyle=gradient; c.fillRect(0,0,1080,1350)
  c.fillStyle="#a5e5ff"; c.font="bold 28px sans-serif"; c.fillText("TRACKADEMIA  /  SEMESTER WRAPPED",70,85)
  c.fillStyle="white"; c.font="bold 58px sans-serif"; c.fillText(w.persona,70,180,940)
  c.font="26px sans-serif"; c.fillText(`${w.start} — ${w.end} (akhir eksklusif)`,70,235,940)
  rows(w).forEach(([label,value],i)=> {const y=315+i*130; c.fillStyle="#a5e5ff"; c.font="26px sans-serif"; c.fillText(label,70,y,940); c.fillStyle="white"; c.font="bold 48px sans-serif"; c.fillText(value,70,y+62,940)})
  c.font="26px sans-serif"; c.fillText(w.ended ? "Satu semester. Banyak pencapaian." : "Kilas balik sementara · semester berjalan",70,1300,940)
  canvas.toBlob(blob=> {if(!blob)return; const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download=`trackademia-wrapped-${w.start}.png`; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000)},"image/png")
}
export function WrappedPage() {
  const [w,setW]=useState<Wrapped|null>(null)
  const [error,setError]=useState("")
  const [i,setI]=useState(0)
  const reduced=useReducedMotion()
  useEffect(()=>{let active=true; api<Wrapped>("/api/wrapped").then(x=>{if(active)setW(x)}).catch(e=>{if(active)setError(errorText(e))});return()=>{active=false}},[])
  const slides=w ? rows(w) : []
  const last=slides.length
  const colors=["#172554","#164e63","#1e3a8a","#312e81","#134e4a","#1e40af","#0e7490","#1e3a8a"]
  return <><Topbar crumbs={["Academic Tracker","Semester Wrapped"]} search="Cari…"/><div className="mx-auto max-w-2xl">
    <h1 className="mb-2 text-3xl font-extrabold text-strong">Semester Wrapped</h1>
    {error && <p role="alert" className="surface rounded-xl p-5 text-body">{error} <button className="underline" onClick={()=>location.reload()}>Coba lagi</button></p>}
    {!w&&!error&&<p className="text-body">Memuat statistik semester…</p>}
    {w&&<><p className="mb-4 text-sm text-subtle">{w.start} – {w.end} (eksklusif) · {w.ended?"Laporan akhir":"Preview semester berjalan"}</p>
    <div className="overflow-hidden rounded-2xl p-6 text-white sm:p-9" style={{background:`linear-gradient(145deg,${colors[i]},#2563eb)`}} onKeyDown={e=>{if(e.key==="ArrowRight")setI(v=>Math.min(last,v+1)); if(e.key==="ArrowLeft")setI(v=>Math.max(0,v-1))}}>
      <div className="mb-8 flex gap-1" aria-label={`Slide ${i+1} dari ${last+1}`}>{Array.from({length:last+1},(_,j)=><button key={j} aria-label={`Slide ${j+1}`} onClick={()=>setI(j)} className={`h-2 flex-1 rounded-full ${j<=i?"bg-white":"bg-white/30"}`}/>)}</div>
      <AnimatePresence mode="wait"><motion.div key={i} initial={{opacity:0,y:reduced?0:18}} animate={{opacity:1,y:0}} exit={{opacity:0,y:reduced?0:-18}} className="flex min-h-[330px] flex-col justify-center gap-5 text-center">
        <p className="text-xs font-semibold tracking-widest text-sky-200">TRACKADEMIA · {i+1}/{last+1}</p>
        {i===last?<><p className="text-xl">Academic persona kamu</p><h2 className="text-4xl font-extrabold sm:text-5xl">{w.persona}</h2><p>{w.completed} tugas · {rate(w.onTimeRate)} tepat waktu · {hours(w.focusMinutes)}</p><button onClick={()=>download(w)} className="mx-auto rounded-full bg-white px-6 py-3 font-bold text-blue-800">Unduh gambar PNG</button></>:<><p className="text-xl">{slides[i][0]}</p><h2 className="text-4xl font-extrabold sm:text-5xl">{slides[i][1]}</h2>{i===6&&w.focusByCourse.map(x=><p className="text-sm" key={x.course}>{x.course} · {hours(x.minutes)}</p>)}</>}
      </motion.div></AnimatePresence>
      <div className="mt-6 flex justify-between"><button className="rounded-full border border-white/50 px-5 py-2 disabled:opacity-30" disabled={i===0} onClick={()=>setI(v=>v-1)}>Kembali</button><button className="rounded-full bg-white px-5 py-2 font-bold text-blue-800" onClick={()=>setI(v=>v===last?0:v+1)}>{i===last?"Ulangi":"Lanjut"}</button></div>
    </div></>}
  </div></>
}
