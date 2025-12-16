import { randomUUID } from "crypto"
import { NextRequest } from "next/server"
import { z } from "zod"
import { query, queryOne, execute } from "@/lib/mysql"
import { parseJsonBody, handleRouteError, buildSuccessResponse, HttpError } from "@/lib/api-utils"
import { verifyCaptchaResponse } from "@/lib/captcha"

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
    role: row.role ? String(row.role).toUpperCase() : "ASSISTANT",
    templateConfig: templateConfig ?? null,
    completionDate: new Date(row.completionDate).toISOString(),
  }
}

const isEmptyTemplate = (tpl: any) => {
  if (!tpl) return true
  if (typeof tpl !== "object") return false
  return Object.keys(tpl).length === 0
}

const needsTemplateHydration = (tpl: any) => {
  if (isEmptyTemplate(tpl)) return true
  if (typeof tpl !== "object") return false
  // If no background provided, hydrate to pull defaults (matches admin rendering)
  if (!tpl.backgroundUrl && !tpl.backgroundImage) return true
  return false
}

async function hydrateTemplateConfigs(certificates: any[]) {
  if (!certificates.length) return certificates

  const needsTemplate = certificates.filter((c) => c.courseId && needsTemplateHydration(c.templateConfig))
  if (!needsTemplate.length) return certificates

  const uniqueKeys = Array.from(
    new Set(needsTemplate.map((c) => `${c.courseId}::${(c.role || "ASSISTANT").toUpperCase()}`)),
  )

  const templateMap = new Map<string, any>()
  await Promise.all(
    uniqueKeys.map(async (key) => {
      const [courseId, role] = key.split("::")
      const tpl = await queryOne(
        "SELECT backgroundUrl, fontFamily, textColor, accentColor, config FROM CertificateTemplate WHERE courseId = ? AND role = ?",
        [courseId, role],
      )
      if (tpl) {
        let configObject: any = null
        if (typeof tpl.config === "string") {
          try {
            configObject = JSON.parse(tpl.config)
          } catch (err) {
            console.error("[api/certificates#get] Failed to parse template.config", err)
          }
        } else if (tpl.config && typeof tpl.config === "object") {
          configObject = tpl.config
        }

        templateMap.set(key, {
          backgroundUrl: tpl.backgroundUrl,
          fontFamily: tpl.fontFamily,
          textColor: tpl.textColor,
          accentColor: tpl.accentColor,
          ...(configObject || {}),
        })
      }
    }),
  )

  for (const cert of certificates) {
    if (!cert.templateConfig && cert.courseId) {
      const roleKey = (cert.role || "ASSISTANT").toUpperCase()
      const key = `${cert.courseId}::${roleKey}`
      const tpl = templateMap.get(key)
      if (tpl) {
        cert.templateConfig = tpl
      }
    }
  }

  return certificates
}

function withAbsoluteTemplate(certificates: any[], origin: string) {
  const absolutize = (url?: string | null) => {
    if (!url) return url
    // Do not prefix data URLs; keep them as-is
    if (url.startsWith("http") || url.startsWith("data:")) return url
    return `${origin}${url.startsWith("/") ? url : `/${url}`}`
  }

  return certificates.map((cert) => {
    if (cert?.templateConfig && typeof cert.templateConfig === "object") {
      const tc = cert.templateConfig
      const bg = absolutize(tc.backgroundImage ?? tc.backgroundUrl)
      cert.templateConfig = {
        ...tc,
        backgroundImage: bg ?? tc.backgroundImage ?? tc.backgroundUrl ?? null,
        backgroundUrl: bg ?? tc.backgroundUrl ?? tc.backgroundImage ?? null,
      }
    }
    return cert
  })
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const dniRaw = searchParams.get("dni")?.trim()
    const dni = dniRaw ? dniRaw.replace(/\D/g, "") : undefined
    const courseId = searchParams.get("courseId")?.trim()
    const idParam = searchParams.get("id")?.trim()
    // Captcha temporalmente deshabilitado para verificación pública

    if (idParam) {
      const one = await queryOne(
        "SELECT id, studentName, dni, courseName, completionDate, certificateNumber, status, role, templateConfig, courseId, createdAt, updatedAt FROM Certificate WHERE id = ?",
        [idParam],
      )
      const origin = new URL(request.url).origin
      const hydrated = one
        ? withAbsoluteTemplate(await hydrateTemplateConfigs([normalizeCertificate(one)]), origin)
        : []
      return buildSuccessResponse({
        certificates: hydrated,
        certificate: hydrated[0] ?? null,
      })
    }

    if (dni) {
      const limit = courseId ? 100 : 200
      const baseSelect = `SELECT id, studentName, dni, courseName, completionDate, certificateNumber, status, role, templateConfig, courseId, createdAt, updatedAt FROM Certificate USE INDEX (PRIMARY)`
      const orderLimit = `ORDER BY id DESC LIMIT ${limit}`

      // First try an indexed exact match to avoid large sorts
      const exactParams: unknown[] = [dni]
      let exactWhere = "dni = ?"
      if (courseId) {
        exactWhere = `${exactWhere} AND courseId = ?`
        exactParams.push(courseId)
      }
      let certificates = await query(`${baseSelect} WHERE ${exactWhere} ${orderLimit}`, exactParams)

      // Fallback to normalized match (spaces removed) if exact match returns nothing
      if (certificates.length === 0) {
        const normalizedParams: unknown[] = [dni]
        let normalizedWhere = "REPLACE(dni, ' ', '') = ?"
        if (courseId) {
          normalizedWhere = `${normalizedWhere} AND courseId = ?`
          normalizedParams.push(courseId)
        }
        certificates = await query(`${baseSelect} WHERE ${normalizedWhere} ${orderLimit}`, normalizedParams)
      }

      const origin = new URL(request.url).origin
      const hydrated = withAbsoluteTemplate(await hydrateTemplateConfigs(certificates.map(normalizeCertificate)), origin)

      return buildSuccessResponse({
        certificates: hydrated,
        certificate: hydrated[0] ?? null,
      })
    }

    const LIMIT = 1000
    let certificates = courseId
      ? await query(
          "SELECT id, studentName, dni, courseName, completionDate, certificateNumber, status, role, templateConfig, courseId, createdAt, updatedAt FROM Certificate WHERE courseId = ? ORDER BY id DESC LIMIT ?",
          [courseId, LIMIT],
        )
      : await query(
          "SELECT id, studentName, dni, courseName, completionDate, certificateNumber, status, role, templateConfig, courseId, createdAt, updatedAt FROM Certificate ORDER BY id DESC LIMIT ?",
          [LIMIT],
        )

    const origin = new URL(request.url).origin
    certificates = withAbsoluteTemplate(await hydrateTemplateConfigs(certificates.map(normalizeCertificate)), origin)

    return buildSuccessResponse({ certificates })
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
