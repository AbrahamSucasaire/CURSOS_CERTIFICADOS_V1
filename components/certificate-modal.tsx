"use client"

import { useRef, useState, useMemo, useEffect } from "react"
import { toPng } from "html-to-image"
import { Download, FileText } from "lucide-react"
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
}

export default function CertificateModal({ isOpen, onClose, certificateData }: CertificateModalProps) {
  const { t } = useLanguage()
  const [isDownloading, setIsDownloading] = useState(false)
  const previewRef = useRef<HTMLDivElement | null>(null)
  const [scale, setScale] = useState(1)

  // Auto-scale canvas to available viewport (width and height) while preserving base A4 landscape resolution for download
  useEffect(() => {
    const updateScale = () => {
      if (typeof window === "undefined") return
      const baseWidth = 1400
      const baseHeight = (1400 * 210) / 297
      const availableW = Math.max(320, window.innerWidth - 120) // allow dialog padding
      const availableH = Math.max(320, window.innerHeight - 240) // leave room for header/actions
      const next = Math.min(1, availableW / baseWidth, availableH / baseHeight)
      setScale(next)
    }
    updateScale()
    window.addEventListener("resize", updateScale)
    return () => window.removeEventListener("resize", updateScale)
  }, [])

  const template = useMemo(() => {
    const cfg = certificateData?.templateConfig || {}
    return {
      backgroundImage: cfg.backgroundImage || undefined,
      backgroundUrl: (!cfg.backgroundImage && cfg.backgroundUrl) ? cfg.backgroundUrl : undefined,
      fontFamily: cfg.fontFamily || "Inter",
      textColor: cfg.textColor || "#0f172a",
      accentColor: cfg.accentColor || "#2563eb",
      namePosition: cfg.namePosition || { x: 50, y: 50 },
      rolePosition: cfg.rolePosition || { x: 50, y: 60 },
      nameFontSize: cfg.nameFontSize || 28,
      roleFontSize: cfg.roleFontSize || 16,
      roleLabel: cfg.roleLabel || (certificateData?.role === "SPEAKER" ? t("speaker") : t("assistant")),
    }
  }, [certificateData?.role, certificateData?.templateConfig, t])

  const handleDownload = async () => {
    if (!certificateData || !previewRef.current) {
      return
    }

    setIsDownloading(true)
    try {
      const image = await toPng(previewRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: "#ffffff",
      })
      const anchor = document.createElement("a")
      const baseName = (certificateData.certificateNumber || `${certificateData.studentName}-${certificateData.courseName}` || "certificate")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")

      anchor.href = image
      anchor.download = `${baseName || "certificate"}.png`
      document.body.appendChild(anchor)
      anchor.click()
      document.body.removeChild(anchor)

      toast({
        title: t("certificateDownloadReady"),
        description: t("certificateDownloadReadyDescription"),
      })
    } catch (error) {
      console.error("[CertificateModal] Failed to download certificate", error)
      toast({
        variant: "destructive",
        title: t("certificateDownloadError"),
        description: t("certificateDownloadErrorDescription"),
      })
    } finally {
      setIsDownloading(false)
    }
  }

  if (!certificateData) return null

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-[98vw] max-h-[98vh] overflow-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            {t("certificateDetailsTitle")}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          <div className="w-full h-full overflow-auto flex items-center justify-center">
            <div
              className="relative"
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
                      textShadow: "0 1px 4px rgba(0,0,0,0.35)",
                      whiteSpace: "nowrap",
                      fontSize: `${template.nameFontSize}px`,
                    }}
                  >
                    {certificateData.studentName}
                  </p>
                  <p
                    className="absolute font-semibold uppercase drop-shadow text-center"
                    style={{
                      left: `${template.rolePosition.x}%`,
                      top: `${template.rolePosition.y}%`,
                      transform: "translate(-50%, -50%)",
                      color: template.accentColor,
                      textShadow: "0 1px 4px rgba(0,0,0,0.35)",
                      whiteSpace: "nowrap",
                      fontSize: `${template.roleFontSize}px`,
                    }}
                  >
                    {template.roleLabel}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <Button onClick={handleDownload} disabled={isDownloading} className="flex-1 gap-2" size="lg">
              <Download className="w-4 h-4" />
              {isDownloading ? t("downloading") : t("downloadCertificate")}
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
