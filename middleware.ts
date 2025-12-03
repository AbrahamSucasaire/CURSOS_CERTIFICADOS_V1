import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import { jwtVerify } from "jose"

const SESSION_COOKIE = "wc_session"
const encoder = new TextEncoder()

async function isAuthenticated(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value
  const secret = process.env.AUTH_SECRET

  if (!token || !secret) {
    return false
  }

  try {
    await jwtVerify(token, encoder.encode(secret))
    return true
  } catch (error) {
    console.warn("[middleware] Invalid session token", error)
    return false
  }
}

export async function middleware(request: NextRequest) {
  const isAdminRoute = request.nextUrl.pathname.startsWith("/admin")
  if (!isAdminRoute) {
    return NextResponse.next()
  }

  const authenticated = await isAuthenticated(request)
  if (authenticated) {
    return NextResponse.next()
  }

  const response = NextResponse.redirect(new URL("/", request.url))
  response.cookies.delete(SESSION_COOKIE)
  return response
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
}
