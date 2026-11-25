import { AppShell } from "@/components/layout/app-shell"

/** Signed-in area: sidebar, topbar intro, toasts and the focus mini-player persist across pages. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>
}
