import { NextRequest, NextResponse } from "next/server"
import { queryOne, execute } from "@/lib/mysql"
import { parseJsonBody, handleRouteError, HttpError, buildSuccessResponse } from "@/lib/api-utils"
import { EnrollmentUpdateSchema } from "../route"

interface RouteParams {
  params: Promise<{ id: string }>
}

async function ensureEnrollment(id: string) {
  const enrollment = await queryOne(
    "SELECT id, courseId, studentName, email, enrolledAt, progress, createdAt, updatedAt, dni, participantType, origin, groupType, paternalLastName, maternalLastName, firstNames, phone, hasPaid FROM CourseEnrollment WHERE id = ?",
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

    const targetCourseId = payload.courseId ?? current.courseId
    const targetDni = payload.dni ?? current.dni

    if (payload.courseId !== undefined || payload.dni !== undefined) {
      const conflict = await queryOne(
        "SELECT id FROM CourseEnrollment WHERE courseId = ? AND dni = ? AND id <> ?",
        [targetCourseId, targetDni, id],
      )

      if (conflict) {
        throw new HttpError(409, "enrollment_exists")
      }
    }

    const updates: string[] = []
    const values: unknown[] = []

    if (payload.courseId !== undefined) {
      updates.push("courseId = ?")
      values.push(payload.courseId)
    }

    if (payload.dni !== undefined) {
      updates.push("dni = ?")
      values.push(payload.dni)
    }

    if (payload.participantType !== undefined) {
      updates.push("participantType = ?")
      values.push(payload.participantType)
    }

    if (payload.origin !== undefined) {
      updates.push("origin = ?")
      values.push(payload.origin)
    }

    if (payload.groupType !== undefined) {
      updates.push("groupType = ?")
      values.push(payload.groupType)
    }

    const nextFirstNames = payload.firstNames ?? current.firstNames
    const nextPaternal = payload.paternalLastName ?? current.paternalLastName
    const nextMaternal = payload.maternalLastName ?? current.maternalLastName
    const namesChanged =
      payload.firstNames !== undefined ||
      payload.paternalLastName !== undefined ||
      payload.maternalLastName !== undefined

    if (payload.firstNames !== undefined) {
      updates.push("firstNames = ?")
      values.push(payload.firstNames)
    }

    if (payload.paternalLastName !== undefined) {
      updates.push("paternalLastName = ?")
      values.push(payload.paternalLastName)
    }

    if (payload.maternalLastName !== undefined) {
      updates.push("maternalLastName = ?")
      values.push(payload.maternalLastName)
    }

    if (namesChanged) {
      const fullName = `${nextFirstNames} ${nextPaternal} ${nextMaternal}`.replace(/\s+/g, " ").trim()
      updates.push("studentName = ?")
      values.push(fullName)
    }

    if (payload.email !== undefined) {
      updates.push("email = ?")
      values.push(payload.email)
    }

    if (payload.phone !== undefined) {
      updates.push("phone = ?")
      values.push(payload.phone)
    }

    if (payload.hasPaid !== undefined) {
      updates.push("hasPaid = ?")
      values.push(payload.hasPaid ? 1 : 0)
    }

    if (payload.enrolledAt !== undefined) {
      const normalized = payload.enrolledAt.includes("T")
        ? payload.enrolledAt
        : `${payload.enrolledAt}T00:00:00`
      const parsed = new Date(normalized)
      if (Number.isNaN(parsed.getTime())) {
        throw new HttpError(400, "invalid_enrolled_at")
      }
      updates.push("enrolledAt = ?")
      values.push(parsed.toISOString().slice(0, 10))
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
    const enrollment = await ensureEnrollment(id)
    await execute("DELETE FROM CourseEnrollment WHERE id = ?", [id])
    await execute(
      "UPDATE Course SET students = CASE WHEN students > 0 THEN students - 1 ELSE 0 END WHERE id = ?",
      [enrollment.courseId],
    )
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    return handleRouteError(error, "api/enrollments/:id#delete")
  }
}
