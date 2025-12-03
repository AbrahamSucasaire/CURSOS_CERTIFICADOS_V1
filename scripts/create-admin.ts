#!/usr/bin/env tsx
import "dotenv/config"

import bcrypt from "bcryptjs"

import { execute, pool, queryOne } from "../lib/mysql"

type CliOptions = {
  email?: string
  password?: string
  name?: string
}

function parseArgs(): CliOptions {
  const args = process.argv.slice(2)
  const options: CliOptions = {}
  const positionals: string[] = []

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg.startsWith("--")) {
      const key = arg.slice(2)
      const value = args[i + 1]
      if (!value || value.startsWith("--")) {
        throw new Error(`Flag --${key} requires a value`)
      }
      if (key === "email") options.email = value
      if (key === "password") options.password = value
      if (key === "name") options.name = value
      i += 1
    } else {
      positionals.push(arg)
    }
  }

  if (!options.email && positionals[0]) {
    options.email = positionals[0]
  }
  if (!options.password && positionals[1]) {
    options.password = positionals[1]
  }
  if (!options.name && positionals.length > 2) {
    options.name = positionals.slice(2).join(" ")
  }

  return options
}

async function main() {
  let parsed: CliOptions
  try {
    parsed = parseArgs()
  } catch (error) {
    console.error((error as Error).message)
    console.error("Usage: npm run create:admin -- --email <email> --password <password> [--name <name>]")
    process.exit(1)
  }

  const emailArg = parsed.email?.toLowerCase()
  const passwordArg = parsed.password
  const nameArg = parsed.name

  if (!emailArg || !passwordArg) {
    console.error("Usage: npm run create:admin -- --email <email> --password <password> [--name <name>]")
    process.exit(1)
  }

  if (passwordArg.length < 6) {
    console.error("Password must be at least 6 characters long.")
    process.exit(1)
  }

  const existingUser = await queryOne<{ id: number }>("SELECT id FROM users WHERE email = ?", [emailArg])
  if (existingUser) {
    console.error(`User with email ${emailArg} already exists.`)
    process.exit(1)
  }

  const passwordHash = await bcrypt.hash(passwordArg, 10)
  const name = nameArg?.trim() || emailArg.split("@")[0]

  const result = await execute(
    `INSERT INTO users (name, email, password_hash, created_at, updated_at)
     VALUES (?, ?, ?, NOW(), NOW())`,
    [name, emailArg, passwordHash],
  )

  console.log(`Admin user created with id ${result.insertId}`)
  console.log("Email:", emailArg)
  console.log("Remember to store the password securely; only the hash is saved in the database.")
}

main()
  .catch((error) => {
    console.error("Failed to create admin user", error)
    process.exit(1)
  })
  .finally(async () => {
    await pool.end()
  })
