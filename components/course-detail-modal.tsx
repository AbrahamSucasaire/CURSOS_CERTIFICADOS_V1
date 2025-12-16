"use client"

import { X, Users, CheckCircle2, Loader2, Search, Filter, SortAsc, SortDesc, BadgeCheck, Eye, Trash2, Edit3 } from "lucide-react"
import { useLanguage } from "@/context/language-context"
import type { CourseDetailPayload } from "@/lib/course-transformers"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import CertificateModal from "@/components/certificate-modal"

type CertificateTemplateDraft = {
  backgroundImage?: string | null
  backgroundUrl?: string | null
  fontFamily: string
  textColor: string
  accentColor: string
  namePosition: { x: number; y: number }
  rolePosition: { x: number; y: number }
  nameFontSize: number
  roleFontSize: number
  roleLabel: string
  qrPosition: { x: number; y: number }
  qrSize: number
}

interface CourseDetailModalProps {
  isOpen: boolean
  onClose: () => void
  detail: CourseDetailPayload | null
  isLoading: boolean
  onRetry: () => void
  formatCurrency: (value: number) => string
  formatDate: (value: string | null | undefined) => string
}

export default function CourseDetailModal({
  isOpen,
  onClose,
  detail,
  isLoading,
  onRetry,
  formatCurrency,
  formatDate,
}: CourseDetailModalProps) {
  const { t } = useLanguage()
  const [search, setSearch] = useState("")
  const [sortKey, setSortKey] = useState<"enrolledAt"|"progress"|"paid"|"name">("enrolledAt")
  const [sortDir, setSortDir] = useState<"asc"|"desc">("desc")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  // Hooks must be called unconditionally; compute lists regardless of isOpen
  const filtered = useMemo(() => {
    const list = detail?.enrollments || []
    const needle = search.trim().toLowerCase()
    const bySearch = needle
      ? list.filter(e => (
          e.studentName.toLowerCase().includes(needle) ||
          e.email.toLowerCase().includes(needle) ||
          e.dni.toLowerCase().includes(needle)
        ))
      : list
    const sorted = [...bySearch].sort((a,b) => {
      let av: number|string = 0, bv: number|string = 0
      if (sortKey === "enrolledAt") { av = new Date(a.enrolledAt).getTime(); bv = new Date(b.enrolledAt).getTime() }
      else if (sortKey === "progress") { av = a.progress; bv = b.progress }
      else if (sortKey === "paid") { av = a.hasPaid ? 1 : 0; bv = b.hasPaid ? 1 : 0 }
      else { av = a.studentName.toLowerCase(); bv = b.studentName.toLowerCase() }
      const cmp = av < bv ? -1 : av > bv ? 1 : 0
      return sortDir === "asc" ? cmp : -cmp
    })
    return sorted
  }, [detail?.enrollments, search, sortKey, sortDir])

  const totalPages = Math.max(1, Math.ceil((filtered.length || 0) / pageSize))
  const currentPage = Math.min(page, totalPages)
  const paged = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filtered.slice(start, start + pageSize)
  }, [filtered, currentPage, pageSize])

  const [generatingId, setGeneratingId] = useState<string | null>(null)
  const [viewingCertId, setViewingCertId] = useState<string | null>(null)
  const [showCertModal, setShowCertModal] = useState(false)
  const [certData, setCertData] = useState<any>(null)
  const [studentCertificates, setStudentCertificates] = useState<Map<string, boolean>>(new Map())
  const [certificatesByDni, setCertificatesByDni] = useState<Map<string, any>>(new Map())
  const [templates, setTemplates] = useState<Record<"ASSISTANT" | "SPEAKER", CertificateTemplateDraft>>({
    ASSISTANT: {
      backgroundImage: null,
      backgroundUrl: null,
      fontFamily: "Inter",
      textColor: "#0f172a",
      accentColor: "#2563eb",
      namePosition: { x: 50, y: 50 },
      rolePosition: { x: 50, y: 60 },
      nameFontSize: 28,
      roleFontSize: 16,
      roleLabel: "Asistente",
      qrPosition: { x: 13, y: 54 },
      qrSize: 220,
    },
    SPEAKER: {
      backgroundImage: null,
      backgroundUrl: null,
      fontFamily: "Inter",
      textColor: "#0f172a",
      accentColor: "#2563eb",
      namePosition: { x: 50, y: 50 },
      rolePosition: { x: 50, y: 60 },
      nameFontSize: 28,
      roleFontSize: 16,
      roleLabel: "Ponente",
      qrPosition: { x: 13, y: 54 },
      qrSize: 220,
    },
  })
  const [activeRole, setActiveRole] = useState<"ASSISTANT" | "SPEAKER">("ASSISTANT")
  const [loadingTemplates, setLoadingTemplates] = useState(false)
  const [controlsOpen, setControlsOpen] = useState(true)
  const [controlsVisible, setControlsVisible] = useState(false)
  const [controlsPos, setControlsPos] = useState({ x: 24, y: 24 })
  const [draggingControls, setDraggingControls] = useState(false)
  const [previewScale, setPreviewScale] = useState(1)
  const previewWrapperRef = useRef<HTMLDivElement | null>(null)
  const dragOffsetRef = useRef({ x: 0, y: 0 })
  const [colorInputs, setColorInputs] = useState({ accentColor: templates[activeRole].accentColor, textColor: templates[activeRole].textColor })
  const [saveStatus, setSaveStatus] = useState<{ state: "idle" | "loading" | "success" | "error"; message?: string }>({ state: "idle" })

  useEffect(() => {
    if (saveStatus.state === "success") {
      const id = setTimeout(() => setSaveStatus({ state: "idle" }), 5_000)
      return () => clearTimeout(id)
    }
  }, [saveStatus.state])

  // Persist last known good templates per course locally to avoid cache resets
  const readLocalTemplate = (courseId: number): Record<"ASSISTANT" | "SPEAKER", CertificateTemplateDraft> | null => {
    if (typeof window === "undefined") return null
    try {
      const raw = window.localStorage.getItem(`cert-templates-${courseId}`)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      if (!parsed || typeof parsed !== "object") return null
      return parsed
    } catch {
      return null
    }
  }

  const writeLocalTemplate = (courseId: number, value: Record<"ASSISTANT" | "SPEAKER", CertificateTemplateDraft>) => {
    if (typeof window === "undefined") return
    try {
      window.localStorage.setItem(`cert-templates-${courseId}`, JSON.stringify(value))
    } catch {
      // ignore quota/serialization errors
    }
  }

  const loadTemplates = useCallback(
    async (courseId: number, options?: { showSpinner?: boolean }) => {
      const showSpinner = options?.showSpinner !== false
      if (showSpinner) setLoadingTemplates(true)
      try {
        const res = await fetch(`/api/certificate-templates?courseId=${courseId}&_=${Date.now()}`, { cache: "no-store" })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data?.message || "template_error")

        const defaults = (seed?: Partial<CertificateTemplateDraft>, role: "ASSISTANT" | "SPEAKER" = "ASSISTANT"): CertificateTemplateDraft => ({
          backgroundImage: null,
          backgroundUrl: null,
          fontFamily: "Inter",
          textColor: "#0f172a",
          accentColor: "#2563eb",
          namePosition: { x: 50, y: 50 },
          rolePosition: { x: 50, y: 60 },
          nameFontSize: 28,
          roleFontSize: 16,
          roleLabel: role === "SPEAKER" ? "Ponente" : "Asistente",
          qrPosition: { x: 13, y: 54 },
          qrSize: 220,
          ...seed,
        })

        const next: Record<"ASSISTANT" | "SPEAKER", CertificateTemplateDraft> = {
          ASSISTANT: defaults(undefined, "ASSISTANT"),
          SPEAKER: defaults(undefined, "SPEAKER"),
        }

        const templatesList = Array.isArray(data.templates) ? data.templates : []

        templatesList.forEach((tpl: any) => {
          const role = (tpl.role || "ASSISTANT").toUpperCase() as "ASSISTANT" | "SPEAKER"
          if (role === "ASSISTANT" || role === "SPEAKER") {
            next[role] = defaults({
              backgroundUrl: tpl.backgroundUrl ?? null,
              backgroundImage: tpl.config?.backgroundImage ?? null,
              fontFamily: tpl.fontFamily ?? "Inter",
              textColor: tpl.textColor ?? "#0f172a",
              accentColor: tpl.accentColor ?? "#2563eb",
              namePosition: tpl.config?.namePosition ?? { x: 50, y: 50 },
              rolePosition: tpl.config?.rolePosition ?? { x: 50, y: 60 },
              nameFontSize: tpl.config?.nameFontSize ?? 28,
              roleFontSize: tpl.config?.roleFontSize ?? 16,
              roleLabel: tpl.config?.roleLabel ?? (role === "SPEAKER" ? "Ponente" : "Asistente"),
              qrPosition: tpl.config?.qrPosition ?? { x: 88, y: 82 },
              qrSize: tpl.config?.qrSize ?? 110,
            }, role)
          }
        })

        if (templatesList.length === 0) {
          const cached = readLocalTemplate(courseId)
          if (cached) {
            setTemplates(cached)
            writeLocalTemplate(courseId, cached)
          } else {
            setTemplates(next)
          }
        } else {
          setTemplates(next)
          writeLocalTemplate(courseId, next)
        }
      } catch (error: any) {
        // fallback to last known local copy if server failed
        const cached = readLocalTemplate(courseId)
        if (cached) {
          setTemplates(cached)
          toast.error(t("errorLoadingDetails"), { description: "Usando la última copia local" })
        } else {
          toast.error(t("errorLoadingDetails"), { description: error?.message })
        }
      } finally {
        if (showSpinner) setLoadingTemplates(false)
      }
    },
    [t],
  )

  // Load certificates for the current course to map existence by DNI
  useEffect(() => {
    const loadCertificates = async () => {
      try {
        if (!detail?.id) return
        const courseId = Number(detail.id)
        const res = await fetch(`/api/certificates?courseId=${courseId}`)
        const data = await res.json().catch(() => ({}))
        if (!res.ok) return
        const list = data.certificates || []
        const map = new Map<string, boolean>()
        const detailMap = new Map<string, any>()
        for (const c of list) {
          map.set(c.dni, true)
          detailMap.set(c.dni, c)
        }
        setStudentCertificates(map)
        setCertificatesByDni(detailMap)
      } catch {
        // silent fail; UI still allows manual actions
      }
    }
    loadCertificates()
  }, [detail?.id])

  useEffect(() => {
    if (!detail?.id) return
    loadTemplates(Number(detail.id))
  }, [detail?.id, loadTemplates])

  useEffect(() => {
    if (isOpen && detail?.id) {
      loadTemplates(Number(detail.id))
    }
  }, [isOpen, detail?.id, loadTemplates])

  // Scale live preview to match certificate modal base canvas while fitting sidebar width
  useEffect(() => {
    const handleResize = () => {
      const baseWidth = 1400
      const width = previewWrapperRef.current?.offsetWidth ?? baseWidth
      const next = Math.min(1, width / baseWidth)
      setPreviewScale(next)
    }
    handleResize()
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  // Drag floating controls across the full modal viewport
  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (!draggingControls) return
      const bubbleWidth = Math.min(520, window.innerWidth * 0.9)
      const bubbleHeight = Math.min(620, window.innerHeight * 0.9)
      const x = e.clientX - dragOffsetRef.current.x
      const y = e.clientY - dragOffsetRef.current.y
      setControlsPos({
        x: Math.max(8, Math.min(window.innerWidth - bubbleWidth - 8, x)),
        y: Math.max(8, Math.min(window.innerHeight - bubbleHeight - 8, y)),
      })
    }

    const handleUp = () => setDraggingControls(false)

    window.addEventListener("mousemove", handleMove)
    window.addEventListener("mouseup", handleUp)
    return () => {
      window.removeEventListener("mousemove", handleMove)
      window.removeEventListener("mouseup", handleUp)
    }
  }, [draggingControls])

  const viewCertificate = async (enrollment: NonNullable<CourseDetailPayload["enrollments"]>[number]) => {
    try {
      setViewingCertId(enrollment.id)
      const courseId = Number(detail?.id)
      console.log('[viewCertificate] Fetching certificate for:', { dni: enrollment.dni, courseId })
      
      const res = await fetch(`/api/certificates?courseId=${courseId}`)
      const data = await res.json()
      console.log('[viewCertificate] API response:', data)
      
      if (!res.ok) {
        console.error('[viewCertificate] API error:', data)
        toast.error(t("errorLoadingDetails"), { description: data?.message })
        return
      }
      
      // Find certificate for this specific student
      const certificates = data.certificates || []
      const cert = certificates.find((c: any) => c.dni === enrollment.dni)
      
      if (!cert) {
        console.log('[viewCertificate] No certificate found for DNI:', enrollment.dni)
        toast.warning(t("noCertificateFound"), { description: t("generateCertificateFirst") })
        return
      }
      
      console.log('[viewCertificate] Certificate found:', cert)

      // Ensure templateConfig is parsed and hydrated (in case API sent string or missing background)
      let tpl: any = cert.templateConfig ?? null
      if (typeof tpl === "string") {
        try {
          tpl = JSON.parse(tpl)
        } catch (err) {
          console.error('[viewCertificate] Failed to parse templateConfig, using null', err)
          tpl = null
        }
      }

      if (!tpl || (typeof tpl === "object" && !tpl.backgroundUrl && !tpl.backgroundImage)) {
        try {
          const tplRes = await fetch(`/api/certificate-templates?courseId=${courseId}&role=${cert.role || 'ASSISTANT'}`)
          const tplData = await tplRes.json().catch(() => ({}))
          const tplList = Array.isArray(tplData.templates) ? tplData.templates : []
          const roleKey = (cert.role || 'ASSISTANT').toUpperCase()
          const tplMatch = tplList.find((t: any) => (t.role || 'ASSISTANT').toUpperCase() === roleKey)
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
          console.error('[viewCertificate] Failed to hydrate template from certificate-templates', tplErr)
        }
      }

      const certData = {
        studentName: cert.studentName,
        courseName: cert.courseName,
        completionDate: new Date(cert.completionDate).toLocaleDateString(),
        certificateNumber: cert.certificateNumber,
        role: cert.role,
        templateConfig: tpl ?? null,
      }
      console.log('[viewCertificate] Setting cert data:', certData)
      setCertData(certData)
      setShowCertModal(true)
      console.log('[viewCertificate] Modal should open now')
    } catch (e: any) {
      console.error('[viewCertificate] Error:', e)
      toast.error(t("errorLoadingDetails"), { description: e.message })
    } finally {
      setViewingCertId(null)
    }
  }

  const generateCertificate = async (enrollment: NonNullable<CourseDetailPayload["enrollments"]>[number]) => {
    try {
      setGeneratingId(enrollment.id)
      toast.dismiss()
      const courseId = Number(detail?.id)
      // Prevent duplicate generation if already recorded
      if (studentCertificates.get(enrollment.dni)) {
        toast.warning(t("certificateAlreadyExists"), { description: t("certificateAlreadyExistsDesc") })
        setGeneratingId(null)
        return
      }
      
      // Check for existing certificate
      const checkRes = await fetch(`/api/certificates?dni=${encodeURIComponent(enrollment.dni)}&courseId=${courseId}`)
      const checkData = await checkRes.json().catch(()=>({}))
      if (checkRes.ok && checkData.certificates && checkData.certificates.length > 0) {
        toast.warning(t("certificateAlreadyExists"), { description: t("certificateAlreadyExistsDesc") })
        setGeneratingId(null)
        return
      }
      
      toast.info(t("certificateDetailsTitle"), { description: t("certificateDisclaimer") })
      const role = (enrollment.participantType || "").toLowerCase().includes("ponente") ? "SPEAKER" : "ASSISTANT"
      const slugify = (value: string, fallback = "sin-nombre") => {
        const trimmed = (value || "").trim().toLowerCase()
        if (!trimmed) return fallback
        return trimmed
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "") // strip tildes/diacritics
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "") || fallback
      }
      const nameParts = [enrollment.paternalLastName, enrollment.maternalLastName, enrollment.firstNames].filter(Boolean).join(" ")
      const nameSlug = slugify(nameParts || enrollment.studentName)
      const uniqueBase = `${courseId}-${enrollment.dni}-${Date.now().toString(36)}`
      const randomChunk = Math.random().toString(36).slice(2, 6)
      const rawNumber = `${uniqueBase}-${randomChunk}-${nameSlug}`
      const certificateNumber = rawNumber.slice(0, 64)
      const body = {
        studentName: enrollment.studentName,
        dni: enrollment.dni,
        courseName: detail?.title ?? "",
        completionDate: new Date().toISOString().slice(0,10),
        certificateNumber,
        status: "PENDING",
        role,
        courseId,
      }
      const res = await fetch(`/api/certificates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(()=>({}))
      if (!res.ok) throw new Error(data?.message || "certificate_error")
      toast.success(t("certificateDownloadReady"), { description: t("certificateDownloadReadyDescription") })
      // Update local map to reflect generated certificate
      setStudentCertificates(prev => {
        const next = new Map(prev)
        next.set(enrollment.dni, true)
        return next
      })
      if (data?.certificate) {
        setCertificatesByDni(prev => {
          const next = new Map(prev)
          next.set(enrollment.dni, data.certificate)
          return next
        })
      }
    } catch (e: any) {
      toast.error(t("certificateDownloadError"), { description: t("certificateDownloadErrorDescription") })
    } finally {
      setGeneratingId(null)
    }
  }

  const deleteCertificate = async (enrollment: NonNullable<CourseDetailPayload["enrollments"]>[number]) => {
    const cert = certificatesByDni.get(enrollment.dni)
    if (!cert) {
      toast.warning(t("noCertificateFound"), { description: t("generateCertificateFirst") })
      return
    }
    const proceed = window.confirm(t("confirmDeleteCertificate") || "¿Estás seguro que deseas eliminar el certificado?")
    if (!proceed) return

    try {
      const res = await fetch(`/api/certificates/${cert.id}`, { method: "DELETE" })
      if (!res.ok) throw new Error("delete_failed")
      toast.success(t("deleted"))
      setStudentCertificates(prev => {
        const next = new Map(prev)
        next.delete(enrollment.dni)
        return next
      })
      setCertificatesByDni(prev => {
        const next = new Map(prev)
        next.delete(enrollment.dni)
        return next
      })
    } catch (error: any) {
      toast.error(t("errorSaving"), { description: error?.message })
    }
  }

  const updateTemplateDraft = (role: "ASSISTANT" | "SPEAKER", patch: Partial<CertificateTemplateDraft>) => {
    setTemplates((prev) => ({
      ...prev,
      [role]: {
        ...prev[role],
        ...patch,
      },
    }))
  }

  const fileToBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = reject
      reader.readAsDataURL(file)
    })

  const normalizeColor = (value: string, fallback: string) => {
    if (!value) return fallback
    let next = value.trim()
    if (!next.startsWith("#")) next = `#${next}`
    const valid = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/
    if (valid.test(next)) return next
    return fallback
  }

  useEffect(() => {
    setColorInputs({
      accentColor: templates[activeRole].accentColor,
      textColor: templates[activeRole].textColor,
    })
  }, [activeRole, templates])

  const handleColorPickerChange = (
    role: "ASSISTANT" | "SPEAKER",
    key: "accentColor" | "textColor",
    value: string,
  ) => {
    updateTemplateDraft(role, { [key]: value } as any)
    setColorInputs((prev) => ({ ...prev, [key]: value }))
  }

  const handleColorInputChange = (key: "accentColor" | "textColor", value: string) => {
    setColorInputs((prev) => ({ ...prev, [key]: value }))
  }

  const handleColorInputBlur = (role: "ASSISTANT" | "SPEAKER", key: "accentColor" | "textColor") => {
    const raw = colorInputs[key]
    const current = templates[role][key]
    const sanitized = normalizeColor(raw, current)
    updateTemplateDraft(role, { [key]: sanitized } as any)
    setColorInputs((prev) => ({ ...prev, [key]: sanitized }))
  }

  const handleTemplateFile = async (role: "ASSISTANT" | "SPEAKER", file?: File | null) => {
    if (!file) return
    const base64 = await fileToBase64(file)
    updateTemplateDraft(role, { backgroundImage: base64, backgroundUrl: null })
  }

  const saveTemplate = async (role: "ASSISTANT" | "SPEAKER") => {
    if (!detail?.id) return
    setSaveStatus({ state: "loading" })
    try {
      setLoadingTemplates(true)
      const draft = templates[role]
      const roleLabel = role === "SPEAKER" ? "Ponente" : "Asistente"
      const useUrl = !!draft.backgroundUrl && !draft.backgroundImage // if a URL is set, prefer it and clear base64
      const payload = {
        courseId: Number(detail.id),
        role,
        backgroundImage: useUrl ? undefined : draft.backgroundImage || undefined,
        backgroundUrl: useUrl ? draft.backgroundUrl || undefined : undefined,
        fontFamily: draft.fontFamily,
        textColor: draft.textColor,
        accentColor: draft.accentColor,
        namePositionX: draft.namePosition.x,
        namePositionY: draft.namePosition.y,
        rolePositionX: draft.rolePosition.x,
        rolePositionY: draft.rolePosition.y,
        nameFontSize: draft.nameFontSize,
        roleFontSize: draft.roleFontSize,
        roleLabel,
        qrPositionX: draft.qrPosition.x,
        qrPositionY: draft.qrPosition.y,
        qrSize: draft.qrSize,
      }

      const res = await fetch("/api/certificate-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.message || "template_save_error")

      const tpl = data.template || {}
      updateTemplateDraft(role, {
        backgroundUrl: tpl.backgroundUrl ?? (useUrl ? draft.backgroundUrl ?? null : null),
        backgroundImage: tpl.config?.backgroundImage ?? (useUrl ? null : draft.backgroundImage ?? null),
        fontFamily: tpl.fontFamily ?? draft.fontFamily,
        textColor: tpl.textColor ?? draft.textColor,
        accentColor: tpl.accentColor ?? draft.accentColor,
        namePosition: tpl.config?.namePosition ?? draft.namePosition,
        rolePosition: tpl.config?.rolePosition ?? draft.rolePosition,
        nameFontSize: tpl.config?.nameFontSize ?? draft.nameFontSize,
        roleFontSize: tpl.config?.roleFontSize ?? draft.roleFontSize,
        roleLabel: tpl.config?.roleLabel ?? roleLabel,
        qrPosition: tpl.config?.qrPosition ?? draft.qrPosition,
        qrSize: tpl.config?.qrSize ?? draft.qrSize,
      })
      await loadTemplates(Number(detail.id), { showSpinner: false })
      writeLocalTemplate(Number(detail.id), {
        ...templates,
        [role]: {
          backgroundUrl: tpl.backgroundUrl ?? (useUrl ? draft.backgroundUrl ?? null : null),
          backgroundImage: tpl.config?.backgroundImage ?? (useUrl ? null : draft.backgroundImage ?? null),
          fontFamily: tpl.fontFamily ?? draft.fontFamily,
          textColor: tpl.textColor ?? draft.textColor,
          accentColor: tpl.accentColor ?? draft.accentColor,
          namePosition: tpl.config?.namePosition ?? draft.namePosition,
          rolePosition: tpl.config?.rolePosition ?? draft.rolePosition,
          nameFontSize: tpl.config?.nameFontSize ?? draft.nameFontSize,
          roleFontSize: tpl.config?.roleFontSize ?? draft.roleFontSize,
          roleLabel: tpl.config?.roleLabel ?? roleLabel,
          qrPosition: tpl.config?.qrPosition ?? draft.qrPosition,
          qrSize: tpl.config?.qrSize ?? draft.qrSize,
        },
      })
      setSaveStatus({ state: "success", message: t("changesSaved") || "Guardado" })
      toast.success(t("changesSaved") || "Guardado")
    } catch (error: any) {
      setSaveStatus({ state: "error", message: error?.message || t("errorSaving") || "Error" })
      toast.error(t("errorSaving") || "Error", { description: error?.message })
    } finally {
      setLoadingTemplates(false)
    }
  }

  const fontOptions = ["Inter", "Playfair Display", "Merriweather", "Montserrat", "Roboto Slab", "Poppins", "Nunito"]
  const activeTemplate = templates[activeRole]
  const previewRoleLabel = activeTemplate.roleLabel || (activeRole === "SPEAKER" ? t("speaker") : t("assistant"))

  return (
    <div className={`fixed inset-0 z-50 ${isOpen ? 'flex' : 'hidden'} items-center justify-center`}>
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-card border border-border shadow-2xl w-screen h-screen max-w-none max-h-none rounded-none overflow-hidden">
        <div className="border-b border-border px-6 py-4 flex items-center justify-between bg-background/90 backdrop-blur sticky top-0 z-20">
          <div className="space-y-1">
            <h2 className="text-xl md:text-2xl font-bold text-foreground">{t("admin.courseDetails")}</h2>
            {detail && (
              <p className="text-sm text-muted-foreground leading-tight">{detail.title} • {detail.instructor.name}</p>
            )}
          </div>
          <button onClick={onClose} aria-label="close" className="p-2 hover:bg-background rounded-lg transition-colors text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 space-y-4 overflow-y-auto h-[calc(100vh-72px)]">
          {/* Compact course info - horizontal cards */}
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : !detail ? (
            <div className="text-center py-8">
              <p className="text-destructive mb-4">{t("errorLoadingDetails")}</p>
              <button onClick={onRetry} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors">
                {t("retry")}
              </button>
            </div>
          ) : (
            <div className="bg-background border border-border rounded-xl p-4 shadow-sm">
              <h3 className="text-base font-semibold text-foreground mb-3">{t("basicInfo")}</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 text-sm">
                <div className="bg-card p-2 rounded border border-border">
                  <p className="text-xs text-muted-foreground mb-1">{t("category")}</p>
                  <p className="font-medium text-foreground truncate">{detail.category}</p>
                </div>
                <div className="bg-card p-2 rounded border border-border">
                  <p className="text-xs text-muted-foreground mb-1">{t("instructor")}</p>
                  <p className="font-medium text-foreground truncate">{detail.instructor.name}</p>
                </div>
                <div className="bg-card p-2 rounded border border-border">
                  <p className="text-xs text-muted-foreground mb-1">{t("level")}</p>
                  <p className="font-medium text-foreground truncate">{detail.level}</p>
                </div>
                <div className="bg-card p-2 rounded border border-border">
                  <p className="text-xs text-muted-foreground mb-1">{t("duration")}</p>
                  <p className="font-medium text-foreground truncate">{detail.duration}</p>
                </div>
                <div className="bg-card p-2 rounded border border-border">
                  <p className="text-xs text-muted-foreground mb-1">{t("price")}</p>
                  <p className="font-semibold text-foreground truncate">{formatCurrency(detail.price)}</p>
                </div>
                <div className="bg-card p-2 rounded border border-border col-span-2 md:col-span-3 lg:col-span-1">
                  <p className="text-xs text-muted-foreground mb-1">{t("students")}</p>
                  <p className="font-semibold text-foreground">{detail.students || 0}</p>
                </div>
              </div>
              {detail.description && (
                <div className="mt-3 pt-3 border-t border-border">
                  <p className="text-xs text-muted-foreground line-clamp-2">{detail.description}</p>
                </div>
              )}
            </div>
          )}
          
          {/* Enrollments - full width */}
          {detail && (
            <div className="border border-border rounded-xl overflow-hidden bg-background shadow-sm">
              <div className="p-3 border-b border-border bg-background/70 backdrop-blur">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                      <Users className="w-4 h-4" />
                      {t("enrolledStudents")} ({detail.enrollments?.length || 0})
                    </h3>
                  </div>
                  {/* Controls */}
                  <div className="flex flex-col md:flex-row md:items-center gap-2">
                    <div className="flex-1 relative">
                      <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                      <input
                        value={search}
                        onChange={(e)=>{ setSearch(e.target.value); setPage(1) }}
                        placeholder={t("searchCourses")}
                        className="w-full pl-8 pr-3 py-1.5 text-sm bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Filter className="w-3.5 h-3.5 text-muted-foreground" />
                      <select
                        value={sortKey}
                        onChange={(e)=>setSortKey(e.target.value as any)}
                        className="px-2 py-1.5 text-xs bg-background border border-border rounded-lg text-foreground"
                      >
                        <option value="enrolledAt">{t("admin.enrollment_date")}</option>
                        <option value="progress">{t("admin.progress")}</option>
                        <option value="paid">{t("admin.paymentStatus")}</option>
                        <option value="name">{t("admin.student_name")}</option>
                      </select>
                      <button
                        onClick={()=>setSortDir(d=> d === "asc" ? "desc" : "asc")}
                        className="p-1.5 hover:bg-background rounded-lg transition-colors"
                        aria-label="toggle sort direction"
                      >
                        {sortDir === "asc" ? <SortAsc className="w-3.5 h-3.5"/> : <SortDesc className="w-3.5 h-3.5"/>}
                      </button>
                      <select
                        value={pageSize}
                        onChange={(e)=>{ setPageSize(Number(e.target.value)); setPage(1) }}
                        className="px-2 py-1.5 text-xs bg-background border border-border rounded-lg text-foreground"
                      >
                        <option value={5}>5</option>
                        <option value={10}>10</option>
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                      </select>
                    </div>
                  </div>
                  {detail.enrollments && detail.enrollments.length > 0 ? (
                    <div className="overflow-x-auto overflow-y-auto max-h-[55vh] relative rounded-lg">
                      <table className="w-full text-xs">
                        <thead className="sticky top-0 z-10 border-b border-border bg-background shadow-sm">
                          <tr>
                            <th className="sticky left-0 z-20 bg-background px-2 py-1.5 text-left font-semibold border-r border-border">{t("admin.student_name")}</th>
                            <th className="px-2 py-1.5 text-left font-semibold">Email</th>
                            <th className="px-2 py-1.5 text-left font-semibold">{t("dni")}</th>
                            <th className="px-2 py-1.5 text-left font-semibold">{t("phone")}</th>
                            <th className="px-2 py-1.5 text-left font-semibold">{t("participantType")}</th>
                            <th className="px-2 py-1.5 text-left font-semibold">{t("origin")}</th>
                            <th className="px-2 py-1.5 text-left font-semibold">{t("admin.enrollment_date")}</th>
                            <th className="px-2 py-1.5 text-left font-semibold">{t("admin.progress")}</th>
                            <th className="px-2 py-1.5 text-left font-semibold">{t("admin.paymentStatus")}</th>
                            <th className="px-2 py-1.5 text-left font-semibold">Cert.</th>
                            <th className="sticky right-0 z-20 bg-background px-2 py-1.5 text-left font-semibold border-l border-border">Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {paged.map((enrollment) => (
                            <tr key={enrollment.id} className="border-b border-border hover:bg-muted/30">
                              <td className="sticky left-0 z-10 bg-background px-2 py-1.5 font-semibold text-foreground border-r border-border max-w-[150px] truncate">{enrollment.studentName}</td>
                              <td className="px-2 py-1.5 text-muted-foreground max-w-[180px] truncate">{enrollment.email}</td>
                              <td className="px-2 py-1.5">{enrollment.dni}</td>
                              <td className="px-2 py-1.5">{enrollment.phone}</td>
                              <td className="px-2 py-1.5 text-[10px] max-w-[120px] truncate">{enrollment.participantType}</td>
                              <td className="px-2 py-1.5">{enrollment.origin}</td>
                              <td className="px-2 py-1.5 whitespace-nowrap">{formatDate(enrollment.enrolledAt)}</td>
                              <td className="px-2 py-1.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] font-semibold min-w-[30px]">{enrollment.progress}%</span>
                                  <div className="w-16 bg-border rounded-full h-1.5">
                                    <div className="bg-primary rounded-full h-1.5" style={{ width: `${enrollment.progress}%` }} />
                                  </div>
                                </div>
                              </td>
                              <td className="px-2 py-1.5">
                                {enrollment.hasPaid ? (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300 rounded text-[10px] font-semibold">
                                    <CheckCircle2 className="w-2.5 h-2.5" />
                                    {t("paid")}
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-muted-foreground">Pend.</span>
                                )}
                              </td>
                              <td className="px-2 py-1.5">
                                {studentCertificates.get(enrollment.dni) ? (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300 rounded text-[10px] font-semibold">
                                    <CheckCircle2 className="w-2.5 h-2.5" />
                                    Generado
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-muted-foreground">—</span>
                                )}
                              </td>
                              <td className="sticky right-0 z-10 bg-background px-2 py-1.5 border-l border-border">
                                <div className="flex items-center gap-1">
                                  <button 
                                    onClick={() => viewCertificate(enrollment)}
                                    disabled={viewingCertId === enrollment.id}
                                    title={t("viewCertificate")}
                                    className="inline-flex items-center justify-center p-1 border border-border rounded hover:bg-muted"
                                  >
                                    {viewingCertId === enrollment.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Eye className="w-3 h-3" />
                                    )}
                                  </button>
                                  <button
                                    onClick={() => {
                                      const proceed = window.confirm(t("confirmGenerateCertificate") || "¿Generar certificado?")
                                      if (proceed) generateCertificate(enrollment)
                                    }}
                                    disabled={generatingId === enrollment.id || !!studentCertificates.get(enrollment.dni)}
                                    title={t("generateCertificateButton")}
                                    className="inline-flex items-center justify-center p-1 bg-primary text-primary-foreground rounded hover:bg-primary/90 disabled:opacity-50"
                                  >
                                    {generatingId === enrollment.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <BadgeCheck className="w-3 h-3" />
                                    )}
                                  </button>
                                  <button
                                    onClick={() => deleteCertificate(enrollment)}
                                    disabled={!studentCertificates.get(enrollment.dni)}
                                    title={t("deleteCertificate")}
                                    className="inline-flex items-center justify-center p-1 border border-border rounded hover:bg-destructive/10 disabled:opacity-50"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="text-center py-8 text-muted-foreground">
                      <Users className="w-12 h-12 mx-auto mb-2 opacity-50" />
                      <p>{t("noEnrollmentsYet")}</p>
                    </div>
                  )}
                  {/* Pagination */}
                  {filtered.length > pageSize && (
                    <div className="flex items-center justify-between mt-2 px-3 py-2 bg-background/50 border-t border-border text-xs">
                      <span className="text-muted-foreground">
                        {paged.length} / {filtered.length} estudiantes
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={()=>setPage(p=> Math.max(1, p-1))}
                          className="px-2 py-1 bg-background border border-border rounded hover:bg-muted disabled:opacity-50"
                          disabled={currentPage === 1}
                        >
                          {"<"}
                        </button>
                        <span className="text-foreground font-medium">
                          {currentPage} / {totalPages}
                        </span>
                        <button
                          onClick={()=>setPage(p=> Math.min(totalPages, p+1))}
                          className="px-2 py-1 bg-background border border-border rounded hover:bg-muted disabled:opacity-50"
                          disabled={currentPage === totalPages}
                        >
                          {">"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
            </div>
          )}

          {detail && (
            <div className="border border-border rounded-xl bg-background p-4 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <BadgeCheck className="w-4 h-4 text-primary" />
                  <h3 className="text-base font-semibold text-foreground">{t("certificateTemplate")}</h3>
                </div>
                <button
                  onClick={() => {
                    setControlsVisible(true)
                    setControlsOpen(true)
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold rounded-full bg-primary text-primary-foreground shadow-md hover:bg-primary/90"
                >
                  <Edit3 className="w-4 h-4" />
                  {t("edit") || "Edit"}
                </button>
              </div>

              <div className="space-y-4">
                <div className="border border-dashed border-border rounded-lg p-3 bg-muted/30 shadow-sm">
                  <p className="text-xs text-muted-foreground mb-2">{t("livePreview")}</p>
                  <div ref={previewWrapperRef} className="w-full overflow-auto">
                    <div
                      className="relative"
                      style={{
                        width: "1400px",
                        height: `${(1400 * 210) / 297}px`,
                        transform: `scale(${previewScale})`,
                        transformOrigin: "top left",
                        fontFamily: activeTemplate.fontFamily,
                        color: activeTemplate.textColor,
                      }}
                    >
                      <div
                        className="absolute inset-0"
                        style={{
                          backgroundImage: activeTemplate.backgroundImage
                            ? `url(${activeTemplate.backgroundImage})`
                            : activeTemplate.backgroundUrl
                            ? `url(${activeTemplate.backgroundUrl})`
                            : undefined,
                          backgroundSize: "cover",
                          backgroundRepeat: "no-repeat",
                          backgroundPosition: "center",
                        }}
                      />
                      <p
                        className="absolute font-bold drop-shadow"
                        style={{
                          left: `${activeTemplate.namePosition.x}%`,
                          top: `${activeTemplate.namePosition.y}%`,
                          transform: "translate(-50%, -50%)",
                          color: activeTemplate.textColor,
                          whiteSpace: "nowrap",
                          fontSize: `${activeTemplate.nameFontSize}px`,
                          textTransform: "uppercase",
                        }}
                      >
                        Nombre Completo
                      </p>
                      <p
                        className="absolute font-semibold uppercase drop-shadow"
                        style={{
                          left: `${activeTemplate.rolePosition.x}%`,
                          top: `${activeTemplate.rolePosition.y}%`,
                          transform: "translate(-50%, -50%)",
                          color: activeTemplate.accentColor,
                          whiteSpace: "nowrap",
                          fontSize: `${activeTemplate.roleFontSize}px`,
                        }}
                      >
                        {previewRoleLabel}
                      </p>
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=${activeTemplate.qrSize}x${activeTemplate.qrSize}&data=PREVIEW`}
                        alt="qr-preview"
                        className="absolute"
                        style={{
                          left: `${activeTemplate.qrPosition.x}%`,
                          top: `${activeTemplate.qrPosition.y}%`,
                          transform: "translate(-50%, -50%)",
                          width: `${activeTemplate.qrSize}px`,
                          height: `${activeTemplate.qrSize}px`,
                          objectFit: "contain",
                        }}
                        crossOrigin="anonymous"
                      />
                    </div>
                  </div>
                </div>

                <div className="text-xs text-muted-foreground border border-dashed border-border rounded-lg p-3 bg-background/60">
                  Usa la burbuja flotante para editar sin hacer scroll. Puedes moverla a cualquier parte de la pantalla.
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      {/* Floating, draggable controls bubble across the whole modal */}
      {controlsVisible && (
        <div className="pointer-events-none fixed inset-0 z-[60]">
          <div
            className={`pointer-events-auto absolute w-[min(520px,95vw)] max-w-[95vw] ${controlsOpen ? "" : "opacity-80"}`}
            style={{ left: controlsPos.x, top: controlsPos.y }}
          >
            <div className="flex justify-end mb-2">
              <button
                onMouseDown={(e) => {
                  e.stopPropagation()
                  dragOffsetRef.current = { x: e.clientX - controlsPos.x, y: e.clientY - controlsPos.y }
                  setDraggingControls(true)
                }}
                onClick={() => {
                  if (controlsOpen) {
                    setControlsOpen(false)
                    setTimeout(() => setControlsVisible(false), 200)
                  } else {
                    setControlsOpen(true)
                  }
                }}
                className="px-4 py-2.5 text-sm font-semibold inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground shadow-xl hover:bg-primary/90 ring-4 ring-primary/40 drop-shadow-lg"
              >
                {controlsOpen ? <X className="w-4 h-4" /> : <Edit3 className="w-4 h-4" />}
                <span>{controlsOpen ? t("close") || "Close" : t("edit") || "Edit"}</span>
              </button>
            </div>
            <div
              className={`transition-all duration-200 origin-top-right ${controlsOpen ? "opacity-100 scale-100" : "opacity-0 scale-95 pointer-events-none"}`}
            >
              <div className="bg-card border border-border rounded-xl shadow-2xl overflow-hidden">
                <div
                  className="p-3 border-b border-border flex items-center justify-between bg-background/80 backdrop-blur cursor-move"
                  onMouseDown={(e) => {
                    e.stopPropagation()
                    dragOffsetRef.current = { x: e.clientX - controlsPos.x, y: e.clientY - controlsPos.y }
                    setDraggingControls(true)
                  }}
                >
                  <span className="text-sm font-semibold text-foreground">{t("certificateTemplate")}</span>
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span className="px-2 py-0.5 rounded-full border border-border bg-background/60">{previewRoleLabel}</span>
                    <span>{t("livePreview")}</span>
                  </div>
                </div>
                <div className="p-3 space-y-4 max-h-[72vh] overflow-y-auto pr-1">
                  <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
                    <span>{t("assistant")}/{t("speaker")} • {t("dragToMove") || "Drag the top bar to move"}</span>
                    <span className="text-[11px] text-foreground font-semibold">{t("save")}: {activeRole === "SPEAKER" ? t("speaker") : t("assistant")}</span>
                  </div>

                  <div className="rounded-lg border border-border bg-background/70 p-3 space-y-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                      <span>{t("backgroundImage")}</span>
                      <span className="text-muted-foreground">1400px • A4</span>
                    </div>
                    <label className="flex flex-col gap-2 text-sm text-foreground">
                      <div className="border-2 border-dashed border-primary/50 bg-primary/5 rounded-lg p-3 flex items-center justify-between gap-3">
                        <div className="flex flex-col text-xs">
                          <span className="font-semibold text-foreground">{t("backgroundImage")}</span>
                          <span className="text-muted-foreground">{t("backgroundHint")}</span>
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleTemplateFile(activeRole, e.target.files?.[0])}
                          className="text-xs"
                        />
                      </div>
                    </label>
                    <label className="flex flex-col gap-2 text-sm text-foreground">
                      <span className="font-semibold">{t("fontFamily")}</span>
                      <select
                        value={activeTemplate.fontFamily}
                        onChange={(e) => updateTemplateDraft(activeRole, { fontFamily: e.target.value })}
                        className="px-3 py-2 text-sm bg-background border border-border rounded-lg"
                      >
                        {fontOptions.map((font) => (
                          <option key={font} value={font}>
                            {font}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="rounded-lg border border-border bg-background/70 p-3 space-y-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                      <span>{t("colors") || "Colores"}</span>
                      <span className="text-[11px] text-muted-foreground">{t("accentColor")}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col gap-2 text-sm text-foreground">
                        <span className="font-semibold">{t("accentColor")}</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={activeTemplate.accentColor}
                            onChange={(e) => handleColorPickerChange(activeRole, "accentColor", e.target.value)}
                            className="h-10 w-14 rounded border border-border bg-background"
                            onClick={(e) => e.stopPropagation()}
                          />
                          <input
                            type="text"
                            value={colorInputs.accentColor}
                            onChange={(e) => handleColorInputChange("accentColor", e.target.value)}
                            onBlur={() => handleColorInputBlur(activeRole, "accentColor")}
                            className="flex-1 px-3 py-2 rounded border border-border bg-background text-xs"
                            placeholder="#2563eb"
                          />
                        </div>
                      </label>
                      <label className="flex flex-col gap-2 text-sm text-foreground">
                        <span className="font-semibold">{t("textColor")}</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={activeTemplate.textColor}
                            onChange={(e) => handleColorPickerChange(activeRole, "textColor", e.target.value)}
                            className="h-10 w-14 rounded border border-border bg-background"
                            onClick={(e) => e.stopPropagation()}
                          />
                          <input
                            type="text"
                            value={colorInputs.textColor}
                            onChange={(e) => handleColorInputChange("textColor", e.target.value)}
                            onBlur={() => handleColorInputBlur(activeRole, "textColor")}
                            className="flex-1 px-3 py-2 rounded border border-border bg-background text-xs"
                            placeholder="#0f172a"
                          />
                        </div>
                      </label>
                    </div>
                  </div>

                  <div className="rounded-lg border border-border bg-background/70 p-3 space-y-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                      <span>{t("positions") || "Posiciones"}</span>
                      <span className="text-[11px] text-muted-foreground">0-100%</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <label className="flex flex-col gap-2 text-sm text-foreground">
                        <span className="font-semibold">{t("studentName")}</span>
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={activeTemplate.namePosition.x}
                            onChange={(e) =>
                              updateTemplateDraft(activeRole, {
                                namePosition: { ...activeTemplate.namePosition, x: Number(e.target.value) },
                              })
                            }
                            className="w-full px-3 py-2 rounded border border-border bg-background"
                            placeholder="X"
                          />
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={activeTemplate.namePosition.y}
                            onChange={(e) =>
                              updateTemplateDraft(activeRole, {
                                namePosition: { ...activeTemplate.namePosition, y: Number(e.target.value) },
                              })
                            }
                            className="w-full px-3 py-2 rounded border border-border bg-background"
                            placeholder="Y"
                          />
                        </div>
                        <span className="text-xs text-muted-foreground">{t("positionHint")}</span>
                      </label>
                      <label className="flex flex-col gap-2 text-sm text-foreground">
                        <span className="font-semibold">{t("assistant")}/{t("speaker")}</span>
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={activeTemplate.rolePosition.x}
                            onChange={(e) =>
                              updateTemplateDraft(activeRole, {
                                rolePosition: { ...activeTemplate.rolePosition, x: Number(e.target.value) },
                              })
                            }
                            className="w-full px-3 py-2 rounded border border-border bg-background"
                            placeholder="X"
                          />
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={activeTemplate.rolePosition.y}
                            onChange={(e) =>
                              updateTemplateDraft(activeRole, {
                                rolePosition: { ...activeTemplate.rolePosition, y: Number(e.target.value) },
                              })
                            }
                            className="w-full px-3 py-2 rounded border border-border bg-background"
                            placeholder="Y"
                          />
                        </div>
                        <span className="text-xs text-muted-foreground">{t("positionHint")}</span>
                      </label>
                      <label className="flex flex-col gap-2 text-sm text-foreground md:col-span-2">
                        <span className="font-semibold">QR</span>
                        <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
                          <div className="flex gap-2">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={activeTemplate.qrPosition.x}
                              onChange={(e) =>
                                updateTemplateDraft(activeRole, {
                                  qrPosition: { ...activeTemplate.qrPosition, x: Number(e.target.value) },
                                })
                              }
                              className="w-full px-3 py-2 rounded border border-border bg-background"
                              placeholder="X"
                            />
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={activeTemplate.qrPosition.y}
                              onChange={(e) =>
                                updateTemplateDraft(activeRole, {
                                  qrPosition: { ...activeTemplate.qrPosition, y: Number(e.target.value) },
                                })
                              }
                              className="w-full px-3 py-2 rounded border border-border bg-background"
                              placeholder="Y"
                            />
                          </div>
                          <input
                            type="number"
                            min={40}
                            max={400}
                            value={activeTemplate.qrSize}
                            onChange={(e) => {
                              const raw = Number(e.target.value)
                              updateTemplateDraft(activeRole, { qrSize: Number.isFinite(raw) ? raw : activeTemplate.qrSize })
                            }}
                            onBlur={(e) => {
                              const raw = Number(e.target.value)
                              const clamped = Number.isFinite(raw) ? Math.min(400, Math.max(40, raw)) : 110
                              updateTemplateDraft(activeRole, { qrSize: clamped })
                            }}
                            className="w-full px-3 py-2 rounded border border-border bg-background"
                            placeholder="Tamaño"
                          />
                        </div>
                        <span className="text-xs text-muted-foreground">Posición (X/Y en %) y tamaño en px (40-400)</span>
                      </label>
                    </div>
                  </div>

                  <div className="rounded-lg border border-border bg-background/70 p-3 space-y-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                      <span>{t("typography") || "Tipografía"}</span>
                      <span className="text-[11px] text-muted-foreground">px</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col gap-2 text-sm text-foreground">
                        <span className="font-semibold">{t("nameFontSize")}</span>
                        <input
                          type="number"
                          min={8}
                          max={96}
                          value={activeTemplate.nameFontSize}
                          onChange={(e) => updateTemplateDraft(activeRole, { nameFontSize: Number(e.target.value) })}
                          className="w-full px-3 py-2 rounded border border-border bg-background"
                        />
                      </label>
                      <label className="flex flex-col gap-2 text-sm text-foreground">
                        <span className="font-semibold">{t("roleFontSize")}</span>
                        <input
                          type="number"
                          min={8}
                          max={96}
                          value={activeTemplate.roleFontSize}
                          onChange={(e) => updateTemplateDraft(activeRole, { roleFontSize: Number(e.target.value) })}
                          className="w-full px-3 py-2 rounded border border-border bg-background"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    {saveStatus.state !== "idle" && (
                      <span
                        className={`text-xs px-2 py-1 rounded-full border ${
                          saveStatus.state === "loading"
                            ? "border-border text-muted-foreground"
                            : saveStatus.state === "success"
                            ? "border-green-500 text-green-600"
                            : "border-destructive text-destructive"
                        }`}
                      >
                        {saveStatus.state === "loading" && (t("saving") || "Guardando...")}
                        {saveStatus.state === "success" && (saveStatus.message || t("changesSaved"))}
                        {saveStatus.state === "error" && (saveStatus.message || t("errorSaving"))}
                      </span>
                    )}
                    <button
                      onClick={() => saveTemplate(activeRole)}
                      disabled={loadingTemplates}
                      className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50 text-sm"
                    >
                      {loadingTemplates ? t("saving") : t("save")}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <CertificateModal
        isOpen={showCertModal}
        onClose={() => {
          setShowCertModal(false)
          setCertData(null)
        }}
        certificateData={certData}
      />
    </div>
  )
}
