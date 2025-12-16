"use client"

import { useRef, useState, useMemo, useEffect, useCallback } from "react"
import { toPng } from "html-to-image"
import { FileText, Printer, Info } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { toast } from "@/components/ui/use-toast"
import { useLanguage } from "@/context/language-context"

interface CertificateModalProps {
  isOpen: boolean
  onClose: () => void
  certificateData?: {
    studentName: string
    courseName: string
    completionDate: string
    certificateNumber: string
    role?: string | null
    templateConfig?: Record<string, any> | null
  }
  /** When true, trigger an automatic PDF download once the modal opens */
  autoDownload?: boolean
  /**
   * When true, resolve relative asset paths (backgrounds) to absolute URLs using window.location.
   * Use this for public verification where the modal runs in the landing page.
   */
  resolveAssets?: boolean
}

export default function CertificateModal({ isOpen, onClose, certificateData, resolveAssets = true, autoDownload = false }: CertificateModalProps) {
  const { t } = useLanguage()
  const [isPrinting, setIsPrinting] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const previewRef = useRef<HTMLDivElement | null>(null)
  const [scale, setScale] = useState(1)
  const downloadTriggeredRef = useRef(false)
  const resolveAssetUrl = useCallback(
    (url?: string | null) => {
      if (!resolveAssets) return url || undefined
      if (!url) return undefined
      // If a full URL was saved with a different origin (e.g., localhost in prod), rewrite to current origin for same path
      if (typeof window !== "undefined" && url.startsWith("http")) {
        try {
          const u = new URL(url)
          if (u.pathname.startsWith("/certificates/")) {
            return `${window.location.origin}${u.pathname}`
          }
        } catch {
          // ignore parse errors
        }
        return url
      }
      if (url.startsWith("data:")) return url
      if (typeof window === "undefined") return url
      return `${window.location.origin}${url.startsWith("/") ? url : `/${url}`}`
    },
    [resolveAssets],
  )

  // Auto-scale canvas to available viewport (width and height) while preserving base A4 landscape resolution for download
  useEffect(() => {
    const updateScale = () => {
      if (typeof window === "undefined") return
      const baseWidth = 1400
      const baseHeight = (1400 * 210) / 297
      const availableW = Math.max(320, window.innerWidth - 8)
      // Reserve extra space for header, info toggle, and sticky actions to avoid cutting the preview
      const availableH = Math.max(320, window.innerHeight - 220)
      const next = Math.min(1, availableW / baseWidth, availableH / baseHeight)
      setScale(next)
    }
    updateScale()
    window.addEventListener("resize", updateScale)
    return () => window.removeEventListener("resize", updateScale)
  }, [])

  const template = useMemo(() => {
    const cfg = certificateData?.templateConfig || {}
    const resolvedBg = resolveAssetUrl(cfg.backgroundImage ?? cfg.backgroundUrl) || cfg.backgroundUrl || cfg.backgroundImage
    const studentNameUpper = (certificateData?.studentName || "").toUpperCase()
    const roleLabelResolved = cfg.roleLabel || (certificateData?.role === "SPEAKER" ? t("speaker") : t("assistant"))
    return {
      backgroundImage: resolvedBg || cfg.backgroundImage || cfg.backgroundUrl || undefined,
      backgroundUrl: resolvedBg || cfg.backgroundUrl || cfg.backgroundImage || undefined,
      fontFamily: cfg.fontFamily || "Inter",
      textColor: cfg.textColor || "#0f172a",
      accentColor: cfg.accentColor || "#2563eb",
      namePosition: cfg.namePosition || { x: 50, y: 50 },
      rolePosition: cfg.rolePosition || { x: 50, y: 60 },
      nameFontSize: cfg.nameFontSize || 28,
      roleFontSize: cfg.roleFontSize || 16,
      qrPosition: cfg.qrPosition || { x: 13, y: 54 },
      qrSize: cfg.qrSize || 220,
      roleLabel: roleLabelResolved,
      nameUpper: studentNameUpper,
    }
  }, [certificateData?.studentName, certificateData?.role, certificateData?.templateConfig, resolveAssetUrl, t])

  const handlePrintPdf = async () => {
    if (!certificateData || !previewRef.current) {
      return
    }

    setIsPrinting(true)
    try {
      const image = await toPng(previewRef.current, {
        cacheBust: true,
        pixelRatio: 4,
        backgroundColor: "#ffffff",
        fetchRequestInit: { mode: "cors", credentials: "omit" },
        imagePlaceholder: "data:image/png;base64,iVBORw0KGgo=", // tiny transparent placeholder to avoid null images
      })

      // Use hidden iframe to avoid popup blockers and still trigger print
      const iframe = document.createElement("iframe")
      iframe.style.position = "fixed"
      iframe.style.right = "0"
      iframe.style.bottom = "0"
      iframe.style.width = "0"
      iframe.style.height = "0"
      iframe.style.border = "0"
      document.body.appendChild(iframe)

      const doc = iframe.contentDocument || iframe.contentWindow?.document
      if (!doc) throw new Error("iframe_document_unavailable")

      doc.open()
      doc.write(`
        <html>
          <head>
            <style>
              @page { size: A4 landscape; margin: 0; }
              body { margin: 0; padding: 0; display: flex; align-items: center; justify-content: center; background: #fff; }
              img { width: 100%; height: auto; }
              .page { width: 100vw; height: 100vh; display: flex; align-items: center; justify-content: center; }
            </style>
          </head>
          <body>
            <div class="page">
              <img id="cert-img" src="${image}" alt="certificate" />
            </div>
          </body>
        </html>
      `)
      doc.close()

      const img = doc.getElementById("cert-img") as HTMLImageElement | null
      if (img) {
        img.onload = () => {
          iframe.contentWindow?.focus()
          iframe.contentWindow?.print()
          setTimeout(() => {
            iframe.remove()
          }, 500)
        }
        img.onerror = () => {
          iframe.remove()
          throw new Error("image_load_failed")
        }
      }
    } catch (error: any) {
      console.error("[CertificateModal] Failed to generate PDF", error)
      // Fallback: download PNG to avoid blocking user when popup or CORS fails
      try {
        if (previewRef.current) {
          const fallbackImage = await toPng(previewRef.current, { cacheBust: true, pixelRatio: 2, backgroundColor: "#ffffff" })
          const anchor = document.createElement("a")
          const baseName = (certificateData.certificateNumber || `${certificateData.studentName}-${certificateData.courseName}` || "certificate")
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "")
          anchor.href = fallbackImage
          anchor.download = `${baseName || "certificate"}.png`
          document.body.appendChild(anchor)
          anchor.click()
          document.body.removeChild(anchor)
        }
      } catch (fallbackError) {
        console.error("[CertificateModal] Fallback download failed", fallbackError)
      }
      if (document && document.activeElement instanceof HTMLIFrameElement) {
        try { document.activeElement.remove() } catch (_) {}
      }
      toast({
        variant: "destructive",
        title: t("certificateDownloadError"),
        description: t("certificateDownloadErrorDescription"),
      })
    } finally {
      setIsPrinting(false)
    }
  }

  // Auto-download when requested (once per open)
  useEffect(() => {
    if (!isOpen || !autoDownload || !certificateData) {
      downloadTriggeredRef.current = false
      return
    }
    if (!downloadTriggeredRef.current) {
      downloadTriggeredRef.current = true
      handlePrintPdf().catch((err) => console.error("[CertificateModal] auto download failed", err))
    }
  }, [autoDownload, certificateData, isOpen])

  if (!certificateData) return null

  const info = {
    student: certificateData.studentName,
    course: certificateData.courseName,
    number: certificateData.certificateNumber,
    date: certificateData.completionDate,
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        className="fixed inset-0 m-0 !left-0 !top-0 !translate-x-0 !translate-y-0 !transform-none !max-w-none sm:!max-w-none !max-h-none w-screen h-screen !p-0 !gap-0 !rounded-none !flex !flex-col !overflow-hidden"
      >
        <DialogHeader className="px-4 md:px-6 pt-4 pb-1">
          <DialogTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            {t("certificateDetailsTitle")}
          </DialogTitle>
        </DialogHeader>

        <div className="relative flex-1 grid grid-rows-[1fr_auto] gap-3 md:gap-4 px-4 md:px-6 pb-4 md:pb-6 overflow-hidden">
          <div className="absolute left-4 top-[50px] md:top-[54px] z-50 flex flex-col items-start gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowInfo((v) => !v)}
              className="gap-2 text-xs"
            >
              <Info className="w-4 h-4" />
              {showInfo ? t("close") : t("viewCertificate")}
            </Button>
            {showInfo && (
              <div className="w-[280px] max-w-[90vw] grid gap-2 text-sm text-foreground bg-card border border-border rounded-lg p-3 shadow-lg">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-muted-foreground">{t("studentName")}</span>
                  <span className="font-semibold leading-tight">{template.nameUpper}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-muted-foreground">{t("course")}</span>
                  <span className="font-medium leading-tight">{info.course}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-muted-foreground">{t("completionDate")}</span>
                  <span>{info.date}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-muted-foreground">{t("certificateNumber")}</span>
                  <span className="font-mono text-[11px] leading-tight">{info.number}</span>
                </div>
              </div>
            )}
          </div>

          <div className="min-h-0 w-full bg-muted/40 rounded-lg px-2 md:px-4 pb-6 md:pb-10 pt-[30px] md:pt-[30px] overflow-auto flex items-start justify-center">
            <div
              className="relative shadow-xl border border-border bg-white"
              style={{
                width: "1400px",
                height: `${(1400 * 210) / 297}px`,
                transform: `scale(${scale})`,
                transformOrigin: "top left",
              }}
            >
              <div
                ref={previewRef}
                className="absolute inset-0 overflow-hidden"
                style={{
                  backgroundImage: template.backgroundImage
                    ? `url(${template.backgroundImage})`
                    : template.backgroundUrl
                    ? `url(${template.backgroundUrl})`
                    : undefined,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                  backgroundRepeat: "no-repeat",
                  fontFamily: template.fontFamily,
                  color: template.textColor,
                  width: "1400px",
                  height: `${(1400 * 210) / 297}px`,
                }}
              >
                <div className="absolute inset-0">
                  <p
                    className="absolute font-bold drop-shadow text-center"
                    style={{
                      left: `${template.namePosition.x}%`,
                      top: `${template.namePosition.y}%`,
                      transform: "translate(-50%, -50%)",
                      color: template.textColor,
                      whiteSpace: "nowrap",
                      fontSize: `${template.nameFontSize}px`,
                    }}
                  >
                    {template.nameUpper}
                  </p>
                  <p
                    className="absolute font-semibold uppercase drop-shadow text-center"
                    style={{
                      left: `${template.rolePosition.x}%`,
                      top: `${template.rolePosition.y}%`,
                      transform: "translate(-50%, -50%)",
                      color: template.accentColor,
                      whiteSpace: "nowrap",
                      fontSize: `${template.roleFontSize}px`,
                    }}
                  >
                    {template.roleLabel}
                  </p>
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=${template.qrSize}x${template.qrSize}&data=${encodeURIComponent(certificateData.certificateNumber)}`}
                    alt="certificate-qr"
                    className="absolute"
                    style={{
                      left: `${template.qrPosition.x}%`,
                      top: `${template.qrPosition.y}%`,
                      transform: "translate(-50%, -50%)",
                      width: `${template.qrSize}px`,
                      height: `${template.qrSize}px`,
                      objectFit: "contain",
                    }}
                    crossOrigin="anonymous"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="shrink-0 flex gap-3 sticky bottom-0 bg-background/95 backdrop-blur border-t border-border pt-3 pb-2 px-4 md:px-6">
            <Button onClick={handlePrintPdf} disabled={isPrinting} className="flex-1 gap-2" size="lg">
              <Printer className="w-4 h-4" />
              {isPrinting ? t("downloading") : `${t("downloadCertificate")} PDF`}
            </Button>
            <Button onClick={onClose} variant="outline" className="flex-1 bg-transparent" size="lg">
              {t("close")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
