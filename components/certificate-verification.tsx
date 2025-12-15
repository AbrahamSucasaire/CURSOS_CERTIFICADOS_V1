"use client"

import type React from "react"
import { useLanguage } from "@/context/language-context"
import { useState } from "react"
import { Search, CheckCircle, AlertCircle, FileCheck, Eye, Loader2 } from "lucide-react"

interface Certificate {
  id: string
  studentName: string
  dni: string
  courseName: string
  completionDate: string
  certificateNumber: string
  status: "verified" | "pending" | "invalid"
  role?: string
  templateConfig?: any
}

interface CertificateVerificationProps {
  onVerified?: (certificateData: Certificate) => void
}

export default function CertificateVerification({ onVerified }: CertificateVerificationProps) {
  const { t } = useLanguage()
  const [dni, setDni] = useState("")
  const [searchResult, setSearchResult] = useState<Certificate | null>(null)
  const [hasSearched, setHasSearched] = useState(false)
  const [isSearching, setIsSearching] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSearching(true)
    setHasSearched(true)
    setErrorMessage(null)

    try {
      const response = await fetch(`/api/certificates?dni=${dni}`)
      if (!response.ok) {
        throw new Error("Failed to verify certificate")
      }

      const data = await response.json()
      if (data.certificate) {
        const normalized: Certificate = {
          ...data.certificate,
          completionDate: new Date(data.certificate.completionDate).toLocaleDateString(),
          status: (data.certificate.status ?? "verified").toLowerCase(),
          role: data.certificate.role,
          templateConfig: data.certificate.templateConfig ?? null,
        }
        setSearchResult(normalized)
      } else {
        setSearchResult(null)
      }
    } catch (error) {
      console.error("Certificate verification failed", error)
      setErrorMessage(t("pleaseCheckDNI"))
      setSearchResult(null)
    } finally {
      setIsSearching(false)
    }
  }

  const handleViewCertificate = () => {
    if (searchResult && onVerified) {
      onVerified(searchResult)
    }
  }

  return (
    <div className="w-full">
      <div className="max-w-2xl mx-auto">
        {/* Search Form */}
        {!hasSearched && (
          <div className="bg-card rounded-lg border border-border p-8 mb-6">
            <h2 className="text-2xl font-bold text-foreground mb-2">{t("verifyYourCertificate")}</h2>
            <p className="text-muted-foreground mb-6">{t("enterYourDNI")}</p>

            <form onSubmit={handleSearch} className="space-y-4">
              <div>
                <label htmlFor="dni" className="block text-sm font-semibold text-foreground mb-2">
                  {t("nationalID")}
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    id="dni"
                    type="text"
                    value={dni}
                    onChange={(e) => setDni(e.target.value.replace(/\D/g, "").slice(0, 8))}
                    placeholder={t("enter8DigitDNI")}
                    className="w-full pl-10 pr-4 py-3 bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary transition-all"
                    maxLength={8}
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSearching || dni.length < 8}
                className="w-full py-3 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSearching ? t("searching") : t("searchCertificate")}
              </button>
            </form>
          </div>
        )}

        {/* Search Results */}
        {hasSearched && (
          <>
            {isSearching ? (
              <div className="bg-card rounded-lg border border-border p-8 mb-6 flex flex-col items-center gap-4 text-center">
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                  <Loader2 className="h-6 w-6 text-primary animate-spin" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-foreground">{t("searching")}</h3>
                  <p className="text-sm text-muted-foreground">{t("searchCertificate")}</p>
                </div>
              </div>
            ) : searchResult ? (
              <div className="bg-card rounded-lg border-2 border-green-500/50 p-8 space-y-6">
                <div className="flex items-start gap-4">
                  <CheckCircle className="w-8 h-8 text-green-500 flex-shrink-0 mt-1" />
                  <div>
                    <h3 className="text-lg font-bold text-foreground">{t("certificateFound")}</h3>
                    <p className="text-muted-foreground">{t("certificateVerified")}</p>
                  </div>
                </div>

                <div className="bg-background rounded-lg p-6 space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground mb-1">{t("studentName")}</p>
                      <p className="text-foreground font-semibold">{searchResult.studentName}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground mb-1">{t("dni")}</p>
                      <p className="text-foreground font-semibold">{searchResult.dni}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground mb-1">{t("course")}</p>
                      <p className="text-foreground font-semibold">{searchResult.courseName}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground mb-1">{t("completionDate")}</p>
                      <p className="text-foreground font-semibold">{searchResult.completionDate}</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-xs font-semibold text-muted-foreground mb-1">{t("certificateNumber")}</p>
                      <p className="text-foreground font-mono font-semibold text-lg">
                        {searchResult.certificateNumber}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between p-4 bg-green-500/10 rounded-lg border border-green-500/20">
                  <div className="flex items-center gap-2">
                    <FileCheck className="w-5 h-5 text-green-500" />
                    <span className="text-sm font-semibold text-green-700 dark:text-green-400">
                      {t("validCertificate")}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">ID: {searchResult.id}</span>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={handleViewCertificate}
                    className="flex-1 py-3 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors flex items-center justify-center gap-2"
                  >
                    <Eye className="w-4 h-4" />
                    {t("viewCertificate")}
                  </button>
                  <button
                    onClick={() => {
                      setDni("")
                      setSearchResult(null)
                      setHasSearched(false)
                      setErrorMessage(null)
                    }}
                    className="flex-1 py-3 bg-background border border-border rounded-lg text-foreground hover:bg-background/80 transition-colors font-semibold"
                  >
                    {t("searchAnother")}
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-card rounded-lg border-2 border-amber-500/50 p-8 space-y-4">
                <div className="flex items-start gap-4">
                  <AlertCircle className="w-8 h-8 text-amber-500 flex-shrink-0 mt-1" />
                  <div>
                    <h3 className="text-lg font-bold text-foreground">{t("certificateNotFound")}</h3>
                    <p className="text-muted-foreground">
                      {t("noCertificateFound")} {dni}
                    </p>
                  </div>
                </div>

                <div className="space-y-3 bg-background rounded-lg p-4">
                  <p className="text-sm text-muted-foreground">{t("pleaseCheckDNI")}</p>
                  <ul className="text-sm text-muted-foreground list-disc list-inside space-y-2">
                    <li>{t("verifyDNICorrect")}</li>
                    <li>{t("ensureCompleted")}</li>
                    <li>{t("contactSupport")}</li>
                  </ul>
                </div>

                <div className="space-y-3">
                  <button
                    onClick={() => {
                      setDni("")
                      setSearchResult(null)
                      setHasSearched(false)
                      setErrorMessage(null)
                    }}
                    className="w-full py-2 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors"
                  >
                    {t("tryAnotherSearch")}
                  </button>
                  {errorMessage && <p className="text-sm text-destructive text-center">{errorMessage}</p>}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
