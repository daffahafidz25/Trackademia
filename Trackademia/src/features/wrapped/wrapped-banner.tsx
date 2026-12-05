"use client"

import Link from "next/link"
import { ArrowUpRight, CalendarDays } from "lucide-react"
import { openingDate, useWrappedWindow, type WrappedWindow } from "./use-wrapped-window"
import "./wrapped-banner.css"

export function WrappedBanner() {
  const { data } = useWrappedWindow<WrappedWindow>("/api/wrapped/availability")
  if (data?.available === false) {
    return <section className="sw-banner sw-banner-upcoming" aria-label="Semester Wrapped akan datang">
      <div className="sw-banner-copy">
        <span className="sw-banner-title">Semester <em>Wrapped</em> akan datang.</span>
        <span>Wrapped semester {data.term.toLowerCase()} dibuka {openingDate(data)} pukul 00.00 WIB.</span>
      </div>
      <span className="sw-banner-print" aria-hidden="true" />
      <span className="sw-banner-arrow" aria-hidden="true"><CalendarDays size={21}/></span>
    </section>
  }
  return (
    <Link href="/wrapped" className="sw-banner">
      <div className="sw-banner-copy">
        <span className="sw-banner-title">{data ? <>Lihat Semester <em>Wrapped</em> Kamu!</> : <>Semester <em>Wrapped</em></>}</span>
        <span>{data ? `Kilas balik semester ${data.term.toLowerCase()} · tugas, deadline, dan jam fokusmu.` : "Kilas balik semestermu setiap Juni–Juli dan Desember–Januari."}</span>
      </div>
      <span className="sw-banner-print" aria-hidden="true" />
      <span className="sw-banner-arrow" aria-hidden="true"><ArrowUpRight size={21} /></span>
    </Link>
  )
}
