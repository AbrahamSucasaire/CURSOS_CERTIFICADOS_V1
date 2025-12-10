import { NextRequest } from "next/server"
import { z } from "zod"
import { query, queryOne, execute, withTransaction, type DBConnection } from "@/lib/mysql"
import { toCoursePayload, type CourseRow, type SectionRow } from "@/lib/course-transformers"
import {
  parseJsonBody,
  handleRouteError,
  HttpError,
  slugify,
  buildSuccessResponse,
} from "@/lib/api-utils"
import { deleteStoredFile, isBase64Image, saveBase64Image } from "@/lib/file-storage"

const LEVEL_VALUES = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const
const STATUS_VALUES = ["ACTIVE", "DRAFT", "ARCHIVED"] as const
const INSTRUCTOR_PHOTO_DIRECTORY = "uploads/instructors"
const COURSE_FLYER_DIRECTORY = "flyers"
const DATETIME_WITH_SECONDS_REGEX = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/

const sanitizeNumber = (value: number | undefined, fallback = 0) => {
  if (value === undefined) {
    return fallback
  }
  if (!Number.isFinite(value)) {
    return fallback
  }
  return value
}

const normalizeScheduledAtInput = (value: string | Date | null | undefined) => {
  if (value == null) {
    return null
  }

  if (value instanceof Date) {
    return value.toISOString().slice(0, 19).replace("T", " ")
  }

  const trimmed = value.trim()
  if (!trimmed.length) {
    return null
  }

  const candidate = trimmed.replace("T", " ")

  if (DATETIME_WITH_SECONDS_REGEX.test(candidate)) {
    return candidate.length === 16 ? `${candidate}:00` : candidate
  }

  const normalized = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T")
  const parsed = new Date(normalized)

  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, "invalid_scheduled_at")
  }

  return parsed.toISOString().slice(0, 19).replace("T", " ")
}

const ExperienceInputSchema = z
  .union([
    z.array(z.string().trim().min(1)),
    z
      .string()
      .trim()
      .transform((value) => (value.length ? value.split("\n").map((item) => item.trim()).filter(Boolean) : [])),
  ])
  .transform((value) => (Array.isArray(value) ? value : []))

const InstructorInputSchema = z.object({
  name: z.string().trim().min(1, "instructor_name_required"),
  bio: z.string().trim().min(1, "instructor_bio_required"),
  experience: ExperienceInputSchema.default([]),
  photo: z
    .string()
    .transform((value) => value.trim())
    .optional(),
})

const SectionInputSchema = z.object({
  name: z.string().trim().min(1, "section_name_required"),
  lessons: z.number({ invalid_type_error: "lessons_must_be_number" }).int().min(0),
  order: z.number({ invalid_type_error: "order_must_be_number" }).int().min(1).optional(),
})

const CourseBaseSchema = z.object({
  title: z.string().trim().min(1, "title_required"),
  slug: z.string().trim().min(1).optional(),
  category: z.string().trim().min(1, "category_required"),
  categoryId: z
    .number({ invalid_type_error: "category_id_must_be_number" })
    .int()
    .positive()
    .nullable()
    .optional(),
  description: z.string().trim().min(1, "description_required"),
  level: z
    .string()
    .trim()
    .min(1, "level_required")
    .transform((value) => value.toUpperCase())
    .refine((value) => LEVEL_VALUES.includes(value as (typeof LEVEL_VALUES)[number]), "invalid_level"),
  students: z.number({ invalid_type_error: "students_must_be_number" }).int().min(0).optional(),
  rating: z.number({ invalid_type_error: "rating_must_be_number" }).min(0).max(5).optional(),
  color: z.string().trim().max(64).optional(),
  icon: z.string().trim().max(64).optional(),
  instructorId: z
    .number({ invalid_type_error: "instructor_id_must_be_number" })
    .int()
    .positive("instructor_id_must_be_positive")
    .optional(),
  instructor: InstructorInputSchema.optional(),
  sections: z.array(SectionInputSchema).optional(),
  price: z.number({ invalid_type_error: "price_must_be_number" }).min(0),
  duration: z.string().trim().min(1, "duration_required"),
  scheduledAt: z.union([z.date(), z.string().trim().min(1)]).optional().nullable(),
  status: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .refine((value) => STATUS_VALUES.includes(value as (typeof STATUS_VALUES)[number]), "invalid_status")
    .optional(),
  revenue: z.number({ invalid_type_error: "revenue_must_be_number" }).min(0).optional(),
  flyer: z
    .union([z.string(), z.null()])
    .optional()
    .transform((value) => {
      if (typeof value === "string") {
        const trimmed = value.trim()
        return trimmed.length > 0 ? trimmed : null
      }
      return value ?? null
    }),
})

