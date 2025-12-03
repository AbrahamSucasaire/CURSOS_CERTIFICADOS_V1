import { NextRequest } from "next/server"
import { z } from "zod"
import { query, queryOne, execute } from "@/lib/mysql"
import { parseJsonBody, handleRouteError, buildSuccessResponse, HttpError } from "@/lib/api-utils"

const EnrollmentCreateSchema = z.object({
  courseId: z.number({ invalid_type_error: "course_id_must_be_number" }).int().positive(),
  studentName: z.string().trim().min(1, "student_name_required"),
  email: z.string().trim().email("invalid_email"),
  enrolledAt: z.string().trim().min(8, "enrolled_at_required"),
  progress: z.number({ invalid_type_error: "progress_must_be_number" }).int().min(0).max(100).default(0),
})

const EnrollmentUpdateSchema = EnrollmentCreateSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "no_fields_to_update",
)

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const courseId = searchParams.get("courseId")

    const enrollments = courseId
      ? await query(
          "SELECT id, courseId, studentName, email, enrolledAt, progress, createdAt, updatedAt FROM CourseEnrollment WHERE courseId = ? ORDER BY enrolledAt DESC",
          [courseId],
        )
      : await query(
          "SELECT id, courseId, studentName, email, enrolledAt, progress, createdAt, updatedAt FROM CourseEnrollment ORDER BY createdAt DESC",
        )

    return buildSuccessResponse({ enrollments })
  } catch (error) {
    return handleRouteError(error, "api/enrollments#get")
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = await parseJsonBody(request, EnrollmentCreateSchema)

    const courseExists = await queryOne("SELECT id FROM Course WHERE id = ?", [payload.courseId])
    if (!courseExists) {
      throw new HttpError(404, "course_not_found")
    }

    const result = await execute(
      "INSERT INTO CourseEnrollment (courseId, studentName, email, enrolledAt, progress) VALUES (?, ?, ?, ?, ?)",
      [payload.courseId, payload.studentName, payload.email, payload.enrolledAt, payload.progress ?? 0],
    )

    const enrollment = await queryOne(
      "SELECT id, courseId, studentName, email, enrolledAt, progress, createdAt, updatedAt FROM CourseEnrollment WHERE id = ?",
      [result.insertId],
    )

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
