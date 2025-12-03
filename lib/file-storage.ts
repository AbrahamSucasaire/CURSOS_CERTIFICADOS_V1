import crypto from "crypto"
import { promises as fs } from "fs"
import path from "path"

const PUBLIC_DIR = path.join(process.cwd(), "public")

const DEFAULT_IMAGE_EXTENSION = ".png"
const DATA_URL_REGEX = /^data:image\/[a-z0-9.+-]+;base64,/i
const BASE64_PAYLOAD_REGEX = /^[a-z0-9+/=]+$/i

function sanitizeFilename(filename: string): string {
  return filename
    .replace(/[^a-z0-9_.-]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
}

function inferExtension(contentType?: string | null, fallback?: string): string {
  if (contentType && contentType.includes("/")) {
    const [, subtype] = contentType.split("/")
    if (subtype) {
      const normalized = subtype.split(";")[0]
      if (normalized.length > 0) {
        return `.${normalized.replace(/[^a-z0-9]/gi, "")}`
      }
    }
  }

  if (fallback && fallback.includes(".")) {
    const ext = fallback.substring(fallback.lastIndexOf("."))
    if (ext.length > 1) {
      return ext.toLowerCase()
    }
  }

  return DEFAULT_IMAGE_EXTENSION
}

interface NormalizedImageData {
  buffer: Buffer
  extension: string
}

export function isBase64Image(value: string | null | undefined): boolean {
  if (!value) {
    return false
  }

  return DATA_URL_REGEX.test(value) || BASE64_PAYLOAD_REGEX.test(value)
}

function decodeBase64Image(data: string, filename?: string): NormalizedImageData {
  const dataUrlMatch = data.match(/^data:([^;]+);base64,([a-z0-9+/=]+)$/i)

  if (dataUrlMatch) {
    const mime = dataUrlMatch[1]
    const payload = dataUrlMatch[2]
    return {
      buffer: Buffer.from(payload, "base64"),
      extension: inferExtension(mime, filename),
    }
  }

  return {
    buffer: Buffer.from(data, "base64"),
    extension: inferExtension(undefined, filename),
  }
}

export interface SaveBase64ImageOptions {
  data: string
  directory: string
  filename?: string
}

export interface SaveBase64ImageResult {
  relativePath: string
  absolutePath: string
}

/**
 * Persist an image supplied as a base64 payload (optionally wrapped in a data URL) inside the `public` directory
 * and return both the absolute filesystem path and the relative path that can be served by Next.js.
 */
export async function saveBase64Image(options: SaveBase64ImageOptions): Promise<SaveBase64ImageResult> {
  const normalizedDirectory = options.directory.replace(/^[\\/]+/, "").replace(/\\+/g, "/")
  const targetDir = path.join(PUBLIC_DIR, normalizedDirectory)

  await fs.mkdir(targetDir, { recursive: true })

  const normalizedData = decodeBase64Image(options.data, options.filename)
  const baseName = options.filename ? sanitizeFilename(options.filename.replace(/\.[^.]+$/, "")) : crypto.randomUUID()
  const uniqueSuffix = crypto.randomBytes(6).toString("hex")
  const finalName = `${baseName || "image"}-${uniqueSuffix}${normalizedData.extension}`

  const absolutePath = path.join(targetDir, finalName)
  await fs.writeFile(absolutePath, normalizedData.buffer)

  const relativePath = path.posix.join("/", normalizedDirectory.replace(/\\/g, "/"), finalName)

  return {
    relativePath,
    absolutePath,
  }
}

export async function deleteStoredFile(relativePath: string): Promise<void> {
  if (!relativePath) return

  const normalized = relativePath.replace(/^\//, "")
  const absolutePath = path.join(PUBLIC_DIR, normalized)

  try {
    await fs.unlink(absolutePath)
  } catch (error: any) {
    if (error?.code === "ENOENT") {
      return
    }
    throw error
  }
}
