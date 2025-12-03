import { NextRequest, NextResponse } from "next/server"
import { queryOne, execute } from "@/lib/mysql"
import { parseJsonBody, handleRouteError, HttpError, buildSuccessResponse } from "@/lib/api-utils"
import { SectionUpdateSchema } from "../route"

interface RouteParams {
  params: Promise<{ id: string }>
}

async function ensureSection(id: string) {
  const section = await queryOne(
    "SELECT id, name, lessons, `order`, courseId, createdAt, updatedAt FROM CourseSection WHERE id = ?",
    [id],
  )

  if (!section) {
    throw new HttpError(404, "section_not_found")
  }

  return section
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    const section = await ensureSection(id)
    return buildSuccessResponse({ section })
  } catch (error) {
    return handleRouteError(error, "api/sections/:id#get")
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    await ensureSection(id)
    const payload = await parseJsonBody(request, SectionUpdateSchema)

    if (payload.courseId !== undefined) {
      const courseExists = await queryOne("SELECT id FROM Course WHERE id = ?", [payload.courseId])
      if (!courseExists) {
        throw new HttpError(404, "course_not_found")
      }
    }

    const updates: string[] = []
    const values: unknown[] = []

    if (payload.name !== undefined) {
      updates.push("name = ?")
      values.push(payload.name)
    }

    if (payload.lessons !== undefined) {
      updates.push("lessons = ?")
      values.push(payload.lessons)
    }

    if (payload.order !== undefined) {
      updates.push("`order` = ?")
      values.push(payload.order)
    }

    if (payload.courseId !== undefined) {
      updates.push("courseId = ?")
      values.push(payload.courseId)
    }

    if (updates.length === 0) {
      throw new HttpError(400, "no_fields_to_update")
    }

    values.push(id)

    await execute(`UPDATE CourseSection SET ${updates.join(", ")} WHERE id = ?`, values)

    const section = await ensureSection(id)
    return buildSuccessResponse({ section })
  } catch (error) {
    return handleRouteError(error, "api/sections/:id#put")
  }
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    await ensureSection(id)
    await execute("DELETE FROM CourseSection WHERE id = ?", [id])
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    return handleRouteError(error, "api/sections/:id#delete")
  }
}
