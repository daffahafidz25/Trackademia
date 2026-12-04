import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import "./wrapped-banner.css"

export function WrappedBanner() {
  return (
    <Link href="/wrapped" className="sw-banner">
      <div className="sw-banner-copy">
        <span className="sw-banner-title">Lihat Semester <em>Wrapped</em> Kamu!</span>
        <span>Tugas, deadline, dan jam fokusmu dalam satu kilas balik.</span>
      </div>
      <span className="sw-banner-print" aria-hidden="true" />
      <span className="sw-banner-arrow" aria-hidden="true"><ArrowUpRight size={21} /></span>
    </Link>
  )
}
