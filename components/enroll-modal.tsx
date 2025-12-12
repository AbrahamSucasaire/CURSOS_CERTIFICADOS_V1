"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import type { ChangeEvent, FormEvent } from "react"
import Image from "next/image"
import { X, Search, RefreshCw, AlertTriangle, Loader2, Mail, Phone, IdCard, ShieldCheck, Users } from "lucide-react"

const PARTICIPANT_OPTIONS = [
  "ALUMNO DE PREGRADO",
  "ALUMNO EGRESADO",
  "ALUMNO DE MAESTRIA",
  "ALUMNO DE DOCTORADO",
  "DOCENTE NOMBRADO",
  "DOCENTE CONTRATADO",
  "PERSONAL ADMINISTRATIVO",
  "EXTERNO",
] as const

const ORIGIN_OPTIONS = ["JULIACA", "PUNO", "LIMA", "CUZCO", "TACNA", "AREQUIPA", "OTROS"] as const

const GROUP_OPTIONS = ["ESTUDIANTES", "DOCENTES", "PROFESIONALES"] as const

interface EnrollModalProps {
  isOpen: boolean
  onClose: () => void
  courseId: string
  courseTitle: string
  coursePrice: string
  onSuccess?: () => void
}

interface EnrollmentDraft {
  dni: string
  participantType: (typeof PARTICIPANT_OPTIONS)[number]
  origin: (typeof ORIGIN_OPTIONS)[number]
  groupType: (typeof GROUP_OPTIONS)[number]
  paternalLastName: string
  maternalLastName: string
  firstNames: string
  phone: string
  email: string
}

const buildInitialDraft = (): EnrollmentDraft => ({
  dni: "",
  participantType: PARTICIPANT_OPTIONS[0],
  origin: ORIGIN_OPTIONS[0],
  groupType: GROUP_OPTIONS[0],
  paternalLastName: "",
  maternalLastName: "",
  firstNames: "",
  phone: "",
  email: "",
})

