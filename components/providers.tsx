"use client"

import type React from "react"
import { AuthProvider } from "@/context/auth-context"
import { LanguageProvider } from "@/context/language-context"
import { ThemeProvider } from "@/context/theme-context"
import { HeaderClient } from "@/components/header-client"

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <HeaderClient />
          {children}
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  )
}
