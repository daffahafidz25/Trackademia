import Image from "next/image"
import { ArrowDownToLine, ArrowRight, Check, Disc3, FileStack, Play } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import { useEffect, useState, type CSSProperties, type ReactNode } from "react"
import { chapters, downloadCard, duration, num, period, two, type Wrapped } from "./report"

const weekdays = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]
const fullDays = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]

function Cover({ report }: { report: Wrapped }) {
  const year = report.start.slice(0, 4)
  const term = report.term
  return (
    <div className="sw-album" aria-label={`Sampul semester ${term} ${year}`}>
      <div className="sw-vinyl" aria-hidden="true" />
      <div className="sw-sleeve">
        <div className="sw-sleeve-top"><span>Semester {term}</span><Disc3 size={19} /></div>
        <Image className="sw-loop" src="/wrapped/semester-loop.webp" alt="" width={960} height={960} loading="eager" />
        <div className="sw-sleeve-bottom"><b>{year}</b><span className="sw-wave" aria-hidden="true" /></div>
      </div>
    </div>
  )
}

function Scene({ index, title, children, art }: { index: number; title: ReactNode; children: ReactNode; art: ReactNode }) {
  const reduced = useReducedMotion()
  const [elapsed, setElapsed] = useState(false)
  const showDetails = reduced || elapsed
  useEffect(() => {
    if (reduced) return
    const timer = setTimeout(() => setElapsed(true), 1500)
    return () => clearTimeout(timer)
  }, [reduced])
  const Heading = index === 0 ? "h1" : "h2"
  return (
    <section className={`sw-scene ${index === 0 ? "sw-cover" : "sw-scene-" + index}`} data-phase={showDetails ? "details" : "intro"} aria-label={chapters[index]}>
      <div className="sw-copy">
        <motion.div className="sw-headline" layout={reduced ? false : "position"} transition={{ duration: .48, ease: [.22, 1, .36, 1] }}>
          <p className="sw-kicker"><i aria-hidden="true" />{index === 0 ? "Kilas balik akademik" : chapters[index]}</p>
          <Heading className="sw-heading">{title}</Heading>
        </motion.div>
        {showDetails && <div className="sw-details">{children}</div>}
      </div>
      {showDetails && <div className="sw-visual">{art}</div>}
    </section>
  )
}

function ListPanel({ title, unit, children }: { title: string; unit: string; children: ReactNode }) {
  return <div className="sw-panel"><div className="sw-panel-head"><b>{title}</b><span>{unit}</span></div>{children}</div>
}

function MetricList({ rows }: { rows: { key: string; label: string; value: number; formatted: string }[] }) {
  const max = rows[0]?.value || 1
  const ranks = new Map<number, number>()
  for (const [i, row] of rows.entries()) {
    if (!ranks.has(row.value)) ranks.set(row.value, i + 1)
  }
  return (
    <ol className="sw-ranklist" aria-label="Urutan dari yang terbanyak" tabIndex={0}>
      {rows.map(row => {
        return <li key={row.key}>
          <span className="sw-order">{two(ranks.get(row.value)!)}</span>
          <div><div className="sw-rank-label"><b>{row.label}</b><span>{row.formatted}</span></div>
            <div className="sw-track" aria-hidden="true"><i style={{ width: `${row.value / max * 100}%` }} /></div>
          </div>
        </li>
      })}
    </ol>
  )
}

