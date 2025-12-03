"use client"

import type React from "react"
import { useCallback, useEffect, useState } from "react"
import Image from "next/image"
import { X, Lock, Mail, RefreshCw, AlertTriangle } from "lucide-react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/context/auth-context"
import { useLanguage } from "@/context/language-context"

interface LoginModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function LoginModal({ isOpen, onClose }: LoginModalProps) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [captchaImage, setCaptchaImage] = useState<string | null>(null)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaInput, setCaptchaInput] = useState("")
  const [isRefreshingCaptcha, setIsRefreshingCaptcha] = useState(false)
  const { login } = useAuth()
  const { t } = useLanguage()
  const router = useRouter()
  const loadCaptcha = useCallback(async () => {
    setIsRefreshingCaptcha(true)
    setCaptchaInput("")
    setCaptchaImage(null)
    setCaptchaToken(null)
    try {
      const response = await fetch("/api/auth/captcha", { cache: "no-store" })
      if (!response.ok) {
        throw new Error("Failed to load captcha")
      }
      const data = (await response.json()) as { image: string; token: string }
      setCaptchaImage(data.image)
      setCaptchaToken(data.token)
      setError("")
    } catch (err) {
      console.error("Failed to load captcha", err)
      setCaptchaImage(null)
      setCaptchaToken(null)
      setError(t("login.captchaLoadError"))
    } finally {
      setIsRefreshingCaptcha(false)
    }
  }, [t])

  useEffect(() => {
    if (isOpen) {
      void loadCaptcha()
      setError("")
    }
  }, [isOpen, loadCaptcha])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!captchaToken) {
      setError(t("login.captchaLoadError"))
      return
    }
    if (!captchaInput || captchaInput.trim().length < 4) {
      setError(t("login.captchaRequired"))
      return
    }

    setError("")
    setIsLoading(true)

    const result = await login(email, password, {
      value: captchaInput.trim(),
      token: captchaToken,
    })

    if (result.success) {
      setEmail("")
      setPassword("")
      setCaptchaInput("")
      void loadCaptcha()
      onClose()
      router.push("/admin")
    } else {
      const message = result.message ?? t("login.error")
      const normalizedMessage = message.toLowerCase()
      if (normalizedMessage.includes("captcha verification failed")) {
        setError(t("login.captchaError"))
      } else if (normalizedMessage.includes("captcha service is unavailable")) {
        setError(t("login.captchaLoadError"))
      } else {
        setError(message)
      }
      setCaptchaInput("")
      void loadCaptcha()
    }

    setIsLoading(false)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-card border border-border rounded-lg shadow-lg w-full max-w-md mx-4 animate-in fade-in zoom-in-95 duration-300">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-xl font-bold text-foreground">{t("login.title")}</h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-background rounded-lg transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="px-6 py-6 space-y-4">
          {error && (
            <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
              <p className="text-sm text-destructive">{error}</p>
            </div>
          )}

          {/* Email Field */}
          <div>
            <label htmlFor="email" className="block text-sm font-semibold text-foreground mb-2">
              {t("login.email")}
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary transition-all"
                required
              />
            </div>
          </div>

          {/* Password Field */}
          <div>
            <label htmlFor="password" className="block text-sm font-semibold text-foreground mb-2">
              {t("login.password")}
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary transition-all"
                required
              />
            </div>
          </div>

          {/* Captcha */}
          <div className="space-y-3">
            <label htmlFor="captcha" className="block text-sm font-semibold text-foreground">
              {t("login.captchaLabel")}
            </label>

            <div className="flex items-center gap-3">
              <div className="flex-1 rounded-md border border-border bg-background/80 p-3 shadow-sm flex items-center justify-center min-h-[80px]">
                {captchaImage ? (
                  <Image
                    src={captchaImage}
                    alt={t("login.captchaAlt")}
                    width={200}
                    height={80}
                    className="h-16 w-auto select-none"
                    draggable={false}
                    unoptimized
                    priority
                  />
                ) : isRefreshingCaptcha ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>{t("login.captchaLoading")}</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <AlertTriangle className="h-4 w-4" />
                    <span>{t("login.captchaLoadError")}</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => void loadCaptcha()}
                className="p-2 rounded-md border border-border hover:bg-background/80 transition-colors"
                aria-label={t("login.refreshCaptcha")}
                disabled={isRefreshingCaptcha}
              >
                <RefreshCw className={`h-5 w-5 ${isRefreshingCaptcha ? "animate-spin" : ""}`} />
              </button>
            </div>

            <input
              id="captcha"
              type="text"
              value={captchaInput}
              onChange={(e) => setCaptchaInput(e.target.value.toUpperCase())}
              placeholder={t("login.captchaPlaceholder")}
              className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary transition-all uppercase"
              inputMode="text"
              autoComplete="off"
              maxLength={6}
              required
            />

            <p className="text-xs text-muted-foreground leading-snug">
              {t("login.captchaHelp")}
            </p>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={
              isLoading ||
              !captchaToken ||
              !captchaInput ||
              captchaInput.trim().length !== 6 ||
              isRefreshingCaptcha
            }
            className="w-full py-2 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? t("login.loggingIn") : t("login.signin")}
          </button>

          {/* Demo Credentials */}
          <div className="pt-2 border-t border-border">
            <p className="text-xs text-muted-foreground text-center">
              Ingresa tus credenciales de administrador registradas en la plataforma.
            </p>
          </div>
        </form>
      </div>
    </div>
  )
}
