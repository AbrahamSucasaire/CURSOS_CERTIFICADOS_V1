import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"

import { execute, queryOne } from "@/lib/mysql"
import { createSession } from "@/lib/auth"

interface RegisterRequestBody {
  name?: string
  email?: string
  password?: string
}

export async function POST(request: Request) {
  try {
    const body: RegisterRequestBody = await request.json()
    const name = body.name?.trim()
    const email = body.email?.trim().toLowerCase()
    const password = body.password

    if (!name || !email || !password) {
      return NextResponse.json({ message: "Name, email, and password are required." }, { status: 400 })
    }

    if (password.length < 6) {
      return NextResponse.json({ message: "Password must be at least 6 characters." }, { status: 400 })
    }

    const existingUser = await queryOne<{ id: number }>("SELECT id FROM users WHERE email = ? LIMIT 1", [email])
    if (existingUser) {
      return NextResponse.json({ message: "Email is already registered." }, { status: 409 })
    }

    const passwordHash = await bcrypt.hash(password, 10)

    const result = await execute(
      `INSERT INTO users (name, email, password_hash, created_at, updated_at)
       VALUES (?, ?, ?, NOW(), NOW())`,
      [name, email, passwordHash],
    )

    const user = {
      id: result.insertId,
      name,
      email,
    }

    await createSession(user)

    return NextResponse.json({ user }, { status: 201 })
  } catch (error) {
    console.error("Failed to register user", error)
    return NextResponse.json({ message: "Unable to register user." }, { status: 500 })
  }
}
