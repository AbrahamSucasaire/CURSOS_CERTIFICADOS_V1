"use client"

import type React from "react"
import { createContext, useContext, useState, useEffect, useCallback } from "react"

interface AuthUser {
  id: number
  name: string
  email: string
}

interface AuthContextType {
  isLoggedIn: boolean
  adminName: string | null
  user: AuthUser | null
  isLoading: boolean
  login: (
    email: string,
    password: string,
    captcha: { value: string; token: string }
  ) => Promise<{ success: boolean; message?: string }>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [adminName, setAdminName] = useState<string | null>(null)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Restore auth state from persistent session cookie
  useEffect(() => {
    const loadSession = async () => {
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store", credentials: "include" })
        if (response.ok) {
          const data = (await response.json()) as { authenticated: boolean; user: AuthUser }
          if (data.authenticated && data.user) {
            setIsLoggedIn(true)
            setAdminName(data.user.name)
            setUser(data.user)
          } else {
            setIsLoggedIn(false)
            setAdminName(null)
            setUser(null)
          }
        } else {
          setIsLoggedIn(false)
          setAdminName(null)
          setUser(null)
        }
      } catch (error) {
        console.error("Failed to load session", error)
        setIsLoggedIn(false)
        setAdminName(null)
        setUser(null)
      }
      setIsLoading(false)
    }

    void loadSession()
  }, [])

  const login = useCallback(async (email: string, password: string, captcha: { value: string; token: string }) => {
    if (!captcha?.value || !captcha?.token) {
      return { success: false, message: "Captcha validation required." }
    }

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password, captcha }),
      })

      if (!response.ok) {
        const errorBody = (await response.json().catch(() => null)) as { message?: string } | null
        setIsLoggedIn(false)
        setAdminName(null)
        setUser(null)
        return { success: false, message: errorBody?.message ?? "Invalid credentials." }
      }

      const data = (await response.json()) as { user: AuthUser }
      setIsLoggedIn(true)
      setAdminName(data.user.name)
      setUser(data.user)
      return { success: true }
    } catch (error) {
      console.error("Login request failed", error)
      setIsLoggedIn(false)
      setAdminName(null)
      setUser(null)
      return { success: false, message: "Unable to login. Please try again." }
    }
  }, [])

  const logout = () => {
    setIsLoggedIn(false)
    setAdminName(null)
    setUser(null)
    void fetch("/api/auth/logout", { method: "POST", credentials: "include" })
  }

  return (
    <AuthContext.Provider value={{ isLoggedIn, adminName, user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}
