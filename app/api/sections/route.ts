import { NextRequest } from "next/server"
import { z } from "zod"
import { query, queryOne, execute } from "@/lib/mysql"
import { parseJsonBody, handleRouteError, buildSuccessResponse, HttpError } from "@/lib/api-utils"

const SectionCreateSchema = z.object({
  name: z.string().trim().min(1, "name_required"),
  lessons: z.number({ invalid_type_error: "lessons_must_be_number" }).int().min(0),
  order: z.number({ invalid_type_error: "order_must_be_number" }).int().min(1),
  courseId: z.number({ invalid_type_error: "course_id_must_be_number" }).int().positive(),
})

const SectionUpdateSchema = SectionCreateSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "no_fields_to_update",
)

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const courseId = searchParams.get("courseId")

    const sections = courseId
      ? await query(
          "SELECT id, name, lessons, `order`, courseId, createdAt, updatedAt FROM CourseSection WHERE courseId = ? ORDER BY `order`",
          [courseId],
        )
      : await query(
          "SELECT id, name, lessons, `order`, courseId, createdAt, updatedAt FROM CourseSection ORDER BY createdAt DESC",
        )

    return buildSuccessResponse({ sections })
  } catch (error) {
    return handleRouteError(error, "api/sections#get")
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = await parseJsonBody(request, SectionCreateSchema)

    const course = await queryOne("SELECT id FROM Course WHERE id = ?", [payload.courseId])
    if (!course) {
      throw new HttpError(404, "course_not_found")
    }

    const result = await execute(
      "INSERT INTO CourseSection (name, lessons, `order`, courseId) VALUES (?, ?, ?, ?)",
      [payload.name, payload.lessons, payload.order, payload.courseId],
    )

    const section = await queryOne(
      "SELECT id, name, lessons, `order`, courseId, createdAt, updatedAt FROM CourseSection WHERE id = ?",
      [result.insertId],
    )

    return buildSuccessResponse({ section }, 201)
  } catch (error) {
    return handleRouteError(error, "api/sections#post")
  }
}

export async function PUT(request: NextRequest) {
  return handleRouteError(new HttpError(405, "method_not_allowed"), "api/sections#put_root")
}

export async function DELETE() {
  return handleRouteError(new HttpError(405, "method_not_allowed"), "api/sections#delete_root")
}

export { SectionUpdateSchema }
