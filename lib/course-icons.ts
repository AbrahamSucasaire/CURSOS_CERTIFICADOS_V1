import type { LucideIcon } from "lucide-react"
import {
  BarChart3,
  BookOpen,
  Code,
  Palette,
  Users,
} from "lucide-react"

const iconMap: Record<string, LucideIcon> = {
  code: Code,
  "bar-chart-3": BarChart3,
  palette: Palette,
  users: Users,
  "book-open": BookOpen,
}

export function resolveCourseIcon(name: string): LucideIcon {
  return iconMap[name] ?? BookOpen
}
