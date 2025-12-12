import { NextRequest, NextResponse } from "next/server"
import { query, queryOne, execute } from "@/lib/mysql"
import {
  toCoursePayload,
  type CourseRow,
  type SectionRow,
  type CertificateRow,
  type EnrollmentRow,
} from "@/lib/course-transformers"
import { deleteStoredFile, isBase64Image, saveBase64Image } from "@/lib/file-storage"
import { CourseUpdateSchema } from "../route"
import { parseJsonBody, handleRouteError, HttpError, slugify, buildSuccessResponse } from "@/lib/api-utils"

const DATETIME_WITH_SECONDS_REGEX = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/
const COURSE_FLYER_DIRECTORY = "flyers"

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

const sanitizeNumber = (value: number | undefined, fallback?: number) => {
  if (value === undefined) return fallback
  return Number.isFinite(value) ? value : fallback
}

interface RouteParams {
  params: Promise<{
    id: string
  }>
}

async function ensureCourse(id: string) {
  const course = await queryOne<CourseRow>(`${COURSE_SELECT} WHERE c.id = ?`, [id])
  if (!course) {
    throw new HttpError(404, "course_not_found")
  }
  return course
}

async function loadDetail(course: CourseRow) {
  const sections = await query<SectionRow>(
    "SELECT id, name, lessons, `order`, courseId FROM CourseSection WHERE courseId = ? ORDER BY `order`",
    [course.id],
  )

  const [certificates, enrollments] = await Promise.all([
    query<CertificateRow>(
      "SELECT id, studentName, dni, courseName, completionDate, certificateNumber, status, courseId, createdAt FROM Certificate WHERE courseId = ? ORDER BY createdAt DESC",
      [course.id],
    ),
    query<EnrollmentRow>(
      "SELECT id, studentName, email, enrolledAt, progress, courseId, createdAt, dni, participantType, origin, groupType, paternalLastName, maternalLastName, firstNames, phone, hasPaid FROM CourseEnrollment WHERE courseId = ? ORDER BY enrolledAt DESC",
      [course.id],
    ),
  ])

  return toCoursePayload(course, {
    sections,
    certificates,
    enrollments,
    studentCount: enrollments.length,
  })
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    const course = await ensureCourse(id)
    const payload = await loadDetail(course)
    return buildSuccessResponse({ course: payload })
  } catch (error) {
    return handleRouteError(error, "api/courses/:id#get")
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  let storedFlyerPath: string | null = null
  try {
    const currentCourse = await ensureCourse(id)
    const payload = await parseJsonBody(request, CourseUpdateSchema)
    const previousFlyerPath = currentCourse.flyer ?? null

    const updates: string[] = []
    const values: unknown[] = []
    let targetInstructorId =
      currentCourse.instructorId != null ? Number(currentCourse.instructorId) : null
    let shouldDeletePreviousFlyer = false

    if (payload.title !== undefined) {
      updates.push("title = ?")
      values.push(payload.title)
    }

    if (payload.slug !== undefined) {
      const newSlug = slugify(payload.slug)
      const conflict = await queryOne<{ id: number }>(
        "SELECT id FROM Course WHERE slug = ? AND id <> ?",
        [newSlug, id],
      )
      if (conflict) {
        throw new HttpError(409, "course_slug_exists")
      }
      updates.push("slug = ?")
      values.push(newSlug)
    }

    if (payload.category !== undefined) {
      updates.push("category = ?")
      values.push(payload.category)
    }

    if (payload.categoryId !== undefined) {
      updates.push("categoryId = ?")
      values.push(payload.categoryId ?? null)
    }

    if (payload.description !== undefined) {
      updates.push("description = ?")
      values.push(payload.description)
    }

    if (payload.level !== undefined) {
      updates.push("level = ?")
      values.push(payload.level)
    }

    if (payload.students !== undefined) {
      updates.push("students = ?")
      values.push(sanitizeNumber(payload.students, 0))
    }

    if (payload.rating !== undefined) {
      updates.push("rating = ?")
      values.push(sanitizeNumber(payload.rating, 0))
    }

    if (payload.color !== undefined) {
      updates.push("color = ?")
      values.push(payload.color)
    }

    if (payload.icon !== undefined) {
      updates.push("icon = ?")
      values.push(payload.icon)
    }

    if (payload.flyer !== undefined) {
      if (payload.flyer === null) {
        updates.push("flyer = NULL")
        if (previousFlyerPath) {
          shouldDeletePreviousFlyer = true
        }
      } else if (typeof payload.flyer === "string" && payload.flyer.length > 0) {
        if (isBase64Image(payload.flyer)) {
          const savedFlyer = await saveBase64Image({
            data: payload.flyer,
            directory: COURSE_FLYER_DIRECTORY,
            filename: payload.slug ?? payload.title ?? currentCourse.title,
          })
          storedFlyerPath = savedFlyer.relativePath
          updates.push("flyer = ?")
          values.push(savedFlyer.relativePath)
          if (previousFlyerPath && previousFlyerPath !== savedFlyer.relativePath) {
            shouldDeletePreviousFlyer = true
          }
        } else {
          updates.push("flyer = ?")
          values.push(payload.flyer)
          if (previousFlyerPath && previousFlyerPath !== payload.flyer) {
            shouldDeletePreviousFlyer = true
          }
        }
      } else {
        updates.push("flyer = NULL")
        if (previousFlyerPath) {
          shouldDeletePreviousFlyer = true
        }
      }
    }

    if (payload.instructorId !== undefined) {
      updates.push("instructorId = ?")
      values.push(payload.instructorId)
      targetInstructorId = payload.instructorId != null ? Number(payload.instructorId) : null
    }

    if (payload.price !== undefined) {
      updates.push("price = ?")
      values.push(sanitizeNumber(payload.price, 0))
    }

    if (payload.duration !== undefined) {
      updates.push("duration = ?")
      values.push(payload.duration)
    }

    if (payload.scheduledAt !== undefined) {
      updates.push("scheduledAt = ?")
      values.push(normalizeScheduledAtInput(payload.scheduledAt ?? null))
    }

    if (payload.status !== undefined) {
      updates.push("status = ?")
      values.push(payload.status)
    }

    if (payload.revenue !== undefined) {
      updates.push("revenue = ?")
      values.push(sanitizeNumber(payload.revenue, 0))
    }

    if (updates.length > 0) {
      values.push(id)
      await execute(`UPDATE Course SET ${updates.join(", ")} WHERE id = ?`, values)
    } else if (payload.instructor === undefined) {
      throw new HttpError(400, "no_fields_to_update")
    }

    if (payload.sections !== undefined) {
      await execute("DELETE FROM CourseSection WHERE courseId = ?", [id])

      if (payload.sections.length > 0) {
        await Promise.all(
          payload.sections.map((section, index) => {
            const rawOrder = section.order ?? index + 1
            const order = Math.max(1, Math.floor(sanitizeNumber(rawOrder, index + 1) ?? index + 1))
            const lessons = Math.max(0, Math.floor(sanitizeNumber(section.lessons, 0) ?? 0))
            return execute(
              "INSERT INTO CourseSection (name, lessons, `order`, courseId) VALUES (?, ?, ?, ?)",
              [section.name, lessons, order, id],
            )
          }),
        )
      }
    }

    if (payload.instructor) {
      if (targetInstructorId == null || Number.isNaN(targetInstructorId)) {
        throw new HttpError(400, "instructor_required")
      }

      const experienceJson = JSON.stringify(payload.instructor.experience ?? [])

      await execute(
        "UPDATE Instructor SET name = ?, bio = ?, experience = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
        [payload.instructor.name, payload.instructor.bio, experienceJson, targetInstructorId],
      )
    }

    const course = await ensureCourse(id)
    const payloadResponse = await loadDetail(course)

    if (shouldDeletePreviousFlyer && previousFlyerPath && previousFlyerPath.includes("/flyers/")) {
      await deleteStoredFile(previousFlyerPath).catch(() => undefined)
    }

    storedFlyerPath = null

    return buildSuccessResponse({ course: payloadResponse })
  } catch (error) {
    if (storedFlyerPath) {
      await deleteStoredFile(storedFlyerPath).catch(() => undefined)
    }
    return handleRouteError(error, "api/courses/:id#put")
  }
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    await ensureCourse(id)
    await execute("DELETE FROM Course WHERE id = ?", [id])
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    return handleRouteError(error, "api/courses/:id#delete")
  }
}
