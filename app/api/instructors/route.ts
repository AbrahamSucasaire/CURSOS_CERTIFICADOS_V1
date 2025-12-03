import { NextRequest } from "next/server"
import { z } from "zod"
import { query, queryOne, execute } from "@/lib/mysql"
import { parseJsonBody, handleRouteError, buildSuccessResponse, HttpError } from "@/lib/api-utils"
import { deleteStoredFile, isBase64Image, saveBase64Image } from "@/lib/file-storage"

const InstructorSchema = z.object({
  name: z.string().trim().min(1, "name_required"),
  bio: z.string().trim().min(1, "bio_required"),
  experience: z
    .union([
      z.array(z.string().trim().min(1)),
      z
        .string()
        .trim()
        .transform((value) => (value.length ? value.split("\n").map((item) => item.trim()).filter(Boolean) : [])),
    ])
    .transform((value) => (Array.isArray(value) ? value : []))
    .default([]),
  photo: z
    .string()
    .transform((value) => value.trim())
    .optional(),
})

const INSTRUCTOR_PHOTO_DIRECTORY = "uploads/instructors"

const BASE_SELECT =
  "SELECT id, name, bio, experience, photo, createdAt, updatedAt FROM Instructor ORDER BY createdAt DESC"

export async function GET() {
  try {
    const instructors = await query(BASE_SELECT)
    return buildSuccessResponse({
      instructors: instructors.map((instructor: any) => ({
        ...instructor,
        experience: Array.isArray(instructor.experience)
          ? instructor.experience
          : safelyParseExperience(instructor.experience),
      })),
    })
  } catch (error) {
    return handleRouteError(error, "api/instructors#get")
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = await parseJsonBody(request, InstructorSchema)
    const experienceJson = JSON.stringify(payload.experience)
    let storedPhotoPath: string | null = null

    try {
      let photoValue: string | null = null

      if (payload.photo && isBase64Image(payload.photo)) {
        const saved = await saveBase64Image({
          data: payload.photo,
          directory: INSTRUCTOR_PHOTO_DIRECTORY,
          filename: payload.name,
        })
        storedPhotoPath = saved.relativePath
        photoValue = saved.relativePath
      } else if (payload.photo && payload.photo.length) {
        photoValue = payload.photo
      }

      const result = await execute(
        "INSERT INTO Instructor (name, bio, experience, photo) VALUES (?, ?, ?, ?)",
        [payload.name, payload.bio, experienceJson, photoValue],
      )

      const instructor = await queryOne(
        "SELECT id, name, bio, experience, photo, createdAt, updatedAt FROM Instructor WHERE id = ?",
        [result.insertId],
      )

      if (!instructor) {
        throw new HttpError(500, "failed_to_load_instructor")
      }

      return buildSuccessResponse(
        {
          instructor: {
            ...instructor,
            experience: safelyParseExperience(instructor.experience),
          },
        },
        201,
      )
    } catch (error) {
      if (storedPhotoPath) {
        await deleteStoredFile(storedPhotoPath).catch(() => undefined)
      }
      throw error
    }
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      return handleRouteError(new HttpError(409, "instructor_exists"), "api/instructors#post")
    }
    return handleRouteError(error, "api/instructors#post")
  }
}

export async function PUT(request: NextRequest) {
  return handleRouteError(new HttpError(405, "method_not_allowed"), "api/instructors#put_root")
}

export async function DELETE() {
  return handleRouteError(new HttpError(405, "method_not_allowed"), "api/instructors#delete_root")
}

function safelyParseExperience(raw: any): string[] {
  if (Array.isArray(raw)) {
    return raw
  }

  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed.map((item) => String(item)) : []
    } catch (error) {
      console.warn("[instructors] Unable to parse instructor experience", error)
    }
  }

  return []
}
