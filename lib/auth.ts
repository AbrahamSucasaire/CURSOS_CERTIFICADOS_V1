import { SignJWT, jwtVerify } from "jose"
import { cookies } from "next/headers"

const SESSION_COOKIE = "wc_session"
const secretKey = process.env.AUTH_SECRET

if (!secretKey) {
  console.warn("[auth] Missing AUTH_SECRET environment variable. Sessions will not work correctly.")
}

const encoder = new TextEncoder()

export async function createSession(user: { id: number; name: string; email: string }) {
  if (!secretKey) {
    throw new Error("AUTH_SECRET is not configured")
  }

  const expiration = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7 // 7 days
  const token = await new SignJWT({ user })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiration)
    .sign(encoder.encode(secretKey))

  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  })

  return token
}

export async function deleteSession() {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
}

export async function getSession(): Promise<{ user: { id: number; name: string; email: string } } | null> {
  if (!secretKey) {
    return null
  }

  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)
  if (!token) {
    return null
  }

  try {
    const { payload } = await jwtVerify(token.value, encoder.encode(secretKey))
    const user = payload.user as { id: number; name: string; email: string } | undefined
    if (!user) {
      return null
    }
    return { user }
  } catch (error) {
    console.warn("[auth] Invalid session token", error)
    cookieStore.delete(SESSION_COOKIE)
    return null
  }
}
