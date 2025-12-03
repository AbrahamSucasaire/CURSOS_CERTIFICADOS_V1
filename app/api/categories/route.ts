import { NextRequest } from "next/server"
import { z } from "zod"
import { query, queryOne, execute } from "@/lib/mysql"
import {
  HttpError,
  parseJsonBody,
  handleRouteError,
  buildSuccessResponse,
} from "@/lib/api-utils"

const CategoryCreateSchema = z.object({
  name: z.string().trim().min(1, "name_required"),
  count: z
    .union([z.number(), z.string()])
    .transform((value) => Number(value))
    .refine((value) => Number.isFinite(value) && value >= 0, "count_must_be_positive")
    .optional(),
})

const CategoryUpdateSchema = CategoryCreateSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "no_fields_to_update",
)

const BASE_SELECT =
  "SELECT id, name, `count`, createdAt, updatedAt FROM CategorySummary ORDER BY name ASC"

export async function GET() {
  try {
    const categories = await query(BASE_SELECT)
    return buildSuccessResponse({ categories })
  } catch (error) {
    return handleRouteError(error, "api/categories#get")
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = await parseJsonBody(request, CategoryCreateSchema)
    const result = await execute("INSERT INTO CategorySummary (name, `count`) VALUES (?, ?)", [
      payload.name,
      payload.count ?? 0,
    ])

    const category = await queryOne(
      "SELECT id, name, `count`, createdAt, updatedAt FROM CategorySummary WHERE id = ?",
      [result.insertId],
    )

    return buildSuccessResponse({ category }, 201)
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      return handleRouteError(new HttpError(409, "category_exists"), "api/categories#post")
    }

    return handleRouteError(error, "api/categories#post")
  }
}

export async function PUT(request: NextRequest) {
  return handleRouteError(new HttpError(405, "method_not_allowed"), "api/categories#put_root")
}

export async function DELETE() {
  return handleRouteError(new HttpError(405, "method_not_allowed"), "api/categories#delete_root")
}
