"use client"
import { useState } from "react"
import { useGoogle } from "@/components/shared/google"
import { useToast } from "@/components/shared/toast"
import { errorText } from "@/lib/api"
export function CalendarSettings() {
  const g=useGoogle(), toast=useToast()
  const [busy,setBusy]=useState(false)
  return <section className="surface mx-auto mt-6 max-w-4xl rounded-xl p-5"><h2 className="text-lg font-bold text-strong">Pengaturan Google Calendar</h2><p className="mt-1 text-sm text-body">{g.status?.calendar.connected?`Terhubung · ${g.status.email ?? "Google"}`:g.status?"Belum terhubung":"Status belum tersedia"}</p><p className="mt-2 text-xs text-subtle">Jadwal dan deadline disinkronkan ke kalender khusus Trackademia, bukan kalender pribadi.</p><div className="mt-4 flex flex-wrap gap-3">{g.status?.calendar.connected?<><button disabled={busy} className="rounded-pill border border-line px-4 py-2 text-sm font-semibold text-strong" onClick={async()=>{setBusy(true);try{await g.syncCalendar();toast({tone:"success",title:"Sinkronisasi selesai"})}catch(e){toast({tone:"info",title:"Sinkronisasi gagal",desc:errorText(e)})}finally{setBusy(false)}}}>Sinkron sekarang</button><button className="rounded-pill border border-line px-4 py-2 text-sm text-body" onClick={()=>{if(confirm("Putuskan Google Calendar dan Google Drive?"))void g.disconnect()}}>Putuskan koneksi Google</button></>:<button disabled={!g.status} className="rounded-pill bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50" onClick={()=>g.connect("calendar","/profil")}>Hubungkan Google Calendar</button>}</div></section>
}
