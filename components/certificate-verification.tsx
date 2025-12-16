"use client"

import type React from "react"
import { useLanguage } from "@/context/language-context"
import { useEffect, useState } from "react"
import { Search, CheckCircle, AlertCircle, FileCheck, Eye, Loader2, Download } from "lucide-react"
import CertificateModal from "./certificate-modal"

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
  courseId?: number | string
}

interface CertificateVerificationProps {
  onVerified?: (certificateData: Certificate) => void
}

export default function CertificateVerification({ onVerified }: CertificateVerificationProps) {
  const { t } = useLanguage()
  const [dni, setDni] = useState("")
  const [searchResults, setSearchResults] = useState<Certificate[]>([])
  const [hasSearched, setHasSearched] = useState(false)
  const [isSearching, setIsSearching] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [selectedCertificate, setSelectedCertificate] = useState<Certificate | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [autoDownload, setAutoDownload] = useState(false)

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSearching(true)
    setHasSearched(true)
    setErrorMessage(null)

    try {
      const params = new URLSearchParams()
      params.set("dni", dni)

      const response = await fetch(`/api/certificates?${params.toString()}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        const msg = data?.message
        setErrorMessage(msg ? t("pleaseCheckDNI") : t("pleaseCheckDNI"))
        setSearchResults([])
        return
      }
      const list: Certificate[] = Array.isArray(data.certificates)
        ? data.certificates.map((c: any) => {
            let tpl = c.templateConfig ?? null
            if (typeof tpl === "string") {
              try {
                tpl = JSON.parse(tpl)
              } catch (err) {
                console.error("[certificate-verification] failed to parse templateConfig", err)
                tpl = null
              }
            }
            return {
              ...c,
              completionDate: new Date(c.completionDate).toLocaleDateString(),
              status: (c.status ?? "verified").toLowerCase(),
              role: c.role,
              courseId: c.courseId,
              templateConfig: tpl,
            }
          })
        : []

      setSearchResults(list)
      if (!list.length) {
        setErrorMessage(t("certificateNotFound"))
      }
    } catch (error) {
      console.error("Certificate verification failed", error)
      setErrorMessage(t("pleaseCheckDNI"))
      setSearchResults([])
    } finally {
      setIsSearching(false)
    }
  }

  const openCertificate = async (cert: Certificate, options?: { download?: boolean }) => {
    try {
      setAutoDownload(!!options?.download)
      const params = new URLSearchParams()
      // Mirror admin flow: fetch by course when possible, fallback to id or dni
      if (cert.courseId) {
        params.set("courseId", String(cert.courseId))
      } else if (cert.id) {
        params.set("id", cert.id)
      } else {
        params.set("dni", cert.dni)
      }

      const res = await fetch(`/api/certificates?${params.toString()}`)
      if (res.ok) {
        const data = await res.json().catch(() => ({}))
        const list = Array.isArray(data.certificates) ? data.certificates : []
        const match =
          list.find((c: any) => c.dni === cert.dni) || list.find((c: any) => c.id === cert.id) || (list.length ? list[0] : null)

        // Build the same shape the admin modal receives
        const hydrated = match
          ? {
              id: match.id,
              dni: match.dni,
              courseId: match.courseId,
              status: (match.status ?? "verified").toLowerCase(),
              studentName: match.studentName,
              courseName: match.courseName,
              completionDate: new Date(match.completionDate).toLocaleDateString(),
              certificateNumber: match.certificateNumber,
              role: match.role,
              templateConfig: match.templateConfig ?? null,
            }
          : cert

        let tpl = hydrated?.templateConfig ?? cert.templateConfig ?? null
        if (typeof tpl === "string") {
          try {
            tpl = JSON.parse(tpl)
          } catch (err) {
            tpl = cert.templateConfig ?? null
          }

          // If template lacks background, hydrate from certificate templates API (same as admin fallback)
          if ((!tpl || (typeof tpl === "object" && !tpl.backgroundUrl && !tpl.backgroundImage)) && hydrated.courseId) {
            try {
              const roleKey = (hydrated.role || "ASSISTANT").toUpperCase()
              const tplRes = await fetch(`/api/certificate-templates?courseId=${hydrated.courseId}&role=${roleKey}`)
              const tplData = await tplRes.json().catch(() => ({}))
              const tplList = Array.isArray(tplData.templates) ? tplData.templates : []
              const tplMatch = tplList.find((t: any) => (t.role || "ASSISTANT").toUpperCase() === roleKey)
              if (tplMatch) {
                tpl = {
                  backgroundUrl: tplMatch.backgroundUrl ?? null,
                  backgroundImage: tplMatch.config?.backgroundImage ?? null,
                  fontFamily: tplMatch.fontFamily ?? tpl?.fontFamily,
                  textColor: tplMatch.textColor ?? tpl?.textColor,
                  accentColor: tplMatch.accentColor ?? tpl?.accentColor,
                  ...(tplMatch.config || {}),
                }
              }
            } catch (tplErr) {
              console.error("[certificate-verification] hydrate template fallback failed", tplErr)
            }
          }
        }
        const fullCert = { ...hydrated, templateConfig: tpl } as Certificate
        setSelectedCertificate(fullCert)
        if (onVerified) onVerified(fullCert)
      } else {
        setSelectedCertificate(cert)
        if (onVerified) onVerified(cert)
      }
    } catch {
      setSelectedCertificate(cert)
      setAutoDownload(!!options?.download)
      if (onVerified) onVerified(cert)
    } finally {
      setShowModal(true)
    }
  }

  // Ensure template assets (including data URLs) are not re-prefixed in the modal
  const normalizeTemplate = (cert: Certificate | null): Certificate | null => {
    if (!cert) return cert
    const tpl = cert.templateConfig
    if (!tpl || typeof tpl !== "object") return cert
    const bg = tpl.backgroundImage ?? tpl.backgroundUrl
    if (bg && (bg as string).startsWith("data:")) {
      return { ...cert, templateConfig: { ...tpl, backgroundUrl: bg, backgroundImage: bg } }
    }
    return cert
  }

  return (
    <div className="w-full">
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6">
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
            ) : searchResults.length > 0 ? (
              <div className="bg-card rounded-lg border border-border p-4 md:p-5 space-y-3 shadow-sm">
                <div className="flex items-start gap-4">
                  <FileCheck className="w-8 h-8 text-green-500 flex-shrink-0 mt-1" />
                  <div>
                    <h3 className="text-lg font-bold text-foreground">{t("certificateFound")}</h3>
                    <p className="text-muted-foreground">{searchResults.length} {t("certificateFound")}</p>
                  </div>
                </div>

                  <div className="rounded-lg border border-border overflow-hidden">
                  <div className="overflow-auto max-h-[60vh]">
                    <table className="w-full text-xs">
                      <thead className="bg-background/80 border-b border-border sticky top-0 z-10">
                        <tr>
                            <th className="px-3 py-2 text-left text-foreground font-semibold whitespace-nowrap">{t("studentName")}</th>
                            <th className="px-3 py-2 text-left text-foreground font-semibold whitespace-nowrap">{t("dni")}</th>
                          <th className="px-3 py-2 text-left text-foreground font-semibold">{t("course")}</th>
                          <th className="px-3 py-2 text-left text-foreground font-semibold whitespace-nowrap">{t("completionDate")}</th>
                          <th className="px-3 py-2 text-left text-foreground font-semibold whitespace-nowrap">{t("certificateNumber")}</th>
                          <th className="px-3 py-2 text-right text-foreground font-semibold whitespace-nowrap">Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {searchResults.map((cert) => (
                          <tr key={cert.id} className="border-b border-border hover:bg-background/50 transition-colors">
                            <td className="px-3 py-2 text-foreground font-medium align-top whitespace-nowrap">{cert.studentName}</td>
                            <td className="px-3 py-2 text-muted-foreground align-top whitespace-nowrap">{cert.dni}</td>
                            <td className="px-3 py-2 text-foreground font-medium align-top max-w-[220px]">
                              <p className="leading-snug line-clamp-2">{cert.courseName}</p>
                            </td>
                            <td className="px-3 py-2 text-muted-foreground align-top whitespace-nowrap">{cert.completionDate}</td>
                            <td className="px-3 py-2 text-muted-foreground align-top">
                              <span className="text-[10px] font-mono break-all block max-w-[220px]">{cert.certificateNumber}</span>
                            </td>
                            <td className="px-3 py-2 text-right align-top">
                              <div className="flex flex-wrap justify-end gap-1.5">
                                <button
                                  onClick={() => {
                                    openCertificate(cert)
                                  }}
                                  className="px-2.5 py-1.5 text-xs bg-background border border-border rounded-lg hover:bg-muted flex items-center gap-1.5"
                                >
                                  <Eye className="w-4 h-4" /> {t("viewCertificate")}
                                </button>
                                <button
                                  onClick={() => {
                                    openCertificate(cert, { download: true })
                                  }}
                                  className="px-2.5 py-1.5 text-xs bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 flex items-center gap-1.5"
                                >
                                  <Download className="w-4 h-4" /> {t("downloadCertificate")}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    onClick={() => {
                      setDni("")
                      setSearchResults([])
                      setHasSearched(false)
                      setErrorMessage(null)
                    }}
                    className="py-3 px-4 bg-background border border-border rounded-lg text-foreground hover:bg-background/80 transition-colors font-semibold"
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
                      setSearchResults([])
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

      <CertificateModal
        key={selectedCertificate?.id || "no-cert"}
        isOpen={showModal && !!selectedCertificate}
        onClose={() => {
          setShowModal(false)
          setSelectedCertificate(null)
          setAutoDownload(false)
        }}
        certificateData={normalizeTemplate(selectedCertificate) || undefined}
        autoDownload={autoDownload}
        resolveAssets
      />
    </div>
  )
}