function Finale({ w, replay }: { w: Wrapped; replay: () => void }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  async function save() {
    setSaving(true)
    setError("")
    try { await downloadCard(w) } catch { setError("Kartu belum berhasil diunduh. Coba sekali lagi.") } finally { setSaving(false) }
  }
  const card = <div className="sw-recap">
    <div className="sw-recap-head"><Disc3 size={27} /><span>Semester Wrapped</span></div>
    <p>{period(w)}</p><strong>{w.persona}</strong>
    <dl>{[["Tugas selesai", num(w.completed)], ["Tepat waktu", w.onTimeRate === null ? "—" : num(w.onTimeRate) + "%"], ["Waktu fokus", duration(w.focusMinutes)], ["File diarsipkan", num(w.files)]].map(([k,v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
  </div>
  return <Scene index={7} title={<>Semester ini,<br/><em>versi kamu.</em></>} art={card}>
    <p className="sw-desc">Simpan kartu yang merangkum tugas, ritme, dan waktu fokusmu semester ini.</p>
    <div className="sw-actions"><button className="sw-primary" disabled={saving} onClick={save}><ArrowDownToLine size={18} />{saving ? "Menyiapkan PNG…" : "Unduh kartu PNG"}</button>
      <button className="sw-text-btn" onClick={replay}>Putar ulang <ArrowRight size={15} /></button></div>
    {error && <p role="alert">{error}</p>}
  </Scene>
}

export function StoryScene({ w, index, start, replay }: { w: Wrapped; index: number; start: () => void; replay: () => void }) {
  switch (index) {
    case 0:
      return <Scene index={0} title={<>Semester<br/><em>Wrapped.</em></>} art={<Cover report={w}/>}>
        <p className="sw-desc">Dari tugas yang kamu tuntaskan sampai jam paling produktifmu. Ini cerita satu semestermu.</p>
        <div className="sw-actions"><button className="sw-primary" onClick={start}><Play size={17} fill="currentColor" />Putar cerita</button><span className="sw-meta">{chapters.length} bagian</span></div>
      </Scene>
    case 1:
      return <Scene index={1} title={<><em>{num(w.completed)}</em> tugas<br/>kamu tuntaskan.</>} art={
        <div className="sw-ticket"><span className="sw-ticket-head">Rekap tugas <Check size={28}/></span><strong>{num(w.completed)}</strong><p>Tugas selesai</p><footer><span>{period(w)}</span><span className="sw-barcode" aria-hidden="true"/></footer></div>
      }>
        <p className="sw-desc">{w.completed ? "Setiap centang di daftar tugasmu ikut terhitung di sini." : "Tandai tugas sebagai selesai dan pencapaian pertamamu akan muncul di sini."}</p>
      </Scene>
    case 2: {
      const top = w.courseRanking[0]
      const tied = w.courseRanking.filter(row => row.tasks === top?.tasks).length
      return <Scene index={2} title={<>Matkul paling<br/><em>sibuk.</em></>} art={
        <ListPanel title="Peringkat mata kuliah" unit="Tugas">
          {top ? <MetricList rows={w.courseRanking.map(row => ({ key: row.key, label: row.course, value: row.tasks, formatted: num(row.tasks) }))}/> : <p className="sw-empty">Belum ada tugas bermata kuliah yang jatuh tempo pada periode ini.</p>}
        </ListPanel>
      }>
        <p className="sw-desc">{top ? <><strong>{top.course}</strong> {tied > 1 ? `berbagi posisi pertama dengan ${tied - 1} matkul lain, masing-masing ${num(top.tasks)} tugas.` : `menempati posisi pertama dengan ${num(top.tasks)} tugas.`}</> : "Peringkat akan muncul setelah ada tugas dengan mata kuliah dan deadline semester ini."}</p>
        <p className="sw-note">Dihitung dari deadline semester ini, termasuk tugas yang masih terbuka.</p>
      </Scene>
    }
    case 3:
      return <Scene index={3} title={<><em>{w.onTimeRate === null ? "—" : num(w.onTimeRate) + "%"}</em><br/>tepat waktu.</>} art={
        <div className="sw-clock"><div className="sw-clock-dial" style={{ "--rate": `${w.onTimeRate ?? 0}%` } as CSSProperties}><div><span>Rata-rata selesai</span><b>{w.averageLeadMinutes === null ? "—" : duration(w.averageLeadMinutes)}</b><small>{w.averageLeadMinutes === null ? "Belum ada data" : w.averageLeadMinutes > 0 ? "sebelum deadline" : w.averageLeadMinutes < 0 ? "setelah deadline" : "tepat saat deadline"}</small></div></div></div>
      }>
        <p className="sw-desc">{w.completed ? <><strong>{num(w.onTimeCount)} dari {num(w.completed)} tugas</strong> kamu tandai selesai sebelum atau tepat saat deadline.</> : "Persentase dan rata-rata selisih waktu akan muncul setelah ada tugas selesai."}</p>
        <p className="sw-note">Selisih rata-rata memperhitungkan tugas yang selesai lebih awal maupun terlambat.</p>
      </Scene>
    case 4: {
      const peak = Math.max(...w.weekdayCounts)
      const best = fullDays.filter((_, i) => peak > 0 && w.weekdayCounts[i] === peak)
      return <Scene index={4} title={<>Ritme <em>tugasmu.</em></>} art={
        <ListPanel title="Tugas selesai per hari" unit="WIB">
          <div className="sw-week" role="list">{w.weekdayCounts.map((count, i) =>
            <div role="listitem" key={i} aria-label={`${fullDays[i]}: ${count} tugas`}><div className="sw-week-slot"><span className={count && count === peak ? "sw-peak" : ""} style={{ height: `${count / (peak || 1) * 78}%` }}><b>{count}</b></span></div><small>{weekdays[i]}</small></div>
          )}</div>
        </ListPanel>
      }>
        <p className="sw-desc">{best.length ? <><strong>{best.join(", ")}</strong> {best.length === 1 ? "jadi hari paling produktifmu" : "sama-sama paling produktif"}, dengan {num(peak)} tugas selesai{best.length > 1 ? " per hari" : ""} sepanjang semester.</> : "Hari dan jam teraktifmu akan terlihat setelah ada tugas yang kamu selesaikan."}</p>
        {w.peakHour !== null && <div className="sw-detail"><span>Jam tersibuk untuk menuntaskan tugas</span><strong>{two(w.peakHour)}.00–{two(w.peakHour)}.59 WIB</strong><small>{num(w.peakHourCount)} tugas selesai pada jam ini</small></div>}
      </Scene>
    }
    case 5:
      return <Scene index={5} title={<>Waktunya<br/><em>fokus.</em></>} art={
        <ListPanel title="Durasi fokus" unit="Per matkul">
          {w.focusByCourse.length ? <MetricList rows={w.focusByCourse.map(row => ({key: row.course, label: row.course, value: row.minutes, formatted: duration(row.minutes)}))}/> : <p className="sw-empty">Selesaikan sesi Focus Timer untuk melihat durasinya di sini.</p>}
        </ListPanel>
      }>
        <p className="sw-desc"><strong>{duration(w.focusMinutes)}</strong> terkumpul dari <strong>{num(w.focusSessions)} sesi fokus</strong> yang selesai semester ini.</p>
        <p className="sw-note">Sesi tanpa mata kuliah masuk ke Fokus bebas.</p>
      </Scene>
    case 6:
      return <Scene index={6} title={<><em>{num(w.files)}</em> file<br/>diarsipkan.</>} art={
        <div className="sw-folder"><div className="sw-sheet sw-sheet-back"/><div className="sw-sheet"/><div className="sw-folder-face"><FileStack size={40} strokeWidth={1.5}/><b>My File</b><div><span>Upload langsung <strong>{num(w.files - w.taskFiles)}</strong></span><span>Lampiran tugas <strong>{num(w.taskFiles)}</strong></span></div></div></div>
      }>
        <p className="sw-desc">{w.files ? "Materi kuliah dan lampiran tugas yang tersimpan di My File selama semester ini." : "Arsip semester ini masih kosong. Materi dan lampiran yang kamu simpan di My File akan terhitung di sini."}</p>
      </Scene>
    default:
      return <Finale w={w} replay={replay}/>
  }
}