const CourseCreateSchema = CourseBaseSchema.superRefine((data, ctx) => {
  if (!data.instructorId && !data.instructor) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["instructor"], message: "instructor_required" })
  }
})

const CourseUpdateSchema = CourseBaseSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "no_fields_to_update",
)

const COURSE_SELECT = `SELECT c.id,
              c.slug,
              c.title,
              COALESCE(cs.name, c.category) AS category,
              c.description,
              c.level,
              c.students,
              c.rating,
              c.color,
              c.icon,
              c.flyer,
              c.instructorId,
              i.name AS instructorName,
              i.bio AS instructorBio,
              i.experience AS instructorExperience,
              i.photo AS instructorPhoto,
              c.price,
              c.duration,
              c.scheduledAt,
              c.revenue,
              c.status,
              c.createdAt,
              cs.id AS categoryId
       FROM Course c
       LEFT JOIN CategorySummary cs ON cs.id = c.categoryId
       LEFT JOIN Instructor i ON i.id = c.instructorId`

const ORDERED_COURSE_SELECT = `${COURSE_SELECT}
       ORDER BY c.createdAt DESC`

const CATEGORY_SUMMARY_SELECT = "SELECT id, name, count FROM CategorySummary ORDER BY name"

async function generateUniqueSlug(initial: string, connection?: DBConnection) {
  const base = slugify(initial)
  let slug = base.length ? base : `curso-${Date.now()}`
  let attempt = 1

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const existing = await queryOne<{ id: number }>("SELECT id FROM Course WHERE slug = ?", [slug], connection)
    if (!existing) {
      return slug
    }
    slug = `${base}-${attempt}`
    attempt += 1
  }
}

async function fetchCourseById(id: string | number, connection?: DBConnection) {
  return queryOne<CourseRow>(`${COURSE_SELECT} WHERE c.id = ?`, [id], connection)
}

export async function GET() {
  try {
    const courses = await query<CourseRow>(ORDERED_COURSE_SELECT)

    const categories = await query<{ id: number; name: string; count: number }>(CATEGORY_SUMMARY_SELECT)

    let sections: SectionRow[] = []
    let studentCounts: Record<string, number> = {}

    if (courses.length > 0) {
      const ids = courses.map((course) => course.id)
      const placeholders = ids.map(() => "?").join(", ")

      const [sectionRows, enrollmentCountRows] = await Promise.all([
        query<SectionRow>(
          `SELECT id, name, lessons, \`order\`, courseId FROM CourseSection WHERE courseId IN (${placeholders}) ORDER BY courseId, \`order\``,
          ids,
        ),
        query<{ courseId: CourseRow["id"]; total: number }>(
          `SELECT courseId, COUNT(*) AS total FROM CourseEnrollment WHERE courseId IN (${placeholders}) GROUP BY courseId`,
          ids,
        ),
      ])

      sections = sectionRows
      studentCounts = enrollmentCountRows.reduce<Record<string, number>>((acc, row) => {
        acc[String(row.courseId)] = Number(row.total)
        return acc
      }, {})
    }

    const payload = courses.map((course) =>
      toCoursePayload(course, {
        sections,
        studentCount: studentCounts[String(course.id)] ?? 0,
      }),
    )

    return buildSuccessResponse({ courses: payload, categories })
  } catch (error) {
    return handleRouteError(error, "api/courses#get")
  }
}

