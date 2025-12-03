import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"

import { queryOne } from "@/lib/mysql"
import { createSession } from "@/lib/auth"
import { verifyCaptchaResponse } from "@/lib/captcha"

interface LoginRequestBody {
  email?: string
  password?: string
  captcha?: {
    value?: string
    token?: string
  }
}

interface UserRow {
  id: number
  name: string
  email: string
  password_hash: string
}

export async function POST(request: Request) {
  try {
    const body: LoginRequestBody = await request.json()
    const email = body.email?.trim().toLowerCase()
    const password = body.password
    const captchaValue = body.captcha?.value
    const captchaToken = body.captcha?.token
    const captchaSecret = process.env.CAPTCHA_SECRET

    if (!email || !password) {
      return NextResponse.json({ message: "Email and password are required." }, { status: 400 })
    }

    if (!captchaValue || !captchaToken) {
      return NextResponse.json({ message: "Captcha verification is required." }, { status: 400 })
    }

    if (!captchaSecret) {
      console.error("CAPTCHA_SECRET is not configured.")
      return NextResponse.json({ message: "Captcha service is unavailable." }, { status: 500 })
    }

    const isCaptchaValid = verifyCaptchaResponse(captchaSecret, captchaToken, captchaValue)

    if (!isCaptchaValid) {
      return NextResponse.json({ message: "Captcha verification failed." }, { status: 400 })
    }

    const user = await queryOne<UserRow>("SELECT id, name, email, password_hash FROM users WHERE email = ? LIMIT 1", [email])

    if (!user) {
      return NextResponse.json({ message: "Invalid credentials." }, { status: 401 })
    }

    const isValidPassword = await bcrypt.compare(password, user.password_hash)

    if (!isValidPassword) {
      return NextResponse.json({ message: "Invalid credentials." }, { status: 401 })
    }

    await createSession({ id: user.id, name: user.name, email: user.email })

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    })
  } catch (error) {
    console.error("Failed to login", error)
    return NextResponse.json({ message: "Unable to login." }, { status: 500 })
  }
}
