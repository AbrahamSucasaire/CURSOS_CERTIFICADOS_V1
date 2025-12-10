"use client"

import { useState, useEffect, useMemo } from "react"
import Link from "next/link"
import { Plus, Edit2, Trash2, Search, Filter, ChevronLeft, Users, BookOpen, TrendingUp } from "lucide-react"
import { useAuth } from "@/context/auth-context"
import { useLanguage } from "@/context/language-context"
import LoginModal from "@/components/login-modal"
import EditCourseModal from "@/components/edit-course-modal"
import type { CoursePayload, CourseDetailPayload } from "@/lib/course-transformers"

type LevelCode = "BEGINNER" | "INTERMEDIATE" | "ADVANCED"
type StatusCode = "ACTIVE" | "DRAFT" | "ARCHIVED"

interface AdminCourse {
  id: string
  slug: string
  title: string
  category: string
  categoryId: string | null
  instructor: string
  instructorId: string
  instructorBio: string
  instructorExperience: string[]
  description: string
  level: string
  levelCode: LevelCode
  duration: string
  price: number
  students: number
  revenue: number
  status: "active" | "draft" | "archived"
  statusCode: StatusCode
  createdAt: string
  scheduledAt: string | null
  flyer: string | null
  sections?: Array<{
    id: number
    name: string
    lessons: number
    order: number
  }>
}

type ApiCourse = CoursePayload | CourseDetailPayload

const LEVEL_LABEL_TO_CODE: Record<string, LevelCode> = {
  PRINCIPIANTE: "BEGINNER",
  BEGINNER: "BEGINNER",
  INTERMEDIO: "INTERMEDIATE",
  INTERMEDIATE: "INTERMEDIATE",
  AVANZADO: "ADVANCED",
  ADVANCED: "ADVANCED",
}

const resolveLevelCode = (label?: string): LevelCode => {
  if (!label) return "BEGINNER"
  const normalized = label.trim().toUpperCase()
  return LEVEL_LABEL_TO_CODE[normalized] ?? "BEGINNER"
}

const resolveStatusCode = (value?: string): StatusCode => {
  if (!value) return "DRAFT"
  const normalized = value.trim().toUpperCase()
  return normalized === "ACTIVE" || normalized === "DRAFT" || normalized === "ARCHIVED" ? (normalized as StatusCode) : "DRAFT"
}

const mapCoursePayloadToAdmin = (course: ApiCourse): AdminCourse => {
  const priceValue = Number(course.price ?? 0)
  const price = Number.isFinite(priceValue) ? priceValue : 0

  const studentValue = Number(course.students ?? 0)
  const students = Number.isFinite(studentValue) ? studentValue : 0

  const revenueValue = Number(course.revenue ?? price * students)
  const fallbackRevenue = Number.isFinite(revenueValue) ? revenueValue : 0
  const derivedRevenue = price * students
  const revenue = Number.isFinite(derivedRevenue) ? derivedRevenue : fallbackRevenue
  const statusCode = resolveStatusCode(course.status)
  const statusLower = statusCode.toLowerCase() as AdminCourse["status"]
  const instructorPayload = course?.instructor
  const instructorExperience = Array.isArray(instructorPayload?.experience) ? instructorPayload.experience : []
  return {
    id: String(course.id),
    slug: course.slug,
    title: course.title,
    category: course.category ?? "",
    categoryId: course.categoryId != null ? String(course.categoryId) : null,
    instructor: instructorPayload?.name ?? "",
    instructorId: instructorPayload?.id != null ? String(instructorPayload.id) : "",
    instructorBio: instructorPayload?.bio ?? "",
    instructorExperience,
    description: course.description ?? "",
    level: course.level ?? "",
    levelCode: resolveLevelCode(course.level),
    duration: course.duration ?? "",
    price,
    students,
    revenue,
    status: statusLower as AdminCourse["status"],
    statusCode,
    createdAt: new Date(course.createdAt ?? Date.now()).toISOString(),
    scheduledAt: course.scheduledAt ?? null,
    flyer: course.flyer ?? null,
    sections: Array.isArray(course.sections) ? course.sections : [],
  }
}

