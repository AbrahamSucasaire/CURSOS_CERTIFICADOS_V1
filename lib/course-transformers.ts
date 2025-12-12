const levelMap = {
  BEGINNER: "Principiante",
  INTERMEDIATE: "Intermedio",
  ADVANCED: "Avanzado",
} as const

const statusMap = {
  ACTIVE: "active",
  DRAFT: "draft",
  ARCHIVED: "archived",
} as const

// Palette used when a course doesn't provide an explicit color.
// You can update these hex values to change the available course colors.
const COLOR_PALETTE = [
  "#2563eb", // blue-600
  "#10b981", // emerald-500
  "#f97316", // orange-500
  "#ef4444", // red-500
  "#8b5cf6", // violet-500
  "#06b6d4", // cyan-500
  "#f59e0b", // amber-500
  "#3b82f6", // blue-500
  "#84cc16", // lime-500
  "#ec4899", // pink-500
  "#60a5fa", // sky-400
  "#7c3aed", // purple-600
]

function isHexColor(value: string | undefined): boolean {
  if (!value) return false
  return /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value.trim())
}

function deterministicIndexFromString(seed: string): number {
  // simple DJB2 hash
  let hash = 5381
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 33) ^ seed.charCodeAt(i)
  }
  return Math.abs(hash)
}

function normalizeNumber(value: unknown): number {
  const num = Number(value)
  return Number.isFinite(num) ? num : 0
}

/**
 * Decide qué color usar para un curso.
 * - Si el curso tiene `color` definido y es no vacío, lo usamos (permitiendo nombres CSS o hex).
 * - Si no, hacemos una asignación determinística basada en `seed` (slug o id) sobre `COLOR_PALETTE`.
 */
function pickCourseColor(courseColor: string | undefined, seed?: string | number): string {
  if (courseColor && courseColor.trim().length > 0) {
    // preferir color explícito (si es hex, validado; si es nombre CSS, lo dejamos pasar)
    return courseColor.trim()
  }

  const s = seed != null ? String(seed) : String(Math.random())
  const idx = deterministicIndexFromString(s) % COLOR_PALETTE.length
  return COLOR_PALETTE[idx]
}

type Identifier = string | number

export type CourseRow = {
  id: Identifier
  slug: string
  title: string
  category: string
  categoryId?: Identifier | null
  description: string
  level: keyof typeof levelMap
  students: number
  rating: number
  color: string
  icon: string
  flyer: string | null
  instructorId: Identifier | null
  instructorName: string | null
  instructorBio: string | null
  instructorExperience: string | string[] | null
  instructorPhoto: string | null
  price: number
  duration: string
  scheduledAt: Date | string | null
  revenue: number
  status: keyof typeof statusMap
  createdAt: Date | string
}

export type SectionRow = {
  id: number
  name: string
  lessons: number
  order: number
  courseId: Identifier
}

export type CertificateRow = {
  id: string
  studentName: string
  dni: string
  courseName: string
  completionDate: Date | string
  certificateNumber: string
  status: "VERIFIED" | "PENDING" | "INVALID"
  courseId: Identifier
  createdAt: Date | string
}

export type EnrollmentRow = {
  id: Identifier
  studentName: string
  email: string
  enrolledAt: Date | string
  progress: number
  courseId: Identifier
  createdAt: Date | string
  dni: string
  participantType: string
  origin: string
  groupType: string
  paternalLastName: string
  maternalLastName: string
  firstNames: string
  phone: string
  hasPaid: number | boolean
}

export type CoursePayload = {
  id: string
  slug: string
  title: string
  category: string
  categoryId: string | null
  description: string
  level: string
  students: number
  rating: number
  color: string
  icon: string
  flyer: string | null
  instructor: InstructorPayload
  price: number
  duration: string
  scheduledAt: string | null
  revenue: number
  status: string
  createdAt: string
  sections: Array<{
    id: number
    name: string
    lessons: number
    order: number
  }>
}

export type InstructorPayload = {
  id: string
  name: string
  bio: string
  experience: string[]
  photo: string | null
}

