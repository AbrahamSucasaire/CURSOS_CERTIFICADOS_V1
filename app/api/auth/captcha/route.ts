import { NextResponse } from "next/server"

import { createCaptchaChallenge } from "@/lib/captcha"

export async function GET() {
  const secret = process.env.CAPTCHA_SECRET

  if (!secret) {
    return NextResponse.json({ message: "Captcha service unavailable" }, { status: 500 })
  }

  const { imageSvg, token, expiresAt } = createCaptchaChallenge(secret)
  const image = `data:image/svg+xml;base64,${Buffer.from(imageSvg).toString("base64")}`

  return NextResponse.json({ image, token, expiresAt })
}
