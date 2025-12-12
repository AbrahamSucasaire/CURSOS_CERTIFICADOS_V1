"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { useParams } from "next/navigation"
import { ChevronLeft, BookOpen, Clock, Users, Star, CalendarDays } from "lucide-react"
import Footer from "@/components/footer"
import EnrollModal from "@/components/enroll-modal"
import { useLanguage } from "@/context/language-context"

interface CourseSection {
  id: number
  name: string
  lessons: number
  order: number
}

interface CourseInstructor {
  id: string
  name: string
  bio: string
  experience: string[]
  photo: string | null
}

interface CourseDetail {
  id: string
  title: string
  category: string
  instructor: CourseInstructor
  rating: number
  students: number
  price: number
  duration: string
  scheduledAt: string | null
  level: string
  description: string
  flyer: string | null
  sections: CourseSection[]
}

const parseNumber = (value: unknown, defaultValue = 0) => {
  const numericValue = typeof value === "number" ? value : Number(value ?? 0)
  return Number.isFinite(numericValue) ? numericValue : defaultValue
}

export default function CoursePage() {
  const params = useParams<{ id?: string }>()
  const courseId = Array.isArray(params?.id) ? params?.id[0] : params?.id
  const { t, language } = useLanguage()
  const [course, setCourse] = useState<CourseDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<"not-found" | null>(null)
  const [showEnrollModal, setShowEnrollModal] = useState(false)

  const currencyLocale = language === "es" ? "es-PE" : "en-US"
  const currencyCode = language === "es" ? "PEN" : "USD"

  const currencyFormatter = useMemo(
    () =>
      new Intl.NumberFormat(currencyLocale, {
        style: "currency",
        currency: currencyCode,
        maximumFractionDigits: 2,
      }),
    [currencyLocale, currencyCode],
  )

  const numberFormatter = useMemo(
    () =>
      new Intl.NumberFormat(currencyLocale, {
        maximumFractionDigits: 0,
      }),
    [currencyLocale],
  )

  const formatCurrency = (value: number) => currencyFormatter.format(value)

  const dateTimeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(language === "es" ? "es-PE" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [language],
  )

  const formatSchedule = (value: string | null) => {
    if (!value) {
      return language === "es" ? "Fecha por confirmar" : "Schedule to be confirmed"
    }

    const normalized = value.includes("T") ? value : value.replace(" ", "T")
    const date = new Date(normalized)
    if (Number.isNaN(date.getTime())) {
      return language === "es" ? "Fecha no disponible" : "Schedule unavailable"
    }

    return dateTimeFormatter.format(date)
  }

  const scheduleCardLabel = language === "es" ? "Inicio programado" : "Scheduled start"

  const loadCourse = useCallback(async () => {
    if (!courseId) {
      setError("not-found")
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    setError(null)
    setCourse(null)

    try {
      const response = await fetch(`/api/courses/${courseId}`)
      if (!response.ok) {
        throw new Error("Course not found")
      }

      const data = await response.json()
      const instructorData = data.course?.instructor ?? {}
      const courseData: CourseDetail | null = data.course
        ? {
            ...data.course,
            title: data.course.title ?? "",
            category: data.course.category ?? "",
            instructor: {
              id: instructorData.id ?? "",
              name: instructorData.name ?? "",
              bio: instructorData.bio ?? "",
              experience: Array.isArray(instructorData.experience)
                ? instructorData.experience.filter((item: string) => typeof item === "string" && item.trim().length > 0)
                : [],
              photo: instructorData.photo ?? null,
            },
            description: data.course.description ?? "",
            duration: data.course.duration ?? "",
            scheduledAt: data.course.scheduledAt ?? null,
            level: data.course.level ?? "",
            sections: Array.isArray(data.course.sections) ? data.course.sections : [],
            rating: parseNumber(data.course.rating),
            students: parseNumber(data.course.students),
            price: parseNumber(data.course.price),
            flyer: data.course.flyer ?? null,
          }
        : null
      setCourse(courseData)
    } catch (err) {
      console.error("Failed to load course", err)
      setError("not-found")
    } finally {
      setIsLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    void loadCourse()
  }, [loadCourse])

  const handleEnrollmentSuccess = useCallback(() => {
    setCourse((prev) => (prev ? { ...prev, students: prev.students + 1 } : prev))
  }, [])

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="w-12 h-12 border-4 border-border border-t-primary rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">{t("course.loading")}</p>
          </div>
        </div>
      </div>
    )
  }

  if (!course || error) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <div className="flex-1 flex flex-col items-center justify-center gap-6 px-4 text-center">
          <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center">
            <BookOpen className="w-8 h-8 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground mb-2">{t("course.notFoundTitle")}</h1>
            <p className="text-muted-foreground max-w-md">{t("course.notFoundDescription")}</p>
          </div>
          <Link
            href="/courses"
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" /> {t("course.backToCourses")}
          </Link>
        </div>
        <Footer />
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <div className="flex-1">
        {/* Hero Section */}
        <div className="relative isolate overflow-hidden text-white">
          <div className="absolute inset-0 -z-20">
            {course.flyer ? (
              <Image
                src={course.flyer}
                alt=""
                aria-hidden="true"
                fill
                priority
                sizes="100vw"
                className="object-cover"
              />
            ) : (
              <div className="h-full w-full bg-gradient-to-r from-blue-500 to-purple-500" aria-hidden="true" />
            )}
          </div>
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/80 via-black/50 to-black/30" aria-hidden="true" />
          <div className="relative py-12 px-4 md:px-8">
            <div className="max-w-4xl mx-auto">
              <Link href="/" className="inline-flex items-center gap-1 mb-4 hover:opacity-80 transition-opacity">
                <ChevronLeft className="w-4 h-4" /> {t("course.back")}
              </Link>
              <h1 className="text-4xl md:text-5xl font-bold mb-4">{course.title}</h1>
              <p className="text-lg opacity-90 mb-6">{course.description || t("course.descriptionFallback")}</p>
            </div>
          </div>
        </div>

        {/* Course Info */}
        <div className="max-w-4xl mx-auto px-4 md:px-8 py-12">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-6 mb-12">
            <div className="bg-card rounded-lg p-4 border border-border text-center">
              <div className="flex items-center justify-center mb-2">
                <Star className="w-5 h-5 text-yellow-500" />
              </div>
              <p className="text-2xl font-bold text-foreground">{course.rating.toFixed(1)}</p>
              <p className="text-sm text-muted-foreground">{t("course.rating")}</p>
            </div>
            <div className="bg-card rounded-lg p-4 border border-border text-center">
              <div className="flex items-center justify-center mb-2">
                <Users className="w-5 h-5 text-primary" />
              </div>
              <p className="text-2xl font-bold text-foreground">{numberFormatter.format(course.students)}</p>
              <p className="text-sm text-muted-foreground">{t("course.studentsLabel")}</p>
            </div>
            <div className="bg-card rounded-lg p-4 border border-border text-center">
              <div className="flex items-center justify-center mb-2">
                <Clock className="w-5 h-5 text-accent" />
              </div>
              <p className="text-2xl font-bold text-foreground">{course.duration || t("course.flexibleSchedule")}</p>
              <p className="text-sm text-muted-foreground">{t("course.duration")}</p>
            </div>
            <div className="bg-card rounded-lg p-4 border border-border text-center">
              <div className="flex items-center justify-center mb-2">
                <CalendarDays className="w-5 h-5 text-secondary" />
              </div>
              <p className="text-xl font-semibold text-foreground">{formatSchedule(course.scheduledAt)}</p>
              <p className="text-sm text-muted-foreground">{scheduleCardLabel}</p>
            </div>
            <div className="bg-card rounded-lg p-4 border border-border text-center">
              <div className="flex items-center justify-center mb-2">
                <BookOpen className="w-5 h-5 text-secondary" />
              </div>
              <p className="text-2xl font-bold text-foreground">{formatCurrency(course.price)}</p>
              <p className="text-sm text-muted-foreground">{t("course.price")}</p>
            </div>
          </div>

          {/* Instructor */}
          <div className="bg-card rounded-lg border border-border p-6 mb-12">
            <h2 className="text-xl font-bold text-foreground mb-4">{t("course.instructorHeading")}</h2>
            <p className="text-lg font-semibold text-foreground">{course.instructor.name}</p>
            <p className="text-muted-foreground mt-2">
              {course.instructor.bio || t("course.instructorDescription")}
            </p>

            {course.instructor.experience.length > 0 && (
              <div className="mt-6">
                <h3 className="text-sm font-semibold text-foreground mb-2">
                  {t("course.instructorExperienceHeading")}
                </h3>
                <ul className="space-y-2 text-sm text-muted-foreground list-disc list-inside">
                  {course.instructor.experience.map((item, index) => (
                    <li key={`${course.instructor.id}-${index}`}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Curriculum */}
          <div className="bg-card rounded-lg border border-border p-6 mb-12">
            <h2 className="text-xl font-bold text-foreground mb-6">{t("course.curriculum")}</h2>
            <div className="space-y-4">
              {course.sections.map((section, index) => (
                <div
                  key={index}
                  className="border border-border rounded-lg p-4 hover:bg-background/50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-foreground">{section.name}</h3>
                    <span className="text-sm text-muted-foreground">
                      {section.lessons} {t("course.lessons")}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Enroll Button */}
          <button
            type="button"
            onClick={() => setShowEnrollModal(true)}
            className="w-full px-6 py-3 bg-primary text-primary-foreground rounded-lg font-bold hover:bg-primary/90 transition-colors text-lg"
          >
            {`${t("course.enrollNow")} - ${formatCurrency(course.price)}`}
          </button>
        </div>
      </div>

      <Footer />
      <EnrollModal
        isOpen={showEnrollModal}
        onClose={() => setShowEnrollModal(false)}
        courseId={course.id}
        courseTitle={course.title}
        coursePrice={formatCurrency(course.price)}
        onSuccess={handleEnrollmentSuccess}
      />
    </div>
  )
}
