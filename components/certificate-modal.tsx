"use client"

import { useLanguage } from "@/context/language-context"
import { useRef, useState } from "react"
import { toPng } from "html-to-image"
import { Download, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { toast } from "@/components/ui/use-toast"

interface CertificateModalProps {
  isOpen: boolean
  onClose: () => void
  certificateData?: {
    studentName: string
    courseName: string
    completionDate: string
    certificateNumber: string
  }
}

export default function CertificateModal({ isOpen, onClose, certificateData }: CertificateModalProps) {
  const { t } = useLanguage()
  const [isDownloading, setIsDownloading] = useState(false)
  const previewRef = useRef<HTMLDivElement | null>(null)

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
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            {t("certificateDetailsTitle")}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {/* Certificate Preview */}
          <div
            ref={previewRef}
            className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950 dark:to-indigo-950 rounded-lg p-8 border-2 border-blue-200 dark:border-blue-800"
          >
            <div className="text-center space-y-6">
              <div>
                <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-300 mb-2 tracking-widest">
                  {t("certificateCompletionHeading")}
                </h3>
                <h2 className="text-3xl font-bold text-slate-900 dark:text-white">{certificateData.certificateNumber}</h2>
              </div>

              <div className="space-y-4 text-left">
                <div className="flex justify-between items-start py-3 border-b border-blue-200 dark:border-blue-800">
                  <span className="text-sm font-semibold text-slate-500 dark:text-slate-300">{t("studentName")}</span>
                  <span className="text-slate-900 dark:text-white font-semibold">{certificateData.studentName}</span>
                </div>
                <div className="flex justify-between items-start py-3 border-b border-blue-200 dark:border-blue-800">
                  <span className="text-sm font-semibold text-slate-500 dark:text-slate-300">{t("course")}</span>
                  <span className="text-slate-900 dark:text-white font-semibold text-right">{certificateData.courseName}</span>
                </div>
                <div className="flex justify-between items-start py-3">
                  <span className="text-sm font-semibold text-slate-500 dark:text-slate-300">{t("completionDate")}</span>
                  <span className="text-slate-900 dark:text-white font-semibold">{certificateData.completionDate}</span>
                </div>
              </div>

              <div className="pt-4 text-xs text-slate-500 dark:text-slate-300">{t("certificateDisclaimer")}</div>
            </div>
          </div>

          {/* Action Buttons */}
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
