import { NextRequest, NextResponse } from "next/server"
import { queryOne, execute } from "@/lib/mysql"
import { parseJsonBody, handleRouteError, HttpError, buildSuccessResponse } from "@/lib/api-utils"
import { EnrollmentUpdateSchema } from "../route"

interface RouteParams {
  params: Promise<{ id: string }>
}

async function ensureEnrollment(id: string) {
  const enrollment = await queryOne(
    "SELECT id, courseId, studentName, email, enrolledAt, progress, createdAt, updatedAt FROM CourseEnrollment WHERE id = ?",
    [id],
  )

  if (!enrollment) {
    throw new HttpError(404, "enrollment_not_found")
  }

  return enrollment
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    const enrollment = await ensureEnrollment(id)
    return buildSuccessResponse({ enrollment })
  } catch (error) {
    return handleRouteError(error, "api/enrollments/:id#get")
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    const current = await ensureEnrollment(id)
    const payload = await parseJsonBody(request, EnrollmentUpdateSchema)

    if (payload.courseId !== undefined && payload.courseId !== current.courseId) {
      const courseExists = await queryOne("SELECT id FROM Course WHERE id = ?", [payload.courseId])
      if (!courseExists) {
        throw new HttpError(404, "course_not_found")
      }
    }

    const updates: string[] = []
    const values: unknown[] = []

    if (payload.courseId !== undefined) {
      updates.push("courseId = ?")
      values.push(payload.courseId)
    }

    if (payload.studentName !== undefined) {
      updates.push("studentName = ?")
      values.push(payload.studentName)
    }

    if (payload.email !== undefined) {
      updates.push("email = ?")
      values.push(payload.email)
    }

    if (payload.enrolledAt !== undefined) {
      updates.push("enrolledAt = ?")
      values.push(payload.enrolledAt)
    }

    if (payload.progress !== undefined) {
      updates.push("progress = ?")
      values.push(payload.progress)
    }

    if (updates.length === 0) {
      throw new HttpError(400, "no_fields_to_update")
    }

    values.push(id)

    await execute(`UPDATE CourseEnrollment SET ${updates.join(", ")} WHERE id = ?`, values)

    const enrollment = await ensureEnrollment(id)
    return buildSuccessResponse({ enrollment })
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      return handleRouteError(new HttpError(409, "enrollment_exists"), "api/enrollments/:id#put")
    }
    return handleRouteError(error, "api/enrollments/:id#put")
  }
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    await ensureEnrollment(id)
    await execute("DELETE FROM CourseEnrollment WHERE id = ?", [id])
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    return handleRouteError(error, "api/enrollments/:id#delete")
  }
}
