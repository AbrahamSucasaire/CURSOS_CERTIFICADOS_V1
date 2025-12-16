import { NextRequest } from "next/server"
import { z } from "zod"
import { query, queryOne, execute } from "@/lib/mysql"
import { parseJsonBody, handleRouteError, buildSuccessResponse, HttpError } from "@/lib/api-utils"
import { saveBase64Image, isBase64Image } from "@/lib/file-storage"

const ROLE_VALUES = ["ASSISTANT", "SPEAKER"] as const

const TemplateSaveSchema = z.object({
  courseId: z.number({ invalid_type_error: "course_id_must_be_number" }).int().positive(),
  role: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .refine((value) => ROLE_VALUES.includes(value as (typeof ROLE_VALUES)[number]), "invalid_role"),
  backgroundImage: z.string().trim().optional(),
  backgroundUrl: z.string().trim().optional(),
  fontFamily: z.string().trim().min(1, "font_family_required"),
  textColor: z.string().trim().min(1, "text_color_required"),
  accentColor: z.string().trim().min(1, "accent_color_required"),
  namePositionX: z.number().min(0).max(100),
  namePositionY: z.number().min(0).max(100),
  rolePositionX: z.number().min(0).max(100),
  rolePositionY: z.number().min(0).max(100),
  nameFontSize: z.number().min(6).max(200),
  roleFontSize: z.number().min(6).max(200),
  roleLabel: z.string().trim().min(1).max(100).default("Asistente"),
  qrPositionX: z.number().min(0).max(100).default(13),
  qrPositionY: z.number().min(0).max(100).default(54),
  qrSize: z.number().min(10).max(800).default(220),
})

function normalizeTemplate(row: any) {
  const config = typeof row.config === "string" ? JSON.parse(row.config) : row.config
  return {
    ...row,
    role: (row.role || "ASSISTANT").toUpperCase(),
    backgroundUrl: row.backgroundUrl || null,
    fontFamily: row.fontFamily || "Inter",
    textColor: row.textColor || "#0f172a",
    accentColor: row.accentColor || "#2563eb",
    config: config || null,
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const courseId = searchParams.get("courseId")

    if (!courseId) {
      throw new HttpError(400, "course_id_required")
    }

    const templates = await query(
      "SELECT id, courseId, role, backgroundUrl, fontFamily, textColor, accentColor, config, createdAt, updatedAt FROM CertificateTemplate WHERE courseId = ? ORDER BY role ASC",
      [courseId],
    )

    return buildSuccessResponse({ templates: templates.map(normalizeTemplate) })
  } catch (error) {
    return handleRouteError(error, "api/certificate-templates#get")
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = await parseJsonBody(request, TemplateSaveSchema)

    const courseExists = await queryOne("SELECT id FROM Course WHERE id = ?", [payload.courseId])
    if (!courseExists) {
      throw new HttpError(404, "course_not_found")
    }

    let backgroundUrl = payload.backgroundImage ? null : payload.backgroundUrl || null
    let config = {
      backgroundImage: payload.backgroundImage || null,
      namePosition: { x: payload.namePositionX, y: payload.namePositionY },
      rolePosition: { x: payload.rolePositionX, y: payload.rolePositionY },
      nameFontSize: payload.nameFontSize,
      roleFontSize: payload.roleFontSize,
      roleLabel: payload.roleLabel,
      qrPosition: { x: payload.qrPositionX, y: payload.qrPositionY },
      qrSize: payload.qrSize,
    }

    // Persist base64 image to disk and use its public URL
    if (payload.backgroundImage && isBase64Image(payload.backgroundImage)) {
      const saved = await saveBase64Image({
        data: payload.backgroundImage,
        directory: `certificates/backgrounds/${payload.courseId}`,
        filename: `background-${payload.role.toLowerCase()}`,
      })
      backgroundUrl = saved.relativePath
      config = {
        ...config,
        backgroundImage: null, // clear base64 from config; served via backgroundUrl
      }
    }

    const existing = await queryOne(
      "SELECT id FROM CertificateTemplate WHERE courseId = ? AND role = ?",
      [payload.courseId, payload.role],
    )

    if (existing) {
      await execute(
        "UPDATE CertificateTemplate SET backgroundUrl = ?, fontFamily = ?, textColor = ?, accentColor = ?, config = ?, updatedAt = NOW() WHERE id = ?",
        [backgroundUrl, payload.fontFamily, payload.textColor, payload.accentColor, JSON.stringify(config), existing.id],
      )
    } else {
      await execute(
        "INSERT INTO CertificateTemplate (courseId, role, backgroundUrl, fontFamily, textColor, accentColor, config) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [payload.courseId, payload.role, backgroundUrl, payload.fontFamily, payload.textColor, payload.accentColor, JSON.stringify(config)],
      )
    }

    const template = await queryOne(
      "SELECT id, courseId, role, backgroundUrl, fontFamily, textColor, accentColor, config, createdAt, updatedAt FROM CertificateTemplate WHERE courseId = ? AND role = ?",
      [payload.courseId, payload.role],
    )

    return buildSuccessResponse({ template: template ? normalizeTemplate(template) : null }, 201)
  } catch (error) {
    return handleRouteError(error, "api/certificate-templates#post")
  }
}

export async function PUT(request: NextRequest) {
  return handleRouteError(new HttpError(405, "method_not_allowed"), "api/certificate-templates#put_root")
}

export async function DELETE() {
  return handleRouteError(new HttpError(405, "method_not_allowed"), "api/certificate-templates#delete_root")
}
