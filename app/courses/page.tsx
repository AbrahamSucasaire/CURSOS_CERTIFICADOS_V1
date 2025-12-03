"use client"

import type React from "react"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ChevronLeft, Search } from "lucide-react"
import Footer from "@/components/footer"
import { useLanguage } from "@/context/language-context"
import { resolveCourseIcon } from "@/lib/course-icons"

interface Course {
  id: string
  title: string
  category: string
  description: string
  level: string
  students: number
  rating: number
  icon: string
  color: string
}
interface RenderCourse extends Course {
  Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
}

export default function CoursesPage() {
  const { t } = useLanguage()
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("All")
  const [selectedLevel, setSelectedLevel] = useState("All")
  const [courses, setCourses] = useState<RenderCourse[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const loadCourses = async () => {
      try {
        const response = await fetch(`/api/courses`)
        if (!response.ok) {
          throw new Error("Failed to load courses")
        }

        const data = await response.json()
        const normalized: RenderCourse[] = (data.courses as Course[]).map((course) => ({
          ...course,
          Icon: resolveCourseIcon(course.icon),
        }))

        setCourses(normalized)
        // API returns categories summary (name/count). Prefer that as source of truth.
        if (Array.isArray(data.categories)) {
          setCategories((data.categories as any[]).map((c) => String(c.name)))
        }
      } catch (error) {
        console.error("Failed to fetch courses", error)
      } finally {
        setIsLoading(false)
      }
    }

    loadCourses()
  }, [])

  // Categories come from DB via API (setCategories). If not present, fallback to deriving them from courses.
  const categoryOptions = useMemo(() => {
    const fromApi = categories && categories.length > 0 ? categories : Array.from(new Set(courses.map((c) => c.category)))
    return ["All", ...fromApi.sort()]
  }, [categories, courses])

  // Derive level options dynamically from courses data (keeps it in sync with backend mapping)
  const levelOptions = useMemo(() => {
    const unique = new Set<string>()
    courses.forEach((course) => unique.add(course.level))
    return ["All", ...Array.from(unique).sort()]
  }, [courses])

  const filteredCourses = courses.filter((course) => {
    const matchesSearch = course.title.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesCategory = selectedCategory === "All" || course.category === selectedCategory
    const matchesLevel = selectedLevel === "All" || course.level === selectedLevel
    return matchesSearch && matchesCategory && matchesLevel
  })

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-primary/10 to-accent/10 py-12 px-4 md:px-8 border-b border-border">
        <div className="max-w-6xl mx-auto">
          <Link
            href="/"
            className="inline-flex items-center gap-1 mb-4 text-primary hover:text-primary/80 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" /> {t("backToHome")}
          </Link>
          <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-4">{t("allCourses")}</h1>
          <p className="text-muted-foreground max-w-2xl">{t("exploreComprehensive")}</p>
        </div>
      </section>

      <div className="flex-1 px-4 md:px-8 py-8">
        <div className="max-w-6xl mx-auto">
          {/* Search and Filters */}
          <div className="mb-8 space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder={t("searchCourses")}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-card border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-foreground mb-2">{t("category")}</label>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full px-4 py-2 bg-card border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground mb-2">{t("level")}</label>
                <select
                  value={selectedLevel}
                  onChange={(e) => setSelectedLevel(e.target.value)}
                  className="w-full px-4 py-2 bg-card border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {levelOptions.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl === 'All' ? t('allLevels') : lvl}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Courses Grid */}
          {filteredCourses.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredCourses.map((course) => {
                const Icon = course.Icon
                return (
                  <Link
                    key={course.id}
                    href={`/course/${course.id}`}
                    className="group bg-card rounded-xl border border-border overflow-hidden hover:shadow-lg hover:border-primary transition-all duration-300"
                  >
                    <div className={`h-32 ${course.color} flex items-center justify-center text-white`}>
                      <div className="bg-white/20 p-4 rounded-lg">
                        <Icon className="w-6 h-6" />
                      </div>
                    </div>
                    <div className="p-6">
                      <p className="text-sm text-primary font-semibold mb-2">{course.category}</p>
                      <h3 className="text-lg font-bold text-foreground mb-2 group-hover:text-primary transition-colors">
                        {course.title}
                      </h3>
                      <p className="text-sm text-muted-foreground mb-4 line-clamp-2">{course.description}</p>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-accent bg-accent/10 px-3 py-1 rounded-full">
                          {course.level}
                        </span>
                        <span className="text-sm text-muted-foreground">⭐ {course.rating}</span>
                      </div>
                      <div className="mt-4 pt-4 border-t border-border">
                        <p className="text-xs text-muted-foreground">
                          {course.students.toLocaleString()} {t("students")}
                        </p>
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
          ) : (
            <div className="text-center py-12">
              <p className="text-muted-foreground mb-4">
                {isLoading ? t("searching") : t("noCoursesMatching")}
              </p>
              <button
                onClick={() => {
                  setSearchTerm("")
                  setSelectedCategory("All")
                  setSelectedLevel("All")
                }}
                className="text-primary hover:text-primary/80 font-semibold transition-colors"
              >
                {t("clearFilters")}
              </button>
            </div>
          )}
        </div>
      </div>

      <Footer />
    </div>
  )
}
