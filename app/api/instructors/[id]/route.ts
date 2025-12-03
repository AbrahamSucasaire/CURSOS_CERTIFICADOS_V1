import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { queryOne, execute } from "@/lib/mysql"
import { parseJsonBody, handleRouteError, HttpError, buildSuccessResponse } from "@/lib/api-utils"
import { deleteStoredFile, isBase64Image, saveBase64Image } from "@/lib/file-storage"

const InstructorUpdateSchema = z
  .object({
    name: z.string().trim().min(1, "name_required").optional(),
    bio: z.string().trim().min(1, "bio_required").optional(),
    experience: z
      .union([
        z.array(z.string().trim().min(1)),
        z
          .string()
          .trim()
          .transform((value) =>
            value.length ? value.split("\n").map((item) => item.trim()).filter(Boolean) : [],
          ),
      ])
      .transform((value) => (Array.isArray(value) ? value : []))
      .optional(),
    photo: z
      .string()
      .transform((value) => value.trim())
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "no_fields_to_update")

const INSTRUCTOR_PHOTO_DIRECTORY = "uploads/instructors"

interface RouteParams {
  params: Promise<{ id: string }>
}

async function ensureInstructor(id: string) {
  const instructor = await queryOne(
    "SELECT id, name, bio, experience, photo, createdAt, updatedAt FROM Instructor WHERE id = ?",
    [id],
  )

  if (!instructor) {
    throw new HttpError(404, "instructor_not_found")
  }

  return instructor
}

function parseExperience(raw: any) {
  if (Array.isArray(raw)) {
    return raw
  }

  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch (error) {
      console.warn("[instructors/:id] Unable to parse experience", error)
    }
  }

  return []
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    const instructor = await ensureInstructor(id)
    return buildSuccessResponse({
      instructor: {
        ...instructor,
        experience: parseExperience(instructor.experience),
      },
    })
  } catch (error) {
    return handleRouteError(error, "api/instructors/:id#get")
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    const currentInstructor = await ensureInstructor(id)

    const payload = await parseJsonBody(request, InstructorUpdateSchema)

    const updates: string[] = []
    const values: unknown[] = []
    let storedPhotoPath: string | null = null
    let previousPhotoToDelete: string | null = null

    if (payload.name !== undefined) {
      updates.push("name = ?")
      values.push(payload.name)
    }

    if (payload.bio !== undefined) {
      updates.push("bio = ?")
      values.push(payload.bio)
    }

    if (payload.experience !== undefined) {
      updates.push("experience = ?")
      values.push(JSON.stringify(payload.experience))
    }

    if (payload.photo !== undefined) {
      let photoValue: string | null = null

      if (!payload.photo.length) {
        photoValue = null
        if (shouldDeleteStoredPhoto(currentInstructor.photo)) {
          previousPhotoToDelete = currentInstructor.photo
        }
      } else if (isBase64Image(payload.photo)) {
        const saved = await saveBase64Image({
          data: payload.photo,
          directory: INSTRUCTOR_PHOTO_DIRECTORY,
          filename: payload.name ?? currentInstructor.name,
        })
        storedPhotoPath = saved.relativePath
        photoValue = saved.relativePath
        if (shouldDeleteStoredPhoto(currentInstructor.photo)) {
          previousPhotoToDelete = currentInstructor.photo
        }
      } else {
        photoValue = payload.photo
        if (
          shouldDeleteStoredPhoto(currentInstructor.photo) &&
          payload.photo !== currentInstructor.photo
        ) {
          previousPhotoToDelete = currentInstructor.photo
        }
      }

      updates.push("photo = ?")
      values.push(photoValue)
    }

    if (updates.length === 0) {
      throw new HttpError(400, "no_fields_to_update")
    }

    values.push(id)

    try {
      await execute(`UPDATE Instructor SET ${updates.join(", ")} WHERE id = ?`, values)
    } catch (error) {
      if (storedPhotoPath) {
        await deleteStoredFile(storedPhotoPath).catch(() => undefined)
      }
      throw error
    }

    if (previousPhotoToDelete) {
      await deleteStoredFile(previousPhotoToDelete).catch(() => undefined)
    }

    const instructor = await ensureInstructor(id)
    return buildSuccessResponse({
      instructor: {
        ...instructor,
        experience: parseExperience(instructor.experience),
      },
    })
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      return handleRouteError(new HttpError(409, "instructor_exists"), "api/instructors/:id#put")
    }
    return handleRouteError(error, "api/instructors/:id#put")
  }
}

function shouldDeleteStoredPhoto(path: unknown): path is string {
  return typeof path === "string" && path.startsWith(`/${INSTRUCTOR_PHOTO_DIRECTORY}`)
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params

  try {
    await ensureInstructor(id)
    await execute("DELETE FROM Instructor WHERE id = ?", [id])
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    return handleRouteError(error, "api/instructors/:id#delete")
  }
}
