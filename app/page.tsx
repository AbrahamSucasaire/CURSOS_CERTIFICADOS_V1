"use client"

import type React from "react"
import Link from "next/link"
import Image from "next/image"
import { useEffect, useMemo, useState } from "react"
import { ChevronRight, BookOpen } from "lucide-react"
import Footer from "@/components/footer"
import CertificateVerification from "@/components/certificate-verification"
import CertificateModal from "@/components/certificate-modal"
import { useLanguage } from "@/context/language-context"
import { resolveCourseIcon } from "@/lib/course-icons"

type CourseInstructorInfo = {
  id: string
  name: string
  bio?: string
  experience?: string[]
  photo?: string | null
}

type CourseResponse = {
  id: string
  title: string
  category: string
  description: string
  level: string
  students: number
  rating: number
  icon: string
  color: string
  flyer?: string | null
  instructor?: CourseInstructorInfo | string
}

type CategoryResponse = {
  name: string
  count: number
}

interface FeaturedCourse extends CourseResponse {
  Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
}

type CertificateInfo = {
  studentName: string
  courseName: string
  completionDate: string
  certificateNumber: string
}

export default function Home() {
  const { t } = useLanguage()
  const [isCertificateModalOpen, setIsCertificateModalOpen] = useState(false)
  const [selectedCertificate, setSelectedCertificate] = useState<CertificateInfo | undefined>(undefined)
  const [featuredCourses, setFeaturedCourses] = useState<FeaturedCourse[]>([])
  const [categories, setCategories] = useState<CategoryResponse[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [statsData, setStatsData] = useState({
    courses: 0,
    students: 0,
    instructors: 0,
    averageRating: 0,
  })

  useEffect(() => {
    const loadData = async () => {
      try {
        const response = await fetch(`/api/courses`)
        if (!response.ok) {
          throw new Error("Failed to load courses")
        }

        const data = await response.json()

        const rawCourses: CourseResponse[] = Array.isArray(data.courses) ? data.courses : []
        const featured: FeaturedCourse[] = rawCourses.slice(0, 6).map((course) => ({
          ...course,
          Icon: resolveCourseIcon(course.icon),
        }))

        const totalStudents = rawCourses.reduce((sum, course) => sum + Number(course.students ?? 0), 0)
        const instructorIds = new Set(
          rawCourses
            .map((course) => {
              const instructor = course.instructor
              if (!instructor) return null
              if (typeof instructor === "string") return instructor
              return instructor.id || instructor.name
            })
            .filter(Boolean) as string[],
        )
        const totalRatings = rawCourses.reduce((sum, course) => sum + Number(course.rating ?? 0), 0)
        const averageRating = rawCourses.length > 0 ? totalRatings / rawCourses.length : 0

        setFeaturedCourses(featured)
        setCategories(data.categories ?? [])
        setStatsData({
          courses: rawCourses.length,
          students: totalStudents,
          instructors: instructorIds.size,
          averageRating,
        })
      } catch (error) {
        console.error("Failed to fetch courses", error)
      } finally {
        setIsLoading(false)
      }
    }

    loadData()
  }, [])

  const stats = useMemo(
    () => [
      { label: t("coursesAvailable"), value: statsData.courses.toLocaleString() },
      {
        label: t("activeStudents"),
        value: statsData.students > 0
          ? new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(statsData.students)
          : "0",
      },
      { label: t("expertInstructors"), value: statsData.instructors.toLocaleString() },
      {
        label: t("averageRating"),
        value: statsData.averageRating > 0 ? `${statsData.averageRating.toFixed(1)}★` : "0.0★",
      },
    ],
    [statsData, t],
  )

  const handleOpenCertificateModal = (certificateData: CertificateInfo) => {
    setSelectedCertificate(certificateData)
    setIsCertificateModalOpen(true)
  }

  const resolveFlyerSrc = (flyer?: string | null) => {
    if (!flyer) return null
    if (flyer.startsWith("http")) return flyer
    if (flyer.startsWith("/")) return flyer
    return `/${flyer}`
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Hero Section */}
      <section className="relative py-20 px-4 md:py-32 md:px-8 bg-gradient-to-r from-primary/10 to-accent/10">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col md:flex-row items-center justify-between gap-12">
            <div className="flex-1">
              <h1 className="text-4xl md:text-5xl font-bold text-foreground mb-6 leading-tight">
                {t("learnFromExperts")}
              </h1>
              <p className="text-lg text-muted-foreground mb-8 max-w-xl">{t("accessPremiumCourses")}</p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Link
                  href="#courses"
                  className="inline-flex items-center justify-center px-6 py-3 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors"
                >
                  {t("exploreCourses")} <ChevronRight className="w-4 h-4 ml-2" />
                </Link>
              </div>
            </div>
            <div className="flex-1 relative h-64 md:h-80">
              <div className="absolute inset-0 bg-primary/20 rounded-2xl blur-3xl" />
              <div className="relative h-full bg-gradient-to-br from-primary to-accent rounded-2xl flex items-center justify-center">
                <BookOpen className="w-32 h-32 text-primary-foreground opacity-50" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Certificate Verification Section */}
      {/* <section id="verify" className="py-20 px-4 md:px-8 bg-card border-b border-border">
        <CertificateVerification onVerified={handleOpenCertificateModal} />
      </section> */}

      {/* Categories Section */}
      <section className="py-16 px-4 md:px-8 border-b border-border">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-foreground mb-8">{t("browseByCategory")}</h2>
          {categories.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {categories.map((category) => (
                <button
                  key={category.name}
                  className="p-4 rounded-lg bg-card border border-border hover:border-primary hover:bg-primary/5 transition-all text-center"
                >
                  <p className="font-semibold text-foreground">{category.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {category.count} {t("courses")}
                  </p>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground">{isLoading ? t("searching") : t("noCoursesFound")}</p>
          )}
        </div>
      </section>

      {/* Featured Courses Section */}
      <section id="courses" className="py-20 px-4 md:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between mb-12">
            <h2 className="text-3xl font-bold text-foreground">{t("featuredCourses")}</h2>
            <Link
              href="/courses"
              className="text-primary hover:text-primary/80 font-semibold flex items-center gap-2 transition-colors"
            >
              {t("viewAll")} <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          {featuredCourses.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {featuredCourses.map((course) => {
                const Icon = course.Icon
                const flyerSrc = resolveFlyerSrc(course.flyer)
                return (
                  <Link
                    key={course.id}
                    href={`/course/${course.id}`}
                    className="group bg-card rounded-xl border border-border overflow-hidden hover:shadow-lg hover:border-primary transition-all duration-300"
                  >
                    <div className="relative h-40 overflow-hidden">
                      {flyerSrc ? (
                        <>
                          <Image
                            src={flyerSrc}
                            alt={`Flyer del curso ${course.title}`}
                            fill
                            sizes="(min-width: 1024px) 384px, (min-width: 768px) 320px, 100vw"
                            className="object-cover transition-transform duration-500 group-hover:scale-105"
                            priority={false}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/0" />
                          <div className="absolute top-3 right-3 bg-white/20 backdrop-blur-sm p-3 rounded-lg text-white">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="absolute bottom-3 left-3">
                            <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white/90">
                              {course.category}
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="absolute inset-0 bg-primary" />
                          <div className="absolute inset-0 flex items-center justify-center text-white">
                            <div className="bg-white/20 p-4 rounded-lg">
                              <Icon className="w-6 h-6" />
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                    <div className="p-6">
                      {!flyerSrc && (
                        <p className="text-sm text-primary font-semibold mb-2">{course.category}</p>
                      )}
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
                          {course.students.toLocaleString()} {t("studentsEnrolled")}
                        </p>
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
          ) : (
            <p className="text-muted-foreground text-center">
              {isLoading ? t("searching") : t("noCoursesFound")}
            </p>
          )}
        </div>
      </section>

      {/* Stats Section */}
      <section className="py-16 px-4 md:px-8 bg-primary/5 border-t border-b border-border">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            {stats.map((stat) => (
              <div key={stat.label}>
                <p className="text-3xl font-bold text-primary mb-2">{stat.value}</p>
                <p className="text-muted-foreground">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <CertificateModal
        isOpen={isCertificateModalOpen}
        onClose={() => setIsCertificateModalOpen(false)}
        certificateData={selectedCertificate}
      />

      <Footer />
    </div>
  )
}
