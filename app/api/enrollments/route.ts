import { NextRequest } from "next/server"
import { z } from "zod"
import { query, queryOne, execute } from "@/lib/mysql"
import { parseJsonBody, handleRouteError, buildSuccessResponse, HttpError } from "@/lib/api-utils"
import { verifyCaptchaResponse } from "@/lib/captcha"

const PARTICIPANT_TYPES = [
  "ALUMNO DE PREGRADO",
  "ALUMNO EGRESADO",
  "ALUMNO DE MAESTRIA",
  "ALUMNO DE DOCTORADO",
  "DOCENTE NOMBRADO",
  "DOCENTE CONTRATADO",
  "PERSONAL ADMINISTRATIVO",
  "EXTERNO",
] as const

const ORIGIN_OPTIONS = ["JULIACA", "PUNO", "LIMA", "CUZCO", "TACNA", "AREQUIPA", "OTROS"] as const

const GROUP_OPTIONS = ["ESTUDIANTES", "DOCENTES", "PROFESIONALES"] as const

const EnrollmentCoreSchema = z.object({
  courseId: z.number({ invalid_type_error: "course_id_must_be_number" }).int().positive(),
  dni: z.string().trim().min(6, "dni_required").max(32, "dni_too_long"),
  participantType: z.enum(PARTICIPANT_TYPES, { required_error: "participant_type_required" }),
  origin: z.enum(ORIGIN_OPTIONS, { required_error: "origin_required" }),
  groupType: z.enum(GROUP_OPTIONS, { required_error: "group_required" }),
  paternalLastName: z.string().trim().min(1, "paternal_last_name_required").max(128, "paternal_last_name_long"),
  maternalLastName: z.string().trim().min(1, "maternal_last_name_required").max(128, "maternal_last_name_long"),
  firstNames: z.string().trim().min(1, "first_names_required").max(128, "first_names_long"),
  email: z.string().trim().email("invalid_email").max(191, "email_too_long"),
  phone: z.string().trim().min(6, "phone_required").max(32, "phone_too_long"),
  enrolledAt: z.string().trim().min(8, "enrolled_at_required").max(32, "enrolled_at_long").optional(),
  progress: z
    .number({ invalid_type_error: "progress_must_be_number" })
    .int()
    .min(0, "progress_min")
    .max(100, "progress_max")
    .optional(),
  hasPaid: z.boolean().optional(),
})

const EnrollmentCreateSchema = EnrollmentCoreSchema.extend({
  captcha: z.object({
    value: z.string().trim().min(4, "captcha_required").max(6, "captcha_too_long"),
    token: z.string().trim().min(16, "captcha_token_required").max(256, "captcha_token_too_long"),
  }),
})

const EnrollmentUpdateSchema = EnrollmentCoreSchema.partial().superRefine((value, ctx) => {
  if (Object.keys(value).length === 0) {
    ctx.addIssue({ code: "custom", message: "no_fields_to_update" })
  }
})

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const courseId = searchParams.get("courseId")
    const dni = searchParams.get("dni")?.trim()

    const baseSelect =
      "SELECT id, courseId, studentName, email, enrolledAt, progress, createdAt, updatedAt, dni, participantType, origin, groupType, paternalLastName, maternalLastName, firstNames, phone, hasPaid FROM CourseEnrollment"

    let enrollments

    if (dni && courseId) {
      enrollments = await query(
        `${baseSelect} WHERE courseId = ? AND dni = ? ORDER BY createdAt DESC`,
        [courseId, dni],
      )
    } else if (dni) {
      enrollments = await query(`${baseSelect} WHERE dni = ? ORDER BY createdAt DESC`, [dni])
    } else if (courseId) {
      enrollments = await query(`${baseSelect} WHERE courseId = ? ORDER BY createdAt DESC`, [courseId])
    } else {
      enrollments = await query(`${baseSelect} ORDER BY createdAt DESC`)
    }

    return buildSuccessResponse({ enrollments })
  } catch (error) {
    return handleRouteError(error, "api/enrollments#get")
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = await parseJsonBody(request, EnrollmentCreateSchema)
    const { captcha, progress, enrolledAt, hasPaid, ...data } = payload

    const captchaSecret = process.env.CAPTCHA_SECRET

    if (!captcha || !captcha.token || !captcha.value) {
      throw new HttpError(400, "captcha_required")
    }

    if (!captchaSecret) {
      console.error("[api/enrollments#post] CAPTCHA_SECRET is not configured")
      throw new HttpError(500, "captcha_unavailable")
    }

    const isCaptchaValid = verifyCaptchaResponse(captchaSecret, captcha.token, captcha.value)

    if (!isCaptchaValid) {
      throw new HttpError(400, "captcha_invalid")
    }

    const courseExists = await queryOne("SELECT id FROM Course WHERE id = ?", [data.courseId])
    if (!courseExists) {
      throw new HttpError(404, "course_not_found")
    }

    const enrollmentConflict = await queryOne(
      "SELECT id FROM CourseEnrollment WHERE courseId = ? AND dni = ?",
      [data.courseId, data.dni],
    )

    if (enrollmentConflict) {
      throw new HttpError(409, "enrollment_exists")
    }

    const parsedEnrolledAt = (() => {
      if (!enrolledAt) {
        return new Date().toISOString().slice(0, 10)
      }

      const normalized = enrolledAt.includes("T") ? enrolledAt : `${enrolledAt}T00:00:00`
      const date = new Date(normalized)
      if (Number.isNaN(date.getTime())) {
        throw new HttpError(400, "invalid_enrolled_at")
      }
      return date.toISOString().slice(0, 10)
    })()

    const normalizedProgress = progress ?? 0
    const normalizedHasPaid = hasPaid === true
    const studentName = `${data.firstNames} ${data.paternalLastName} ${data.maternalLastName}`
      .replace(/\s+/g, " ")
      .trim()

    const result = await execute(
      "INSERT INTO CourseEnrollment (courseId, studentName, email, enrolledAt, progress, dni, participantType, origin, groupType, paternalLastName, maternalLastName, firstNames, phone, hasPaid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [
        data.courseId,
        studentName,
        data.email,
        parsedEnrolledAt,
        normalizedProgress,
        data.dni,
        data.participantType,
        data.origin,
        data.groupType,
        data.paternalLastName,
        data.maternalLastName,
        data.firstNames,
        data.phone,
        normalizedHasPaid ? 1 : 0,
      ],
    )

    const enrollment = await queryOne(
      "SELECT id, courseId, studentName, email, enrolledAt, progress, createdAt, updatedAt, dni, participantType, origin, groupType, paternalLastName, maternalLastName, firstNames, phone, hasPaid FROM CourseEnrollment WHERE id = ?",
      [result.insertId],
    )

    await execute("UPDATE Course SET students = COALESCE(students, 0) + 1 WHERE id = ?", [data.courseId])

    return buildSuccessResponse({ enrollment }, 201)
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      return handleRouteError(new HttpError(409, "enrollment_exists"), "api/enrollments#post")
    }
    return handleRouteError(error, "api/enrollments#post")
  }
}

export async function PUT(request: NextRequest) {
  return handleRouteError(new HttpError(405, "method_not_allowed"), "api/enrollments#put_root")
}

export async function DELETE() {
  return handleRouteError(new HttpError(405, "method_not_allowed"), "api/enrollments#delete_root")
}

export { EnrollmentUpdateSchema }