export type CourseDetailPayload = CoursePayload & {
  certificates: Array<{
    id: string
    studentName: string
    dni: string
    courseName: string
    completionDate: string
    certificateNumber: string
    status: string
  }>
  enrollments: Array<{
    id: string
    studentName: string
    email: string
    enrolledAt: string
    progress: number
    dni: string
    participantType: string
    origin: string
    groupType: string
    paternalLastName: string
    maternalLastName: string
    firstNames: string
    phone: string
    hasPaid: boolean
  }>
}

export type TransformerOptions = {
  sections?: SectionRow[]
  certificates?: CertificateRow[]
  enrollments?: EnrollmentRow[]
  studentCount?: number
}

function normalizeExperience(raw: CourseRow["instructorExperience"]): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item)).filter((item) => item.trim().length > 0)
  }

  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item)).filter((item) => item.trim().length > 0)
      }
    } catch (error) {
      console.warn("[course-transformers] Unable to parse instructor experience JSON", error)
    }
  }

  return []
}

export function toCoursePayload(
  course: CourseRow,
  options: TransformerOptions = {},
): CoursePayload | CourseDetailPayload {
  const studentCount = normalizeNumber(options.studentCount ?? course.students ?? 0)
  const normalizedPrice = normalizeNumber(course.price)
  const fallbackRevenue = normalizeNumber(course.revenue)
  const computedRevenue = normalizedPrice * studentCount
  const revenue = Number.isFinite(computedRevenue) ? computedRevenue : fallbackRevenue
  let scheduledAt: string | null = null

  if (course.scheduledAt) {
    const parsed = course.scheduledAt instanceof Date ? course.scheduledAt : new Date(course.scheduledAt)
    scheduledAt = Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
  }

  const sections = (options.sections ?? [])
    .filter((section) => String(section.courseId) === String(course.id))
    .sort((a, b) => a.order - b.order)
    .map((section) => ({
      id: section.id,
      name: section.name,
      lessons: section.lessons,
      order: section.order,
    }))

  const base: CoursePayload = {
    id: String(course.id),
    slug: course.slug,
    title: course.title,
    category: course.category,
    categoryId: course.categoryId != null ? String(course.categoryId) : null,
    description: course.description,
    level: levelMap[course.level],
    students: studentCount,
    rating: Number(course.rating),
    // use an explicit color when provided, otherwise pick one deterministically from the palette
    color: pickCourseColor(course.color, course.slug ?? course.id),
    icon: course.icon,
    flyer: course.flyer ?? null,
    instructor: {
      id: course.instructorId != null ? String(course.instructorId) : "",
      name: course.instructorName ?? "",
      bio: course.instructorBio ?? "",
      experience: normalizeExperience(course.instructorExperience),
      photo: course.instructorPhoto ?? null,
    },
    price: normalizedPrice,
    duration: course.duration,
    scheduledAt,
    revenue,
    status: statusMap[course.status],
    createdAt: new Date(course.createdAt).toISOString(),
    sections,
  }

  if (options.certificates || options.enrollments) {
    const payload: CourseDetailPayload = {
      ...base,
      certificates: [],
      enrollments: [],
    }

    if (options.certificates) {
      payload.certificates = options.certificates
        .filter((certificate) => String(certificate.courseId) === String(course.id))
        .map((certificate) => ({
          id: certificate.id,
          studentName: certificate.studentName,
          dni: certificate.dni,
          courseName: certificate.courseName,
          completionDate: new Date(certificate.completionDate).toISOString(),
          certificateNumber: certificate.certificateNumber,
          status: certificate.status.toLowerCase(),
        }))
    }

    if (options.enrollments) {
      payload.enrollments = options.enrollments
        .filter((enrollment) => String(enrollment.courseId) === String(course.id))
        .map((enrollment) => ({
          id: String(enrollment.id),
          studentName: enrollment.studentName,
          email: enrollment.email,
          enrolledAt: new Date(enrollment.enrolledAt).toISOString(),
          progress: Number(enrollment.progress),
          dni: enrollment.dni,
          participantType: enrollment.participantType,
          origin: enrollment.origin,
          groupType: enrollment.groupType,
          paternalLastName: enrollment.paternalLastName,
          maternalLastName: enrollment.maternalLastName,
          firstNames: enrollment.firstNames,
          phone: enrollment.phone,
          hasPaid: Boolean(enrollment.hasPaid),
        }))

      payload.students = payload.enrollments.length
    }

    return payload
  }

  return base
}
