import { NextRequest, NextResponse } from "next/server"
import { queryOne, execute } from "@/lib/mysql"
import { parseJsonBody, handleRouteError, HttpError, buildSuccessResponse } from "@/lib/api-utils"
import { CertificateUpdateSchema } from "../route"

interface RouteParams {
  params: Promise<{ id: string }>
}

async function ensureCertificate(id: string) {
  const certificate = await queryOne(
    "SELECT id, studentName, dni, courseName, completionDate, certificateNumber, status, role, templateConfig, courseId, createdAt, updatedAt FROM Certificate WHERE id = ?",
    [id],
  )

  if (!certificate) {
    throw new HttpError(404, "certificate_not_found")
  }

  return certificate
}

function normalizeCertificate(row: any) {
  const templateConfig = typeof row.templateConfig === "string" ? JSON.parse(row.templateConfig) : row.templateConfig
  return {
    ...row,
    role: row.role ?? "ASSISTANT",
    templateConfig: templateConfig ?? null,
    completionDate: new Date(row.completionDate).toISOString(),
  }
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    const certificate = await ensureCertificate(id)
    return buildSuccessResponse({ certificate: normalizeCertificate(certificate) })
  } catch (error) {
    return handleRouteError(error, "api/certificates/:id#get")
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    const current = await ensureCertificate(id)
    const payload = await parseJsonBody(request, CertificateUpdateSchema)

    if (payload.courseId !== undefined && payload.courseId !== current.courseId) {
      const courseExists = await queryOne("SELECT id FROM Course WHERE id = ?", [payload.courseId])
      if (!courseExists) {
        throw new HttpError(404, "course_not_found")
      }
    }

    const updates: string[] = []
    const values: unknown[] = []

    if (payload.studentName !== undefined) {
      updates.push("studentName = ?")
      values.push(payload.studentName)
    }

    if (payload.dni !== undefined) {
      updates.push("dni = ?")
      values.push(payload.dni)
    }

    if (payload.courseName !== undefined) {
      updates.push("courseName = ?")
      values.push(payload.courseName)
    }

    if (payload.completionDate !== undefined) {
      updates.push("completionDate = ?")
      values.push(payload.completionDate)
    }

    if (payload.certificateNumber !== undefined) {
      updates.push("certificateNumber = ?")
      values.push(payload.certificateNumber)
    }

    if (payload.status !== undefined) {
      updates.push("status = ?")
      values.push(payload.status)
    }

    if (payload.role !== undefined) {
      updates.push("role = ?")
      values.push(payload.role)
    }

    if (payload.templateConfig !== undefined) {
      updates.push("templateConfig = ?")
      values.push(payload.templateConfig ? JSON.stringify(payload.templateConfig) : null)
    }

    if (payload.courseId !== undefined) {
      updates.push("courseId = ?")
      values.push(payload.courseId)
    }

    if (updates.length === 0) {
      throw new HttpError(400, "no_fields_to_update")
    }

    values.push(id)

    await execute(`UPDATE Certificate SET ${updates.join(", ")} WHERE id = ?`, values)

    const certificate = await ensureCertificate(id)
    return buildSuccessResponse({ certificate: normalizeCertificate(certificate) })
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      return handleRouteError(new HttpError(409, "certificate_exists"), "api/certificates/:id#put")
    }
    return handleRouteError(error, "api/certificates/:id#put")
  }
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    await ensureCertificate(id)
    await execute("DELETE FROM Certificate WHERE id = ?", [id])
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    return handleRouteError(error, "api/certificates/:id#delete")
  }
}
