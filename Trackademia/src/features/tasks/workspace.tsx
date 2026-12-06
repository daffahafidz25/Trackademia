"use client"

import { useCallback, useState } from "react"
import { useToast } from "@/components/shared/toast"
import { errorText } from "@/lib/api"
import { useNow } from "@/hooks/use-now"
import { readTaskDefaults } from "@/lib/preferences"
import { useNotifs } from "@/features/notifications/notifications"
import { isDone, type Task } from "./data"
import { ReminderModal } from "./reminder-modal"
import { TaskDrawer } from "./task-drawer"
import { useReminders, useTasks } from "./use-tasks"

/** Tasks + reminder settings + the task drawer / reminder modal — shared by the Tugas page and the Dashboard. */
export function useTaskWorkspace() {
  // the server adds a notification for every create / finish / attachment — pull it in right away (plays the sound)
  const { reload: onChanged } = useNotifs()
  const { tasks, loaded, online, save, remove, attach, detach } = useTasks()
  const { cfg, save: saveCfg } = useReminders()
  const toast = useToast()
  const nowDate = useNow(30_000)
  const now = nowDate?.getTime() ?? 0
  const [open, setOpen] = useState<Task | null>(null)
  const [remOpen, setRemOpen] = useState(false)

  const openTask = useCallback(
    (t?: Task) =>
      setOpen(
        t ?? {
          id: "",
          title: "",
          subject: null,
          level: readTaskDefaults().level,
          // default: a week from now, 23:59 (read in a click handler, never during render)
          deadline: (() => {
            // defaults from Pengaturan → Akademik (read in the click handler, never during render)
            const def = readTaskDefaults()
            const [hh, mm] = def.time.split(":").map(Number)
            const d = new Date()
            d.setDate(d.getDate() + def.days)
            d.setHours(hh || 0, mm || 0, 0, 0)
            return d.getTime()
          })(),
          reminder: true,
          subtasks: [],
          attachments: [],
          doneAt: null,
        }
      ),
    []
  )

  const onSave = async (t: Task) => {
    const prev = tasks.find((x) => x.id === t.id)
    try {
      const saved = await save(t)
      if (!t.id)
        toast({
          tone: "success",
          title: "Tugas ditambahkan",
          desc: `“${saved.title}”${saved.reminder ? " · pengingat dijadwalkan." : "."}`,
        })
      else if (isDone(saved) && prev && !isDone(prev))
        toast({
          tone: "success",
          title: "Tugas selesai 🎉",
          desc: `${saved.title} — kerja bagus!`,
        })
      else toast({ tone: "success", title: "Tugas disimpan" })
      onChanged()
      return saved
    } catch (e) {
      toast({
        tone: "info",
        title: "Gagal menyimpan tugas",
        desc: errorText(e),
      })
      return null
    }
  }

  const elements = (
    <>
      <TaskDrawer
        task={open}
        now={now}
        cfg={cfg}
        onClose={() => setOpen(null)}
        onSave={onSave}
        onDelete={(t) => {
          setOpen(null)
          remove(t)
          toast({
            tone: "info",
            title: "Tugas dihapus",
            desc: t.attachments.length ? "Lampirannya tetap tersimpan di My File." : t.title,
          })
          onChanged()
        }}
        onAttach={async (t, files) => {
          const saved = await attach(t, files)
          if (saved) {
            toast({
              tone: "sync",
              title: `${files.length} lampiran tersimpan`,
              desc: "Otomatis masuk My File di folder matkulnya.",
            })
            onChanged()
          }
          return saved
        }}
        onDetach={detach}
        onReminders={() => setRemOpen(true)}
      />
      <ReminderModal open={remOpen} cfg={cfg} onClose={() => setRemOpen(false)} onSave={saveCfg} />
    </>
  )

  return {
    tasks,
    loaded,
    online,
    cfg,
    now,
    openTask,
    openReminders: () => setRemOpen(true),
    elements,
  }
}