export async function POST(request: NextRequest) {
  let storedInstructorPhotoPath: string | null = null
  let storedCourseFlyerPath: string | null = null
  try {
    const payload = await parseJsonBody(request, CourseCreateSchema)
    const coursePayload = await withTransaction(async (connection) => {
      const sectionsInput = payload.sections ?? []

      let instructorId = payload.instructorId ?? null
      let courseFlyerValue: string | null = null

      if (instructorId != null) {
        const instructorExists = await queryOne<{ id: number }>(
          "SELECT id FROM Instructor WHERE id = ?",
          [instructorId],
          connection,
        )

        if (!instructorExists) {
          throw new HttpError(404, "instructor_not_found")
        }
      } else if (payload.instructor) {
        const experienceJson = JSON.stringify(payload.instructor.experience ?? [])
        let instructorPhotoValue: string | null = null

        if (payload.instructor.photo && isBase64Image(payload.instructor.photo)) {
          const saved = await saveBase64Image({
            data: payload.instructor.photo,
            directory: INSTRUCTOR_PHOTO_DIRECTORY,
            filename: payload.instructor.name,
          })
          storedInstructorPhotoPath = saved.relativePath
          instructorPhotoValue = saved.relativePath
        } else if (payload.instructor.photo && payload.instructor.photo.length) {
          instructorPhotoValue = payload.instructor.photo
        }

        const instructorResult = await execute(
          "INSERT INTO Instructor (name, bio, experience, photo) VALUES (?, ?, ?, ?)",
          [
            payload.instructor.name,
            payload.instructor.bio,
            experienceJson,
            instructorPhotoValue,
          ],
          connection,
        )
        instructorId = instructorResult.insertId
      } else {
        throw new HttpError(400, "instructor_required")
      }

      if (typeof payload.flyer === "string" && payload.flyer.length > 0) {
        if (isBase64Image(payload.flyer)) {
          const savedFlyer = await saveBase64Image({
            data: payload.flyer,
            directory: COURSE_FLYER_DIRECTORY,
            filename: payload.slug ?? payload.title,
          })
          storedCourseFlyerPath = savedFlyer.relativePath
          courseFlyerValue = savedFlyer.relativePath
        } else {
          courseFlyerValue = payload.flyer
        }
      }

      const slug = payload.slug ? slugify(payload.slug) : await generateUniqueSlug(payload.title, connection)

      const students = sanitizeNumber(payload.students, 0)
      const price = sanitizeNumber(payload.price, 0)
      const rating = sanitizeNumber(payload.rating, 0)
      const revenue = sanitizeNumber(payload.revenue, Number((price * students).toFixed(2)))
      const scheduledAt = normalizeScheduledAtInput(payload.scheduledAt ?? null)

      const courseResult = await execute(
        `INSERT INTO Course (slug, title, category, categoryId, description, level, students, rating, color, icon, flyer, instructorId, price, duration, scheduledAt, revenue, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          slug,
          payload.title,
          payload.category,
          payload.categoryId ?? null,
          payload.description,
          payload.level,
          students,
          rating,
          payload.color ?? "#2563eb",
          payload.icon ?? "book-open",
          courseFlyerValue,
          instructorId,
          price,
          payload.duration,
          scheduledAt,
          revenue,
          payload.status ?? "DRAFT",
        ],
        connection,
      )

      if (sectionsInput.length > 0) {
        await Promise.all(
          sectionsInput.map((section, index) => {
            const order = section.order ?? index + 1
            return execute(
              "INSERT INTO CourseSection (name, lessons, `order`, courseId) VALUES (?, ?, ?, ?)",
              [section.name, section.lessons, order, courseResult.insertId],
              connection,
            )
          }),
        )
      }

      const course = await fetchCourseById(courseResult.insertId, connection)

      if (!course) {
        throw new HttpError(500, "created_course_not_found")
      }

      const sectionRows = await query<SectionRow>(
        "SELECT id, name, lessons, `order`, courseId FROM CourseSection WHERE courseId = ? ORDER BY `order`",
        [course.id],
        connection,
      )

      return toCoursePayload(course, {
        sections: sectionRows,
        studentCount: students,
      })
    })
    storedInstructorPhotoPath = null
    storedCourseFlyerPath = null

    return buildSuccessResponse({ course: coursePayload }, 201)
  } catch (error: any) {
    if (storedInstructorPhotoPath) {
      await deleteStoredFile(storedInstructorPhotoPath).catch(() => undefined)
    }
    if (storedCourseFlyerPath) {
      await deleteStoredFile(storedCourseFlyerPath).catch(() => undefined)
    }
    if (error?.code === "ER_DUP_ENTRY") {
      return handleRouteError(new HttpError(409, "course_slug_exists"), "api/courses#post")
    }

    return handleRouteError(error, "api/courses#post")
  }
}

export async function PUT(request: NextRequest) {
  return handleRouteError(new HttpError(405, "method_not_allowed"), "api/courses#put_root")
}

export async function DELETE() {
  return handleRouteError(new HttpError(405, "method_not_allowed"), "api/courses#delete_root")
}

export { CourseUpdateSchema }