export default function EnrollModal({ isOpen, onClose, courseId, courseTitle, coursePrice, onSuccess }: EnrollModalProps) {
  const [draft, setDraft] = useState<EnrollmentDraft>(buildInitialDraft)
  const [isSearching, setIsSearching] = useState(false)
  const [searchMessage, setSearchMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [captchaImage, setCaptchaImage] = useState<string | null>(null)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaInput, setCaptchaInput] = useState("")
  const [isRefreshingCaptcha, setIsRefreshingCaptcha] = useState(false)

  const formattedTitle = useMemo(() => courseTitle.trim() || "Curso", [courseTitle])

  const loadCaptcha = useCallback(async () => {
    setIsRefreshingCaptcha(true)
    setCaptchaImage(null)
    setCaptchaToken(null)
    setCaptchaInput("")
    try {
      const response = await fetch("/api/auth/captcha", { cache: "no-store" })
      if (!response.ok) {
        throw new Error("captcha_load_failed")
      }
      const data = (await response.json()) as { image: string; token: string }
      setCaptchaImage(data.image)
      setCaptchaToken(data.token)
      setError(null)
    } catch (err) {
      console.error("[EnrollModal] Failed to load captcha", err)
      setCaptchaImage(null)
      setCaptchaToken(null)
      setError("No se pudo cargar el captcha. Intenta refrescarlo.")
    } finally {
      setIsRefreshingCaptcha(false)
    }
  }, [])

  const resetState = useCallback(() => {
    setDraft(buildInitialDraft())
    setIsSearching(false)
    setSearchMessage(null)
    setIsSubmitting(false)
    setError(null)
    setSuccessMessage(null)
    setCaptchaImage(null)
    setCaptchaToken(null)
    setCaptchaInput("")
    setIsRefreshingCaptcha(false)
  }, [])

  useEffect(() => {
    if (!isOpen) {
      return
    }
    resetState()
    void loadCaptcha()
  }, [isOpen, loadCaptcha, resetState])

  const handleDraftChange = (field: keyof EnrollmentDraft) =>
    (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const value = event.target.value
      setDraft((prev) => ({ ...prev, [field]: value }))
    }

  const handleSearchByDni = async () => {
    const trimmedDni = draft.dni.trim()
    if (!trimmedDni || trimmedDni.length !== 8) {
      setSearchMessage("Ingresa un DNI válido de 8 dígitos para buscar.")
      return
    }

    setIsSearching(true)
    setSearchMessage(null)

    try {
      const params = new URLSearchParams({ dni: trimmedDni })
      const response = await fetch(`/api/enrollments?${params.toString()}`, { cache: "no-store" })
      if (!response.ok) {
        throw new Error("dni_lookup_failed")
      }

      const data = await response.json()
      const enrollments = Array.isArray(data?.enrollments) ? data.enrollments : []
      const latest = enrollments[0]

      if (!latest) {
        setSearchMessage("No encontramos registros previos. Completa la información manualmente.")
        return
      }

      setDraft((prev) => ({
        ...prev,
        participantType: PARTICIPANT_OPTIONS.includes(latest.participantType)
          ? latest.participantType
          : prev.participantType,
        origin: ORIGIN_OPTIONS.includes(latest.origin) ? latest.origin : prev.origin,
        groupType: GROUP_OPTIONS.includes(latest.groupType) ? latest.groupType : prev.groupType,
        paternalLastName: latest.paternalLastName ?? prev.paternalLastName,
        maternalLastName: latest.maternalLastName ?? prev.maternalLastName,
        firstNames: latest.firstNames ?? latest.studentName ?? prev.firstNames,
        phone: latest.phone ?? prev.phone,
        email: latest.email ?? prev.email,
      }))

      setSearchMessage("Datos cargados desde la última inscripción registrada.")
    } catch (err) {
      console.error("[EnrollModal] Failed to lookup DNI", err)
      setSearchMessage("No se pudo buscar el DNI. Intenta nuevamente.")
    } finally {
      setIsSearching(false)
    }
  }

  const validateDraft = () => {
    if (!draft.dni.trim() || draft.dni.trim().length !== 8) {
      return "Ingresa un DNI válido de 8 dígitos."
    }
    if (!draft.paternalLastName.trim() || !draft.maternalLastName.trim() || !draft.firstNames.trim()) {
      return "Completa los nombres y apellidos."
    }
    if (!draft.phone.trim()) {
      return "Ingresa un número de celular válido."
    }
    if (!draft.email.trim()) {
      return "Ingresa un correo electrónico válido."
    }
    if (!captchaToken) {
      return "Carga el captcha antes de enviar."
    }
    if (!captchaInput.trim() || captchaInput.trim().length !== 6) {
      return "Completa el captcha para continuar."
    }
    return null
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setSuccessMessage(null)

    const validationError = validateDraft()
    if (validationError) {
      setError(validationError)
      return
    }

    setIsSubmitting(true)

    try {
      const payload = {
        courseId: Number(courseId),
        dni: draft.dni.trim(),
        participantType: draft.participantType,
        origin: draft.origin,
        groupType: draft.groupType,
        paternalLastName: draft.paternalLastName.trim(),
        maternalLastName: draft.maternalLastName.trim(),
        firstNames: draft.firstNames.trim(),
        phone: draft.phone.trim(),
        email: draft.email.trim().toLowerCase(),
        enrolledAt: new Date().toISOString().slice(0, 10),
        progress: 0,
        captcha: {
          token: captchaToken,
          value: captchaInput.trim().toUpperCase(),
        },
      }

      const response = await fetch("/api/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}))
        const message = errorBody?.message ?? "No se pudo completar la inscripción."
        throw new Error(message)
      }

      setSuccessMessage("Inscripción registrada correctamente.")
      onSuccess?.()
      setTimeout(() => {
        onClose()
      }, 900)
    } catch (err: any) {
      console.error("[EnrollModal] Failed to submit enrollment", err)
      const message = typeof err?.message === "string" ? err.message : "No se pudo completar la inscripción."
      const normalized = message.toLowerCase()

      if (normalized.includes("captcha")) {
        setError("El captcha no es válido. Intenta nuevamente.")
      } else if (normalized.includes("enrollment_exists")) {
        setError("Ya existe una inscripción registrada con este DNI para este curso.")
      } else if (normalized.includes("course_not_found")) {
        setError("El curso ya no está disponible.")
      } else if (normalized.includes("invalid_enrolled_at")) {
        setError("No se pudo interpretar la fecha de inscripción. Intenta nuevamente.")
      } else {
        setError(message)
      }
      setSuccessMessage(null)
      setCaptchaInput("")
      void loadCaptcha()
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) {
    return null
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-2xl mx-4 bg-card border border-border rounded-xl shadow-xl animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h2 className="text-xl font-bold text-foreground">Inscribirse al curso</h2>
            <p className="text-sm text-muted-foreground">{formattedTitle} · {coursePrice}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-background transition-colors"
            aria-label="Cerrar modal"
            disabled={isSubmitting}
          >
            <X className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-6 space-y-5">
          {error && (
            <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
              <p className="text-sm text-destructive">{error}</p>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg">
              <p className="text-sm text-emerald-600">{successMessage}</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-sm font-semibold text-foreground mb-2" htmlFor="dni">
                DNI del participante
              </label>
              <div className="flex gap-3">
                <div className="relative flex-1">
                  <IdCard className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    id="dni"
                    name="dni"
                    maxLength={8}
                    value={draft.dni}
                    onChange={handleDraftChange("dni")}
                    placeholder="Ingresa el DNI (8 dígitos)"
                    className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary uppercase"
                    disabled={isSubmitting}
                    inputMode="numeric"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSearchByDni}
                  className="px-4 py-2 bg-secondary text-secondary-foreground rounded-lg font-semibold flex items-center gap-2 hover:bg-secondary/90 transition-colors disabled:opacity-60"
                  disabled={isSubmitting || isSearching}
                >
                  {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  Buscar
                </button>
              </div>
              {searchMessage && <p className="mt-2 text-xs text-muted-foreground">{searchMessage}</p>}
            </div>

            <div>
              <label className="block text-sm font-semibold text-foreground mb-2" htmlFor="participantType">
                Tipo de asistente
              </label>
              <select
                id="participantType"
                name="participantType"
                value={draft.participantType}
                onChange={handleDraftChange("participantType")}
                className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                disabled={isSubmitting}
              >
                {PARTICIPANT_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-foreground mb-2" htmlFor="origin">
                Procedencia
              </label>
              <select
                id="origin"
                name="origin"
                value={draft.origin}
                onChange={handleDraftChange("origin")}
                className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                disabled={isSubmitting}
              >
                {ORIGIN_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-foreground mb-2" htmlFor="groupType">
                Grupo / horario
              </label>
              <select
                id="groupType"
                name="groupType"
                value={draft.groupType}
                onChange={handleDraftChange("groupType")}
                className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                disabled={isSubmitting}
              >
                {GROUP_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-1">
              <label className="block text-sm font-semibold text-foreground mb-2" htmlFor="phone">
                Celular de contacto
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  id="phone"
                  name="phone"
                  value={draft.phone}
                  onChange={handleDraftChange("phone")}
                  placeholder="999999999"
                  className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  disabled={isSubmitting}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-foreground mb-2" htmlFor="paternalLastName">
                Apellido paterno
              </label>
              <input
                id="paternalLastName"
                name="paternalLastName"
                value={draft.paternalLastName}
                onChange={handleDraftChange("paternalLastName")}
                className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                disabled={isSubmitting}
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-foreground mb-2" htmlFor="maternalLastName">
                Apellido materno
              </label>
              <input
                id="maternalLastName"
                name="maternalLastName"
                value={draft.maternalLastName}
                onChange={handleDraftChange("maternalLastName")}
                className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                disabled={isSubmitting}
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-foreground mb-2" htmlFor="firstNames">
                Nombres
              </label>
              <input
                id="firstNames"
                name="firstNames"
                value={draft.firstNames}
                onChange={handleDraftChange("firstNames")}
                className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-foreground mb-2" htmlFor="email">
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  value={draft.email}
                  onChange={handleDraftChange("email")}
                  placeholder="usuario@example.com"
                  className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-foreground mb-2" htmlFor="captcha">
                Valida el captcha
              </label>
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex-1 rounded-md border border-border bg-background/80 p-3 shadow-sm flex items-center justify-center min-h-[80px]">
                    {captchaImage ? (
                      <Image
                        src={captchaImage}
                        alt="Captcha"
                        width={200}
                        height={80}
                        className="h-16 w-auto select-none"
                        draggable={false}
                        unoptimized
                      />
                    ) : isRefreshingCaptcha ? (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>Cargando captcha...</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <AlertTriangle className="h-4 w-4" />
                        <span>No se pudo cargar el captcha.</span>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadCaptcha()}
                    className="p-2 rounded-md border border-border hover:bg-background/80 transition-colors"
                    aria-label="Refrescar captcha"
                    disabled={isRefreshingCaptcha || isSubmitting}
                  >
                    <RefreshCw className={`h-5 w-5 ${isRefreshingCaptcha ? "animate-spin" : ""}`} />
                  </button>
                </div>
                <input
                  id="captcha"
                  name="captcha"
                  value={captchaInput}
                  onChange={(event) => setCaptchaInput(event.target.value.toUpperCase())}
                  placeholder="Escribe los 6 caracteres"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary uppercase"
                  maxLength={6}
                  disabled={isSubmitting}
                  autoComplete="off"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-4 border-t border-border">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="w-4 h-4" />
              <span>Tus datos se usarán solo para la gestión académica del curso.</span>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-border rounded-lg text-foreground hover:bg-background transition-colors"
                disabled={isSubmitting}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-primary text-primary-foreground rounded-lg font-semibold flex items-center gap-2 hover:bg-primary/90 transition-colors disabled:opacity-50"
                disabled={isSubmitting}
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
                Inscribirse
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
