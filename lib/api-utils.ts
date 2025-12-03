import { NextRequest, NextResponse } from "next/server"
import { ZodError, type ZodSchema } from "zod"

export class HttpError extends Error {
  status: number
  details?: unknown

  constructor(status: number, message: string, details?: unknown) {
    super(message)
    this.name = "HttpError"
    this.status = status
    this.details = details
  }
}

export async function parseJsonBody<T>(request: NextRequest, schema: ZodSchema<T>): Promise<T> {
  let json: unknown

  try {
    json = await request.json()
  } catch (error) {
    throw new HttpError(400, "invalid_json_body", { error })
  }

  try {
    return await schema.parseAsync(json)
  } catch (error) {
    if (error instanceof ZodError) {
      throw new HttpError(400, "validation_error", error.flatten())
    }
    throw error
  }
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
}

export function handleRouteError(error: unknown, context: string) {
  if (error instanceof HttpError) {
    return NextResponse.json({ message: error.message, details: error.details }, { status: error.status })
  }

  console.error(`[${context}]`, error)
  return NextResponse.json({ message: "internal_error" }, { status: 500 })
}

export function buildConflictResponse(message: string, details?: unknown) {
  return NextResponse.json({ message, details }, { status: 409 })
}

export function buildSuccessResponse<T>(payload: T, status = 200) {
  return NextResponse.json(payload, { status })
}
