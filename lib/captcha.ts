import { createHmac, randomInt, randomUUID, timingSafeEqual } from "crypto"

const CAPTCHA_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const CAPTCHA_LENGTH = 6
const CAPTCHA_EXPIRATION_MS = 5 * 60 * 1000

function normalizeCaptchaValue(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, CAPTCHA_LENGTH)
}

function generateCaptchaCode(): string {
  let result = ""
  for (let i = 0; i < CAPTCHA_LENGTH; i += 1) {
    const index = randomInt(0, CAPTCHA_CHARS.length)
    result += CAPTCHA_CHARS.charAt(index)
  }
  return normalizeCaptchaValue(result)
}

function randomFloat(min: number, max: number) {
  return min + Math.random() * (max - min)
}

function generateNoisePath(width: number, height: number): string {
  const segments = 4 + Math.floor(Math.random() * 4)
  let path = `M ${randomFloat(0, width)} ${randomFloat(0, height)}`
  for (let i = 0; i < segments; i += 1) {
    path += ` C ${randomFloat(0, width)} ${randomFloat(0, height)} ${randomFloat(0, width)} ${randomFloat(
      0,
      height,
    )} ${randomFloat(0, width)} ${randomFloat(0, height)}`
  }
  return path
}

function generateCaptchaSvg(code: string): string {
  const width = 220
  const height = 90
  const letterSpacing = width / (code.length + 1)

  const letters = code
    .split("")
    .map((char, index) => {
      const x = letterSpacing * (index + 1)
      const y = height / 2 + randomFloat(-8, 12)
      const rotate = randomFloat(-24, 24)
      const fontSize = randomFloat(32, 44)
      return `<text x="${x}" y="${y}" fill="hsl(${randomFloat(200, 260)}, 70%, 45%)" font-family="'Courier New', monospace" font-size="${fontSize}" transform="rotate(${rotate} ${x} ${y})" font-weight="700">${char}</text>`
    })
    .join("")

  const noise = Array.from({ length: 3 }, () => {
    const strokeWidth = randomFloat(1, 2.4)
    const color = `hsla(${randomFloat(180, 260)}, 50%, 60%, 0.55)`
    return `<path d="${generateNoisePath(width, height)}" stroke="${color}" stroke-width="${strokeWidth}" fill="none" stroke-linecap="round" />`
  }).join("")

  const backgroundId = randomUUID()

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Captcha">
  <defs>
    <linearGradient id="grad-${backgroundId}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="hsl(220,45%,92%)" />
      <stop offset="100%" stop-color="hsl(210,60%,96%)" />
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#grad-${backgroundId})" rx="12" />
  ${noise}
  ${letters}
</svg>`
}

export interface CaptchaChallenge {
  imageSvg: string
  token: string
  expiresAt: number
}

export function createCaptchaChallenge(secret: string): CaptchaChallenge {
  const code = generateCaptchaCode()
  const normalizedCode = normalizeCaptchaValue(code)
  const expiresAt = Date.now() + CAPTCHA_EXPIRATION_MS
  const signature = createHmac("sha256", secret).update(`${normalizedCode}:${expiresAt}`).digest("hex")
  const token = Buffer.from(`${expiresAt}:${signature}`).toString("base64url")

  const imageSvg = generateCaptchaSvg(normalizedCode)

  return { imageSvg, token, expiresAt }
}

export function verifyCaptchaResponse(secret: string, token: string, value: string): boolean {
  if (!secret || !token || !value) {
    return false
  }

  let decoded: string
  try {
    decoded = Buffer.from(token, "base64url").toString("utf8")
  } catch (error) {
    return false
  }

  const [expiresStr, signature] = decoded.split(":")
  const expiresAt = Number(expiresStr)

  if (!expiresAt || !signature) {
    return false
  }

  if (Date.now() > expiresAt) {
    return false
  }

  const normalizedInput = normalizeCaptchaValue(value)
  const expectedSignature = createHmac("sha256", secret)
    .update(`${normalizedInput}:${expiresAt}`)
    .digest("hex")

  if (expectedSignature.length !== signature.length) {
    return false
  }

  return timingSafeEqual(Buffer.from(expectedSignature, "hex"), Buffer.from(signature, "hex"))
}
