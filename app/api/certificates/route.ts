import { randomUUID } from "crypto"
import { NextRequest } from "next/server"
import { z } from "zod"
import { query, queryOne, execute } from "@/lib/mysql"
import { parseJsonBody, handleRouteError, buildSuccessResponse, HttpError } from "@/lib/api-utils"

const STATUS_VALUES = ["VERIFIED", "PENDING", "INVALID"] as const
const ROLE_VALUES = ["ASSISTANT", "SPEAKER"] as const
const MAX_CERT_NUMBER_LENGTH = 64

const CertificateCreateSchema = z.object({
  id: z.string().uuid().optional(),
  studentName: z.string().trim().min(1, "student_name_required"),
  dni: z.string().trim().min(6, "dni_required"),
  courseName: z.string().trim().min(1, "course_name_required"),
  completionDate: z.string().trim().min(4, "completion_date_required"),
  certificateNumber: z.string().trim().min(4, "certificate_number_required"),
  status: z
    .string()
    .trim()
    .default("PENDING")
    .transform((value) => value.toUpperCase())
    .refine((value) => STATUS_VALUES.includes(value as (typeof STATUS_VALUES)[number]), "invalid_status"),
  role: z
    .string()
    .trim()
    .default("ASSISTANT")
    .transform((value) => value.toUpperCase())
    .refine((value) => ROLE_VALUES.includes(value as (typeof ROLE_VALUES)[number]), "invalid_role"),
  templateConfig: z.record(z.any()).optional(),
  courseId: z.number({ invalid_type_error: "course_id_must_be_number" }).int().positive(),
})

const CertificateUpdateSchema = CertificateCreateSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "no_fields_to_update",
)

function normalizeCertificate(row: any) {
  const templateConfig = typeof row.templateConfig === "string" ? JSON.parse(row.templateConfig) : row.templateConfig
  return {
    ...row,
    role: row.role ?? "ASSISTANT",
    templateConfig: templateConfig ?? null,
    completionDate: new Date(row.completionDate).toISOString(),
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const dni = searchParams.get("dni")?.trim()
    const courseId = searchParams.get("courseId")?.trim()

    if (dni) {
      const params: unknown[] = [dni]
      let where = "dni = ?"
      if (courseId) {
        where = `${where} AND courseId = ?`
        params.push(courseId)
      }

      const certificate = await queryOne(
        `SELECT id, studentName, dni, courseName, completionDate, certificateNumber, status, role, templateConfig, courseId, createdAt, updatedAt FROM Certificate WHERE ${where}`,
        params,
      )

      if (!certificate) {
        return buildSuccessResponse({ certificate: null })
      }

      return buildSuccessResponse({
        certificate: normalizeCertificate(certificate),
      })
    }

    const LIMIT = 1000
    const certificates = courseId
      ? await query(
          "SELECT id, studentName, dni, courseName, completionDate, certificateNumber, status, role, templateConfig, courseId, createdAt, updatedAt FROM Certificate WHERE courseId = ? ORDER BY id DESC LIMIT ?",
          [courseId, LIMIT],
        )
      : await query(
          "SELECT id, studentName, dni, courseName, completionDate, certificateNumber, status, role, templateConfig, courseId, createdAt, updatedAt FROM Certificate ORDER BY id DESC LIMIT ?",
          [LIMIT],
        )

    return buildSuccessResponse({ certificates: certificates.map(normalizeCertificate) })
  } catch (error) {
    return handleRouteError(error, "api/certificates#get")
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = await parseJsonBody(request, CertificateCreateSchema)

    const courseExists = await queryOne("SELECT id FROM Course WHERE id = ?", [payload.courseId])
    if (!courseExists) {
      throw new HttpError(404, "course_not_found")
    }

    const role = payload.role as (typeof ROLE_VALUES)[number]
    const template = await queryOne(
      "SELECT backgroundUrl, fontFamily, textColor, accentColor, config FROM CertificateTemplate WHERE courseId = ? AND role = ?",
      [payload.courseId, role],
    )

    let parsedTemplateConfig: Record<string, unknown> | null = null
    if (template) {
      let configObject: any = null
      if (typeof template.config === "string") {
        try {
          configObject = JSON.parse(template.config)
        } catch (err) {
          console.error("[api/certificates#post] Failed to parse template.config", err)
          configObject = null
        }
      } else if (template.config && typeof template.config === "object") {
        configObject = template.config
      }

      parsedTemplateConfig = {
        backgroundUrl: template.backgroundUrl,
        fontFamily: template.fontFamily,
        textColor: template.textColor,
        accentColor: template.accentColor,
        ...(configObject || {}),
      }
    }

    const templateConfig = payload.templateConfig ?? parsedTemplateConfig
    const certificateId = payload.id ?? randomUUID()
    let certificateNumber = payload.certificateNumber
    if (certificateNumber.length > MAX_CERT_NUMBER_LENGTH) {
      const fallback = `${payload.courseId}-${payload.dni}-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`
      certificateNumber = fallback.slice(0, MAX_CERT_NUMBER_LENGTH)
    }

    await execute(
      "INSERT INTO Certificate (id, studentName, dni, courseName, completionDate, certificateNumber, status, role, templateConfig, courseId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [
        certificateId,
        payload.studentName,
        payload.dni,
        payload.courseName,
        payload.completionDate,
        certificateNumber,
        payload.status ?? "PENDING",
        role,
        templateConfig ? JSON.stringify(templateConfig) : null,
        payload.courseId,
      ],
    )

    const certificate = await queryOne(
      "SELECT id, studentName, dni, courseName, completionDate, certificateNumber, status, role, templateConfig, courseId, createdAt, updatedAt FROM Certificate WHERE id = ?",
      [certificateId],
    )

    return buildSuccessResponse({ certificate: certificate ? normalizeCertificate(certificate) : null }, 201)
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      return handleRouteError(new HttpError(409, "certificate_exists"), "api/certificates#post")
    }
    return handleRouteError(error, "api/certificates#post")
  }
}

export async function PUT(request: NextRequest) {
  return handleRouteError(new HttpError(405, "method_not_allowed"), "api/certificates#put_root")
}

export async function DELETE() {
  return handleRouteError(new HttpError(405, "method_not_allowed"), "api/certificates#delete_root")
}

export { CertificateUpdateSchema }
