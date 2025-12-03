"use client"

import type React from "react"

import Header from "@/components/header"

export function LayoutWrapper({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      {children}
    </>
  )
}
