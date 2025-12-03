import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { queryOne, execute } from "@/lib/mysql"
import { HttpError, parseJsonBody, handleRouteError, buildSuccessResponse } from "@/lib/api-utils"

const CategoryUpdateSchema = z
  .object({
    name: z.string().trim().min(1, "name_required").optional(),
    count: z
      .union([z.number(), z.string()])
      .transform((value) => Number(value))
      .refine((value) => Number.isFinite(value) && value >= 0, "count_must_be_positive")
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "no_fields_to_update")

interface RouteParams {
  params: Promise<{ id: string }>
}

async function ensureCategory(id: string) {
  const category = await queryOne(
    "SELECT id, name, `count`, createdAt, updatedAt FROM CategorySummary WHERE id = ?",
    [id],
  )

  if (!category) {
    throw new HttpError(404, "category_not_found")
  }

  return category
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    const category = await ensureCategory(id)
    return buildSuccessResponse({ category })
  } catch (error) {
    return handleRouteError(error, "api/categories/:id#get")
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    await ensureCategory(id)
    const payload = await parseJsonBody(request, CategoryUpdateSchema)

    const updates: string[] = []
    const values: unknown[] = []

    if (payload.name !== undefined) {
      updates.push("name = ?")
      values.push(payload.name)
    }

    if (payload.count !== undefined) {
      updates.push("`count` = ?")
      values.push(payload.count)
    }

    if (updates.length === 0) {
      throw new HttpError(400, "no_fields_to_update")
    }

    values.push(id)

    await execute(`UPDATE CategorySummary SET ${updates.join(", ")} WHERE id = ?`, values)

    const category = await ensureCategory(id)
    return buildSuccessResponse({ category })
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      return handleRouteError(new HttpError(409, "category_exists"), "api/categories/:id#put")
    }
    return handleRouteError(error, "api/categories/:id#put")
  }
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    await ensureCategory(id)
    await execute("DELETE FROM CategorySummary WHERE id = ?", [id])
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    return handleRouteError(error, "api/categories/:id#delete")
  }
}
