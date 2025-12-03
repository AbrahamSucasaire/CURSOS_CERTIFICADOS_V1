"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Menu, X, BookOpen, LogOut, Moon, Sun, Globe } from "lucide-react"
import { useState } from "react"
import { useAuth } from "@/context/auth-context"
import { useLanguage } from "@/context/language-context"
import { useTheme } from "@/context/theme-context"
import LoginModal from "./login-modal"
import CertificateVerification from "@/components/certificate-verification"
import CertificateModal from "@/components/certificate-modal"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type CertificateData = {
  studentName: string
  courseName: string
  completionDate: string
  certificateNumber: string
}

export default function Header() {
  const pathname = usePathname()
  const isAdminPage = pathname === "/admin"
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [loginModalOpen, setLoginModalOpen] = useState(false)
  const [verifyModalOpen, setVerifyModalOpen] = useState(false)
  const [certificateModalOpen, setCertificateModalOpen] = useState(false)
  const [selectedCertificate, setSelectedCertificate] = useState<CertificateData | null>(null)
  const { isLoggedIn, adminName, logout } = useAuth()
  const { language, setLanguage, t } = useLanguage()
  const { theme, toggleTheme } = useTheme()

  const handleLogout = () => {
    logout()
    setMobileMenuOpen(false)
  }

  const handleOpenVerification = () => {
    setVerifyModalOpen(true)
    setMobileMenuOpen(false)
  }

  const handleCertificateVerified = (certificate: {
    studentName: string
    courseName: string
    completionDate: string
    certificateNumber: string
  }) => {
    setSelectedCertificate(certificate)
    setVerifyModalOpen(false)
    setCertificateModalOpen(true)
  }

  const handleCloseCertificateModal = () => {
    setCertificateModalOpen(false)
    setSelectedCertificate(null)
  }

  return (
    <>
      <header className="sticky top-0 z-50 bg-background/30 backdrop-blur-xl border-b border-white/10 dark:border-white/5">
        <nav className="max-w-6xl mx-auto px-4 md:px-8 py-4 flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 font-bold text-xl text-primary hover:opacity-80 transition-opacity"
          >
            <BookOpen className="w-6 h-6" />
            Si Educational
          </Link>

          <div className="hidden md:flex items-center gap-6">
            <Link href="/" className="text-foreground hover:text-primary transition-colors font-medium">
              {t("nav.home")}
            </Link>
            <Link href="/courses" className="text-foreground hover:text-primary transition-colors font-medium">
              {t("nav.courses")}
            </Link>
            <Link href="/about" className="text-foreground hover:text-primary transition-colors font-medium">
              {t("nav.about")}
            </Link>
            <button
              type="button"
              onClick={handleOpenVerification}
              className="text-foreground hover:text-primary transition-colors font-medium"
            >
              {t("nav.verificar")}
            </button>

            <div className="flex items-center gap-2 pl-4 border-l border-border">
              <button
                onClick={() => setLanguage(language === "es" ? "en" : "es")}
                className="p-2 hover:bg-white/10 rounded-lg transition-colors text-foreground"
                title="Toggle language"
              >
                <Globe className="w-5 h-5" />
                <span className="text-xs ml-1 font-medium">{language.toUpperCase()}</span>
              </button>
              <button
                onClick={toggleTheme}
                className="p-2 hover:bg-white/10 rounded-lg transition-colors text-foreground"
                title="Toggle dark mode"
              >
                {theme === "light" ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
              </button>
            </div>

            {isAdminPage &&
              (isLoggedIn ? (
                <div className="flex items-center gap-4 pl-4 border-l border-border">
                  <span className="text-sm text-muted-foreground">
                    {t("nav.welcome")}, {adminName}
                  </span>
                  <button
                    onClick={handleLogout}
                    className="px-4 py-2 bg-destructive/10 text-destructive rounded-lg font-semibold hover:bg-destructive/20 transition-colors flex items-center gap-2"
                  >
                    <LogOut className="w-4 h-4" />
                    {t("nav.logout")}
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setLoginModalOpen(true)}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors"
                  data-admin-login
                >
                  {t("nav.admin")}
                </button>
              ))}
          </div>

          <button className="md:hidden" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="Toggle menu">
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </nav>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-card/50 backdrop-blur-xl border-t border-white/10 dark:border-white/5">
            <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col gap-4">
              <Link
                href="/"
                className="text-foreground hover:text-primary transition-colors font-medium"
                onClick={() => setMobileMenuOpen(false)}
              >
                {t("nav.home")}
              </Link>
              <Link
                href="/courses"
                className="text-foreground hover:text-primary transition-colors font-medium"
                onClick={() => setMobileMenuOpen(false)}
              >
                {t("nav.courses")}
              </Link>
              <Link
                href="/about"
                className="text-foreground hover:text-primary transition-colors font-medium"
                onClick={() => setMobileMenuOpen(false)}
              >
                {t("nav.about")}
              </Link>
              <button
                type="button"
                onClick={handleOpenVerification}
                className="text-left text-foreground hover:text-primary transition-colors font-medium"
              >
                {t("nav.verificar")}
              </button>

              <div className="flex gap-2 pt-2 border-t border-border">
                <button
                  onClick={() => setLanguage(language === "es" ? "en" : "es")}
                  className="flex-1 p-2 hover:bg-white/10 rounded-lg transition-colors text-foreground flex items-center justify-center gap-2"
                >
                  <Globe className="w-5 h-5" />
                  {language.toUpperCase()}
                </button>
                <button
                  onClick={toggleTheme}
                  className="flex-1 p-2 hover:bg-white/10 rounded-lg transition-colors text-foreground flex items-center justify-center gap-2"
                >
                  {theme === "light" ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
                </button>
              </div>

              {isAdminPage &&
                (isLoggedIn ? (
                  <button
                    onClick={handleLogout}
                    className="px-4 py-2 bg-destructive/10 text-destructive rounded-lg font-semibold hover:bg-destructive/20 transition-colors flex items-center justify-center gap-2 w-full"
                  >
                    <LogOut className="w-4 h-4" />
                    {t("nav.logout")}
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setLoginModalOpen(true)
                      setMobileMenuOpen(false)
                    }}
                    className="px-4 py-2 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors w-full"
                    data-admin-login
                  >
                    {t("nav.admin")}
                  </button>
                ))}
            </div>
          </div>
        )}
      </header>

      <LoginModal isOpen={loginModalOpen} onClose={() => setLoginModalOpen(false)} />

      <Dialog open={verifyModalOpen} onOpenChange={setVerifyModalOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t("verifyYourCertificate")}</DialogTitle>
          </DialogHeader>
          <CertificateVerification
            onVerified={(certificate) =>
              handleCertificateVerified({
                studentName: certificate.studentName,
                courseName: certificate.courseName,
                completionDate: certificate.completionDate,
                certificateNumber: certificate.certificateNumber,
              })
            }
          />
        </DialogContent>
      </Dialog>

      <CertificateModal
        isOpen={certificateModalOpen && !!selectedCertificate}
        onClose={handleCloseCertificateModal}
        certificateData={selectedCertificate ?? undefined}
      />
    </>
  )
}