export default function AdminDashboard() {
  const { isLoggedIn, isLoading: authLoading } = useAuth()
  const { t, language } = useLanguage()
  const [courses, setCourses] = useState<AdminCourse[]>([])
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [filterStatus, setFilterStatus] = useState<"all" | "active" | "draft" | "archived">("all")
  const [showLoginModal, setShowLoginModal] = useState(false)
  const [editingCourse, setEditingCourse] = useState<AdminCourse | null>(null)
  const [showEditModal, setShowEditModal] = useState(false)
  const [isLoadingCourses, setIsLoadingCourses] = useState(false)
  const [loadError, setLoadError] = useState(false)

  const currencyLocale = language === "es" ? "es-PE" : "en-US"
  const currencyCode = language === "es" ? "PEN" : "USD"
  const getStatusLabel = (status: AdminCourse["status"]) => t(`status.${status}`)

  const currencyFormatter = useMemo(
    () =>
      new Intl.NumberFormat(currencyLocale, {
        style: "currency",
        currency: currencyCode,
        maximumFractionDigits: 2,
      }),
    [currencyLocale, currencyCode],
  )

  const formatCurrency = (value: number) => currencyFormatter.format(value)

  useEffect(() => {
    if (!isLoggedIn) {
      setCourses([])
      setCategories([])
      return
    }

    let isCancelled = false

    const loadCourses = async () => {
      try {
        setIsLoadingCourses(true)
        setLoadError(false)

        const response = await fetch(`/api/courses`, { cache: "no-store" })

        if (!response.ok) {
          throw new Error(`Failed to load courses: ${response.status}`)
        }

        const data = await response.json()

        if (isCancelled) return

        const categoryList = Array.isArray(data?.categories)
          ? data.categories.map((category: any) => ({ id: String(category.id), name: category.name }))
          : []

        const mappedCourses: AdminCourse[] = (data?.courses ?? []).map((course: ApiCourse) =>
          mapCoursePayloadToAdmin(course),
        )

        setCategories(categoryList)
        setCourses(mappedCourses)
      } catch (error) {
        console.error("[admin] loadCourses", error)
        if (!isCancelled) {
          setLoadError(true)
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingCourses(false)
        }
      }
    }

    loadCourses()

    return () => {
      isCancelled = true
    }
  }, [isLoggedIn])

  if (authLoading) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="w-12 h-12 border-4 border-border border-t-primary rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">{t("loading")}</p>
          </div>
        </div>
      </div>
    )
  }

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <div className="flex-1 flex items-center justify-center px-4">
          <div className="text-center max-w-md">
            <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
              <BookOpen className="w-8 h-8 text-primary" />
            </div>
            <h1 className="text-2xl font-bold text-foreground mb-2">{t("adminAccessRequired")}</h1>
            <p className="text-muted-foreground mb-6">{t("pleaseLogInToAccess")}</p>
            <button
              onClick={() => setShowLoginModal(true)}
              className="px-6 py-3 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors"
            >
              {t("loginToAdminPortal")}
            </button>
          </div>
        </div>
        <LoginModal isOpen={showLoginModal} onClose={() => setShowLoginModal(false)} />
      </div>
    )
  }

  const filteredCourses = courses.filter((course) => {
    const matchesSearch = course.title.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesStatus = filterStatus === "all" || course.status === filterStatus
    return matchesSearch && matchesStatus
  })

  const totalStudents = courses.reduce((sum, course) => sum + course.students, 0)
  const totalRevenue = courses.reduce((sum, course) => sum + course.revenue, 0)
  const activeCourses = courses.filter((c) => c.status === "active").length

  const handleDelete = (id: string) => {
    setCourses(courses.filter((course) => course.id !== id))
  }

  const handleEdit = (course: AdminCourse) => {
    setEditingCourse(course)
    setShowEditModal(true)
  }

  const handleSaveCourse = (updatedCourse: ApiCourse) => {
    const mapped = mapCoursePayloadToAdmin(updatedCourse)
    setCourses((prev) => prev.map((course) => (course.id === mapped.id ? mapped : course)))
    setEditingCourse(mapped)
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Breadcrumb */}
      <div className="bg-card border-b border-border px-4 md:px-8 py-4">
        <div className="max-w-7xl mx-auto">
          <Link href="/" className="inline-flex items-center text-primary hover:text-primary/80 transition-colors">
            <ChevronLeft className="w-4 h-4 mr-1" /> {t("backToHome")}
          </Link>
        </div>
      </div>

      <div className="flex-1 px-4 md:px-8 py-8">
        <div className="max-w-7xl mx-auto">
          {/* Dashboard Header */}
          <div className="mb-8">
            <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-2">{t("adminDashboard")}</h1>
            <p className="text-muted-foreground">{t("manageCourses")}</p>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div className="bg-card rounded-lg border border-border p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-muted-foreground">{t("totalCourses")}</h3>
                <BookOpen className="w-5 h-5 text-primary" />
              </div>
              <p className="text-3xl font-bold text-foreground">{courses.length}</p>
              <p className="text-xs text-muted-foreground mt-2">
                {activeCourses} {t("active")}
              </p>
            </div>

            <div className="bg-card rounded-lg border border-border p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-muted-foreground">{t("totalStudents")}</h3>
                <Users className="w-5 h-5 text-accent" />
              </div>
              <p className="text-3xl font-bold text-foreground">{totalStudents}</p>
              <p className="text-xs text-muted-foreground mt-2">{t("acrossAllCourses")}</p>
            </div>

            <div className="bg-card rounded-lg border border-border p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-muted-foreground">{t("totalRevenue")}</h3>
                <TrendingUp className="w-5 h-5 text-secondary" />
              </div>
              <p className="text-3xl font-bold text-foreground">{formatCurrency(totalRevenue)}</p>
              <p className="text-xs text-muted-foreground mt-2">{t("allTimeEarnings")}</p>
            </div>
          </div>

          {/* Courses Section */}
          <div className="bg-card rounded-lg border border-border">
            <div className="border-b border-border px-6 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <h2 className="text-xl font-bold text-foreground">{t("courses")}</h2>
              <button className="inline-flex items-center justify-center px-4 py-2 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors">
                <Plus className="w-4 h-4 mr-2" /> {t("addCourse")}
              </button>
            </div>

            {/* Search and Filter */}
            <div className="border-b border-border px-6 py-4 flex flex-col md:flex-row gap-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder={t("searchCourses")}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-muted-foreground" />
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as any)}
                  className="px-4 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="all">{t("allStatus")}</option>
                  <option value="active">{getStatusLabel("active")}</option>
                  <option value="draft">{getStatusLabel("draft")}</option>
                  <option value="archived">{getStatusLabel("archived")}</option>
                </select>
              </div>
            </div>

            {/* Courses Table */}
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-border bg-background/50">
                  <tr>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-foreground">{t("courseTitle")}</th>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-foreground">{t("instructor")}</th>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-foreground">{t("students")}</th>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-foreground">{t("revenue")}</th>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-foreground">{t("status")}</th>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-foreground">{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoadingCourses ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">
                        {t("loading")}
                      </td>
                    </tr>
                  ) : filteredCourses.length > 0 ? (
                    filteredCourses.map((course) => (
                      <tr key={course.id} className="border-b border-border hover:bg-background/50 transition-colors">
                        <td className="px-6 py-4">
                          <p className="font-semibold text-foreground">{course.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {course.category}
                            {course.sections && course.sections.length > 0 && (
                              <span className="ml-2 text-[10px] uppercase tracking-wide">
                                {course.sections.length} {t("modules")}
                              </span>
                            )}
                          </p>
                        </td>
                        <td className="px-6 py-4 text-foreground">{course.instructor}</td>
                        <td className="px-6 py-4 text-foreground font-semibold">{course.students.toLocaleString()}</td>
                        <td className="px-6 py-4 text-foreground font-semibold">{formatCurrency(course.revenue)}</td>
                        <td className="px-6 py-4">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-semibold ${
                              course.status === "active"
                                ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300"
                                : course.status === "draft"
                                  ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300"
                                  : "bg-gray-100 text-gray-800 dark:bg-gray-800/30 dark:text-gray-300"
                            }`}
                          >
                            {getStatusLabel(course.status)}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleEdit(course)}
                              className="p-2 hover:bg-background rounded-lg transition-colors text-muted-foreground hover:text-foreground"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(course.id)}
                              className="p-2 hover:bg-background rounded-lg transition-colors text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">
                        {loadError ? t("errorLoadingData") : t("noCoursesFound")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Edit Modal */}
      {editingCourse && (
        <EditCourseModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          course={editingCourse}
          categories={categories}
          onSave={handleSaveCourse}
        />
      )}
    </div>
  )
}
