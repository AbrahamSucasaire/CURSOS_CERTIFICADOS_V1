"use client"

import { useEffect, useState, type ChangeEvent } from "react"
import Image from "next/image"
import { BookOpenCheck, ListChecks, Plus, Trash2, UserCircle, UsersRound, X } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { CourseDetailPayload, CoursePayload } from "@/lib/course-transformers"

type LevelCode = "BEGINNER" | "INTERMEDIATE" | "ADVANCED"
type StatusCode = "ACTIVE" | "DRAFT" | "ARCHIVED"
type ApiCourse = CoursePayload | CourseDetailPayload

type CourseSectionForEdit = {
  id: number | string
  name: string
  lessons: number
  order: number
}

interface CategoryOption {
  id: string
  name: string
}

interface CourseForEdit {
  id: string
  slug: string
  title: string
  category: string
  categoryId: string | null
  instructor: string
  instructorId: string
  instructorBio: string
  instructorExperience: string[]
  description: string
  level: string
  levelCode: LevelCode
  duration: string
  price: number
  students: number
  status: "active" | "draft" | "archived"
  statusCode: StatusCode
  scheduledAt: string | null
  flyer: string | null
  sections?: CourseSectionForEdit[]
}

interface Student {
  id: string
  name: string
  email: string
  enrolledDate: string
  progress: number
}

interface EditCourseModalProps {
  isOpen: boolean
  onClose: () => void
  course: CourseForEdit
  categories: CategoryOption[]
  onSave: (updatedCourse: ApiCourse) => void
  mode?: "create" | "edit"
}

type FormState = {
  title: string
  category: string
  categoryId: string | null
  description: string
  price: number
  level: LevelCode
  duration: string
  scheduledAt: string
  status: StatusCode
}

type InstructorFormState = {
  name: string
  bio: string
  experienceItems: string[]
}

type SectionFormItem = {
  key: string
  name: string
  lessons: number
}

const LEVEL_OPTIONS: Array<{ value: LevelCode; label: string }> = [
  { value: "BEGINNER", label: "Principiante" },
  { value: "INTERMEDIATE", label: "Intermedio" },
  { value: "ADVANCED", label: "Avanzado" },
]

const STATUS_OPTIONS: Array<{ value: StatusCode; label: string }> = [
  { value: "ACTIVE", label: "Activo" },
  { value: "DRAFT", label: "Borrador" },
  { value: "ARCHIVED", label: "Archivado" },
]

const generateSectionKey = () => `section-${Math.random().toString(36).slice(2, 8)}-${Date.now()}`

const createEmptySectionItem = (): SectionFormItem => ({
  key: generateSectionKey(),
  name: "",
  lessons: 0,
})

const toDateTimeLocalValue = (value: string | null | undefined): string => {
  if (!value) {
    return ""
  }

  const normalized = value.includes("T") ? value : value.replace(" ", "T")
  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) {
    return ""
  }

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  const hours = String(date.getHours()).padStart(2, "0")
  const minutes = String(date.getMinutes()).padStart(2, "0")

  return `${year}-${month}-${day}T${hours}:${minutes}`
}

const buildInstructorState = (course: CourseForEdit): InstructorFormState => {
  const experienceItems = Array.isArray(course.instructorExperience)
    ? course.instructorExperience.filter((item) => typeof item === "string" && item.trim().length > 0)
    : []

  return {
    name: course.instructor ?? "",
    bio: course.instructorBio ?? "",
    experienceItems: experienceItems.length > 0 ? experienceItems : [""],
  }
}

const buildSectionState = (course: CourseForEdit): SectionFormItem[] => {
  if (Array.isArray(course.sections) && course.sections.length > 0) {
    return course.sections
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((section) => ({
        key: generateSectionKey(),
        name: section.name ?? "",
        lessons: Number.isFinite(section.lessons) ? section.lessons : 0,
      }))
  }

  return [createEmptySectionItem()]
}

function buildFormState(course: CourseForEdit): FormState {
  return {
    title: course.title ?? "",
    category: course.category ?? "",
    categoryId: course.categoryId ?? null,
    description: course.description ?? "",
    price: Number.isFinite(course.price) ? course.price : 0,
    level: course.levelCode ?? "BEGINNER",
    duration: course.duration ?? "",
    scheduledAt: toDateTimeLocalValue(course.scheduledAt),
    status: course.statusCode ?? "DRAFT",
  }
}

export default function EditCourseModal({
  isOpen,
  onClose,
  course,
  categories,
  onSave,
  mode = "edit",
}: EditCourseModalProps) {
  const isCreateMode = mode === "create"
  const [activeTab, setActiveTab] = useState<"course" | "curriculum" | "instructor" | "students">("course")
  const [formData, setFormData] = useState<FormState>(buildFormState(course))
  const [instructorData, setInstructorData] = useState<InstructorFormState>(buildInstructorState(course))
  const [curriculumData, setCurriculumData] = useState<SectionFormItem[]>(buildSectionState(course))
  const [flyerPreview, setFlyerPreview] = useState<string | null>(course.flyer ?? null)
  const [flyerData, setFlyerData] = useState<string | null>(null)
  const [flyerRemoved, setFlyerRemoved] = useState(false)
  const [flyerError, setFlyerError] = useState<string | null>(null)
  const flyerPreviewIsDataUrl = typeof flyerPreview === "string" && flyerPreview.startsWith("data:")
  const [students, setStudents] = useState<Student[]>([])
  const [isLoadingStudents, setIsLoadingStudents] = useState(false)
  const [studentsError, setStudentsError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const modalTitle = isCreateMode ? "Crear curso" : "Editar curso"
  const primaryButtonLabel = isSaving
    ? isCreateMode
      ? "Creando..."
      : "Guardando..."
    : isCreateMode
      ? "Crear curso"
      : "Guardar cambios"
  const canEditCurriculum = true // permit editing the curriculum in both create and edit flows
  const filledCurriculumModules = curriculumData.filter((module) => module.name.trim().length > 0)

  useEffect(() => {
    if (!isOpen) {
      return
    }
    setFormData(buildFormState(course))
    setInstructorData(buildInstructorState(course))
    setCurriculumData(buildSectionState(course))
    setFlyerPreview(course.flyer ?? null)
    setFlyerData(null)
    setFlyerRemoved(false)
    setFlyerError(null)
    setStudents([])
    setStudentsError(null)
    setIsLoadingStudents(false)
    setActiveTab("course")
  }, [course, isOpen])

  useEffect(() => {
    if (!isOpen || isCreateMode) {
      return
    }

    let cancelled = false

    const loadStudents = async () => {
      try {
        setIsLoadingStudents(true)
        setStudentsError(null)

        const response = await fetch(`/api/courses/${course.id}`, { cache: "no-store" })

        if (!response.ok) {
          throw new Error(`Failed to load course detail: ${response.status}`)
        }

        const data = await response.json()

        if (cancelled) {
          return
        }

        const enrollments = Array.isArray(data?.course?.enrollments) ? data.course.enrollments : []

        setStudents(
          enrollments.map((enrollment: any) => ({
            id: String(enrollment.id),
            name: enrollment.studentName,
            email: enrollment.email,
            enrolledDate: (enrollment.enrolledAt ?? "").split("T")[0] || "",
            progress: Number(enrollment.progress ?? 0),
          })),
        )
      } catch (error) {
        console.error("[EditCourseModal] Unable to load students", error)
        if (!cancelled) {
          setStudentsError("No se pudieron cargar los estudiantes inscritos.")
          setStudents([])
        }
      } finally {
        if (!cancelled) {
          setIsLoadingStudents(false)
        }
      }
    }

    loadStudents()

    return () => {
      cancelled = true
    }
  }, [course.id, isOpen, isCreateMode])

  if (!isOpen) return null

  const handleTextChange = (name: keyof FormState) =>
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const value = event.target.value
      setFormData((prev) => ({
        ...prev,
        [name]: name === "price" ? (Number.isFinite(Number(value)) ? Number(value) : 0) : value,
      }))
    }

  const handleCategoryIdChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextId = event.target.value || null
    const matched = nextId ? categories.find((category) => category.id === nextId) : undefined
    setFormData((prev) => ({
      ...prev,
      categoryId: nextId,
      category: matched?.name ?? prev.category,
    }))
  }

  const handleInstructorTextChange = (name: "name" | "bio") =>
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = event.target.value
      setInstructorData((prev) => ({
        ...prev,
        [name]: value,
      }))
    }

  const handleExperienceItemChange = (index: number) => (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value
    setInstructorData((prev) => {
      const nextExperience = [...prev.experienceItems]
      nextExperience[index] = value
      return {
        ...prev,
        experienceItems: nextExperience.length > 0 ? nextExperience : [""],
      }
    })
  }

  const addExperienceItem = () => {
    setInstructorData((prev) => ({
      ...prev,
      experienceItems: [...prev.experienceItems, ""],
    }))
  }

  const removeExperienceItem = (index: number) => {
    setInstructorData((prev) => {
      const nextExperience = prev.experienceItems.filter((_, itemIndex) => itemIndex !== index)
      return {
        ...prev,
        experienceItems: nextExperience.length > 0 ? nextExperience : [""],
      }
    })
  }

  const handleFlyerChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) {
      return
    }

    if (!file.type.startsWith("image/")) {
      setFlyerError("El archivo seleccionado no es una imagen válida.")
      event.target.value = ""
      return
    }

    const reader = new FileReader()
    reader.onloadend = () => {
      const result = reader.result
      if (typeof result === "string") {
        setFlyerPreview(result)
        setFlyerData(result)
        setFlyerRemoved(false)
        setFlyerError(null)
      } else {
        setFlyerError("No se pudo leer la imagen seleccionada.")
      }
    }

    reader.readAsDataURL(file)
    event.target.value = ""
  }

  const handleFlyerRemove = () => {
    setFlyerPreview(null)
    setFlyerData(null)
    setFlyerRemoved(true)
    setFlyerError(null)
  }

  const handleCurriculumNameChange = (key: string) =>
    (event: ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value
      setCurriculumData((prev) => prev.map((item) => (item.key === key ? { ...item, name: value } : item)))
    }

  const handleCurriculumLessonsChange = (key: string) =>
    (event: ChangeEvent<HTMLInputElement>) => {
      const value = Number(event.target.value)
      setCurriculumData((prev) =>
        prev.map((item) =>
          item.key === key
            ? {
                ...item,
                lessons: Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0,
              }
            : item,
        ),
      )
    }

  const handleCurriculumAdd = () => {
    setCurriculumData((prev) => [...prev, createEmptySectionItem()])
  }

  const handleCurriculumRemove = (key: string) => {
    setCurriculumData((prev) => {
      if (prev.length === 1) {
        return prev
      }
      return prev.filter((item) => item.key !== key)
    })
  }

  const handleSave = async () => {
    setIsSaving(true)
    setSaveError(null)

    try {
      const safePrice = Number.isFinite(formData.price) ? formData.price : 0
      const payload: Record<string, unknown> = {
        title: formData.title.trim(),
        category: formData.category.trim(),
        categoryId: formData.categoryId ? Number(formData.categoryId) : null,
        description: formData.description.trim(),
        level: formData.level,
        price: safePrice,
        duration: formData.duration.trim(),
        scheduledAt: formData.scheduledAt ? formData.scheduledAt : null,
        status: formData.status,
      }

      const sanitizedSections = curriculumData.reduce<Array<{ name: string; lessons: number; order: number }>>(
        (acc, section) => {
          const trimmedName = section.name.trim()
          if (trimmedName.length === 0) {
            return acc
          }

          const normalizedLessons = Number.isFinite(section.lessons) ? Math.max(0, Math.floor(section.lessons)) : 0

          acc.push({
            name: trimmedName,
            lessons: normalizedLessons,
            order: acc.length + 1,
          })

          return acc
        },
        [],
      )

      if (isCreateMode && sanitizedSections.length === 0) {
        setSaveError("Agrega al menos un módulo en el plan de estudios antes de crear el curso.")
        return
      }

      if (canEditCurriculum) {
        payload.sections = sanitizedSections
      }

      if (isCreateMode) {
        payload.students = Number.isFinite(course.students) ? course.students : 0
      }

      const trimmedInstructorName = instructorData.name.trim()
      const trimmedInstructorBio = instructorData.bio.trim()
      const experienceItems = instructorData.experienceItems
        .map((item) => item.trim())
        .filter((item) => item.length > 0)

      payload.instructor = {
        name: trimmedInstructorName,
        bio: trimmedInstructorBio,
        experience: experienceItems,
      }

      if (flyerData !== null) {
        payload.flyer = flyerData
      } else if (flyerRemoved) {
        payload.flyer = null
      }

      const endpoint = isCreateMode ? "/api/courses" : `/api/courses/${course.id}`
      const method = isCreateMode ? "POST" : "PUT"

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const errorBody = await response.json().catch(() => null)
        const message = errorBody?.message ?? "No se pudo guardar el curso."
        throw new Error(message)
      }

      const data = await response.json()

      if (!data?.course) {
        throw new Error("La respuesta del servidor no es válida.")
      }

      onSave(data.course as ApiCourse)
      onClose()
    } catch (error: any) {
      console.error("[EditCourseModal] Unable to save course", error)
      setSaveError(error?.message ?? "No se pudo guardar el curso. Intenta nuevamente.")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-40" onClick={isSaving ? undefined : onClose} />
      <div className="fixed inset-0 z-50 overflow-y-auto flex items-start justify-center pt-8 px-4">
        <div className="bg-card border border-border rounded-lg shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
          <div className="sticky top-0 bg-card border-b border-border px-6 py-4 flex items-center justify-between">
            <h2 className="text-2xl font-bold text-foreground">{modalTitle}</h2>
            <button
              onClick={onClose}
              className="p-2 hover:bg-background rounded-lg transition-colors text-muted-foreground hover:text-foreground disabled:opacity-60"
              disabled={isSaving}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 pb-36 space-y-6">

            <Tabs
              value={activeTab}
              onValueChange={(value) => {
                if (isCreateMode && value === "students") {
                  return
                }
                setActiveTab(value as "course" | "curriculum" | "instructor" | "students")
              }}
              className="space-y-6"
            >
              <TabsList
                className={`grid w-full grid-cols-1 gap-2 bg-transparent ${isCreateMode ? "md:grid-cols-3" : "md:grid-cols-4"}`}
              >
                <TabsTrigger
                  value="course"
                  className="flex h-auto w-full flex-col items-start gap-1 rounded-lg border border-border bg-card/60 px-4 py-3 text-left text-sm font-medium transition hover:border-primary data-[state=active]:border-primary data-[state=active]:bg-card"
                >
                  <BookOpenCheck className="h-5 w-5 text-primary" />
                  <span className="text-base font-semibold text-foreground">Contenido del curso</span>
                </TabsTrigger>
                <TabsTrigger
                  value="curriculum"
                  className="flex h-auto w-full flex-col items-start gap-1 rounded-lg border border-border bg-card/60 px-4 py-3 text-left text-sm font-medium transition hover:border-primary data-[state=active]:border-primary data-[state=active]:bg-card"
                >
                  <ListChecks className="h-5 w-5 text-primary" />
                  <span className="text-base font-semibold text-foreground">Plan de estudios</span>
                  {isCreateMode && (
                    <span className="text-xs text-muted-foreground">Define los módulos y lecciones del curso.</span>
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="instructor"
                  className="flex h-auto w-full flex-col items-start gap-1 rounded-lg border border-border bg-card/60 px-4 py-3 text-left text-sm font-medium transition hover:border-primary data-[state=active]:border-primary data-[state=active]:bg-card"
                >
                  <UserCircle className="h-5 w-5 text-primary" />
                  <span className="text-base font-semibold text-foreground">Instructor</span>
                </TabsTrigger>
                {!isCreateMode && (
                  <TabsTrigger
                    value="students"
                    className="flex h-auto w-full flex-col items-start gap-1 rounded-lg border border-border bg-card/60 px-4 py-3 text-left text-sm font-medium transition hover:border-primary data-[state=active]:border-primary data-[state=active]:bg-card"
                  >
                    <UsersRound className="h-5 w-5 text-primary" />
                    <span className="text-base font-semibold text-foreground">Personas inscritas</span>
                    <span className="text-xs text-muted-foreground">Consulta quiénes se han registrado al curso.</span>
                  </TabsTrigger>
                )}
              </TabsList>
              <p></p>
              <TabsContent value="course" className="space-y-6">
                <section className="space-y-6">
                  <header>
                    <h3 className="text-lg font-semibold text-foreground">Datos principales</h3>
                    <p className="text-sm text-muted-foreground">
                      Completa la información tal como te gustaría verla publicada en la web.
                    </p>
                  </header>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">Título del curso</label>
                      <input
                        type="text"
                        name="title"
                        placeholder="Ej. Taller de Storytelling para Redes"
                        value={formData.title}
                        onChange={handleTextChange("title")}
                        className="w-full rounded-lg border border-border bg-background px-4 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        disabled={isSaving}
                      />
                      <p className="mt-1 text-xs text-muted-foreground">El título debe ser breve y fácil de recordar.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">Categoría</label>
                      <input
                        type="text"
                        name="category"
                        placeholder="Ej. Comunicación Digital"
                        value={formData.category}
                        onChange={handleTextChange("category")}
                        className="w-full rounded-lg border border-border bg-background px-4 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        disabled={isSaving}
                      />
                      <p className="mt-1 text-xs text-muted-foreground">Este texto se mostrará públicamente como etiqueta.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">Categoría del catálogo</label>
                      <select
                        name="categoryId"
                        value={formData.categoryId ?? ""}
                        onChange={handleCategoryIdChange}
                        className="w-full rounded-lg border border-border bg-background px-4 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        disabled={isSaving}
                      >
                        <option value="">Sincronizar con categoría existente</option>
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-xs text-muted-foreground">Elige una categoría del sistema para mantener el catálogo ordenado.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">Nivel</label>
                      <select
                        name="level"
                        value={formData.level}
                        onChange={handleTextChange("level")}
                        className="w-full rounded-lg border border-border bg-background px-4 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        disabled={isSaving}
                      >
                        {LEVEL_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-xs text-muted-foreground">Selecciona el nivel que mejor describa la experiencia previa necesaria.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">Duración</label>
                      <input
                        type="text"
                        name="duration"
                        placeholder="Ej. 8 semanas (clases sabatinas)"
                        value={formData.duration}
                        onChange={handleTextChange("duration")}
                        className="w-full rounded-lg border border-border bg-background px-4 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        disabled={isSaving}
                      />
                      <p className="mt-1 text-xs text-muted-foreground">Puedes describir frecuencia y modalidad en una sola frase.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">Precio (S/)</label>
                      <input
                        type="number"
                        name="price"
                        min={0}
                        step={0.01}
                        placeholder="Ej. 149.90"
                        value={formData.price}
                        onChange={handleTextChange("price")}
                        className="w-full rounded-lg border border-border bg-background px-4 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        disabled={isSaving}
                      />
                      <p className="mt-1 text-xs text-muted-foreground">Introduce el precio final que se mostrará en la página.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">Estado</label>
                      <select
                        name="status"
                        value={formData.status}
                        onChange={handleTextChange("status")}
                        className="w-full rounded-lg border border-border bg-background px-4 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        disabled={isSaving}
                      >
                        {STATUS_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-xs text-muted-foreground"> Activo lo publica de inmediato; Borrador lo mantiene oculto.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">Fecha y hora programada</label>
                      <input
                        type="datetime-local"
                        name="scheduledAt"
                        value={formData.scheduledAt}
                        onChange={handleTextChange("scheduledAt")}
                        className="w-full rounded-lg border border-border bg-background px-4 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        disabled={isSaving}
                      />
                      <p className="mt-1 text-xs text-muted-foreground">
                        Si todavía no hay fecha confirmada, deja este campo vacío y lo podrás completar más adelante.
                      </p>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-foreground mb-2">Flyer o banner</label>
                      <div className="space-y-3">
                        {flyerPreview ? (
                          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border border-border bg-background">
                            <Image
                              src={flyerPreview}
                              alt={`Flyer del curso ${course.title}`}
                              fill
                              sizes="(min-width: 768px) 640px, 100vw"
                              className="object-cover"
                              priority={false}
                              unoptimized={flyerPreviewIsDataUrl}
                            />
                          </div>
                        ) : (
                          <div className="flex h-40 w-full items-center justify-center rounded-lg border border-dashed border-border bg-background/60 text-sm text-muted-foreground">
                            Aún no se ha cargado ningún flyer.
                          </div>
                        )}
                        <div className="flex flex-wrap gap-3">
                          <label
                            className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:border-primary hover:text-primary ${isSaving ? "pointer-events-none opacity-60" : ""}`}
                          >
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={handleFlyerChange}
                              disabled={isSaving}
                            />
                            Subir imagen
                          </label>
                          {flyerPreview && (
                            <button
                              type="button"
                              onClick={handleFlyerRemove}
                              className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:border-destructive hover:text-destructive disabled:opacity-60"
                              disabled={isSaving}
                            >
                              Quitar flyer
                            </button>
                          )}
                        </div>
                        {flyerError && <p className="text-xs text-destructive">{flyerError}</p>}
                        <p className="text-xs text-muted-foreground">
                          Recomendación: usa un archivo horizontal (mínimo 1280x720 px). La imagen se guarda en la carpeta
                          <span className="font-mono text-foreground"> flyers/</span> del proyecto para mostrarla como fondo en la página del curso.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">Descripción</label>
                    <textarea
                      name="description"
                      placeholder="Describe el propósito del curso, a quién ayuda y qué resultados puede esperar la persona participante."
                      value={formData.description}
                      onChange={handleTextChange("description")}
                      rows={5}
                      className="w-full rounded-lg border border-border bg-background px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                      disabled={isSaving}
                    />
                    <p className="mt-1 text-xs text-muted-foreground">Incluye máximo tres ideas clave en párrafos cortos.</p>
                  </div>
                </section>

                <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg border border-border bg-background p-4">
                    <p className="text-xs text-muted-foreground">Plan de estudios</p>
                    <p className="text-2xl font-semibold text-foreground">{filledCurriculumModules.length}</p>
                    <p className="text-xs text-muted-foreground">módulos listados</p>
                  </div>
                  <div className="rounded-lg border border-border bg-background p-4">
                    <p className="text-xs text-muted-foreground">Estudiantes registrados</p>
                    <p className="text-2xl font-semibold text-foreground">{students.length}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-background p-4">
                    <p className="text-xs text-muted-foreground">Nivel actual</p>
                    <p className="text-lg font-semibold text-foreground">
                      {LEVEL_OPTIONS.find((option) => option.value === formData.level)?.label ?? formData.level}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-background p-4">
                    <p className="text-xs text-muted-foreground">Estado de publicación</p>
                    <p className="text-lg font-semibold text-foreground">
                      {STATUS_OPTIONS.find((option) => option.value === formData.status)?.label ?? formData.status}
                    </p>
                  </div>
                </section>
              </TabsContent>

              <TabsContent value="curriculum" className="space-y-6">
                <section className="space-y-4">
                  <header className="space-y-1">
                    <h3 className="text-lg font-semibold text-foreground">Estructura del curso</h3>
                    <p className="text-sm text-muted-foreground">
                      Organiza los módulos que la audiencia recorrerá. Cada entrada indicará un bloque temático y la cantidad de lecciones estimadas.
                    </p>
                  </header>
                  <div className="space-y-4">
                    {curriculumData.map((module, index) => (
                      <div
                        key={module.key}
                        className="rounded-lg border border-border bg-background/80 p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                            Módulo {index + 1}
                          </span>
                          {canEditCurriculum && (
                            <button
                              type="button"
                              onClick={() => handleCurriculumRemove(module.key)}
                              className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1 text-xs font-medium text-muted-foreground transition hover:border-destructive hover:text-destructive disabled:opacity-60"
                              disabled={isSaving || curriculumData.length === 1}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Quitar
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                          <div className="md:col-span-2">
                            <label className="block text-sm font-medium text-foreground mb-2">Nombre del módulo</label>
                            <input
                              type="text"
                              value={module.name}
                              onChange={handleCurriculumNameChange(module.key)}
                              placeholder="Ej. Fundamentos y estrategias"
                              disabled={isSaving}
                              className="w-full rounded-lg border border-border bg-background px-4 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-foreground mb-2">Lecciones</label>
                            <input
                              type="number"
                              min={0}
                              value={module.lessons}
                              onChange={handleCurriculumLessonsChange(module.key)}
                              disabled={isSaving}
                              className="w-full rounded-lg border border-border bg-background px-4 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                            />
                            <p className="mt-1 text-xs text-muted-foreground">Ingresa la cantidad aproximada de lecciones.</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                    {canEditCurriculum && (
                      <button
                        type="button"
                        onClick={handleCurriculumAdd}
                        className="inline-flex items-center gap-2 rounded-lg border border-dashed border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:border-primary hover:text-primary disabled:opacity-60"
                        disabled={isSaving}
                      >
                        <Plus className="h-4 w-4" />
                        Agregar módulo
                      </button>
                    )}
                    {!isCreateMode && (
                      <p className="text-xs text-muted-foreground">
                        Al guardar, el plan de estudios se actualizará para quienes consulten este curso.
                      </p>
                    )}
                  </div>
                </section>
              </TabsContent>

              <TabsContent value="instructor" className="space-y-6">
                <section className="space-y-4">
                  <header>
                    <h3 className="text-lg font-semibold text-foreground">Presentación del instructor</h3>
                    <p className="text-sm text-muted-foreground">
                      Mantén este texto cercano y profesional; ayudará a generar confianza en la audiencia.
                    </p>
                  </header>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="md:col-span-1">
                      <label className="block text-sm font-medium text-foreground mb-2">Nombre completo</label>
                      <input
                        type="text"
                        name="instructorName"
                        placeholder="Ej. Laura Martínez"
                        value={instructorData.name}
                        onChange={handleInstructorTextChange("name")}
                        className="w-full rounded-lg border border-border bg-background px-4 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        disabled={isSaving}
                      />
                      <p className="mt-1 text-xs text-muted-foreground">Utiliza el nombre tal como se debe mostrar en certificados o diplomas.</p>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-foreground mb-2">Biografía</label>
                      <textarea
                        name="instructorBio"
                        placeholder="Cuenta en pocas frases quién es la persona instructora, su experiencia principal y el enfoque que tendrá en el curso."
                        value={instructorData.bio}
                        onChange={handleInstructorTextChange("bio")}
                        rows={5}
                        className="w-full rounded-lg border border-border bg-background px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        disabled={isSaving}
                      />
                      <p className="mt-1 text-xs text-muted-foreground">Sugerencia: combina trayectoria, resultados y estilo de enseñanza.</p>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-foreground mb-2">Experiencia destacada</label>
                      <div className="space-y-3">
                        {instructorData.experienceItems.map((item, index) => (
                          <div
                            key={`experience-${index}`}
                            className="flex flex-col gap-2 rounded-lg border border-border bg-background/80 p-3 sm:flex-row sm:items-center"
                          >
                            <div className="flex-1">
                              <input
                                type="text"
                                name={`instructorExperience-${index}`}
                                placeholder="Ej. Lideró proyectos de transformación digital en el sector público"
                                value={item}
                                onChange={handleExperienceItemChange(index)}
                                className="w-full rounded-lg border border-border bg-background px-4 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                                disabled={isSaving}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => removeExperienceItem(index)}
                              className="inline-flex items-center gap-1 self-start rounded-lg border border-border px-3 py-2 text-xs font-medium text-muted-foreground transition hover:border-destructive hover:text-destructive disabled:opacity-60"
                              disabled={isSaving || instructorData.experienceItems.length === 1}
                              aria-label={`Eliminar logro ${index + 1}`}
                            >
                              <Trash2 className="h-4 w-4" />
                              Quitar
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={addExperienceItem}
                          className="inline-flex items-center gap-2 rounded-lg border border-dashed border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:border-primary hover:text-primary disabled:opacity-60"
                          disabled={isSaving}
                        >
                          <Plus className="h-4 w-4" />
                          Agregar logro
                        </button>
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Escribe una idea concreta por tarjeta. El sitio mostrará cada entrada como viñeta en la página del curso.
                      </p>
                    </div>
                  </div>
                </section>
              </TabsContent>

              {!isCreateMode && (
                <TabsContent value="students" className="space-y-4">
                  <section className="space-y-4">
                    <header>
                      <h3 className="text-lg font-semibold text-foreground">Personas inscritas ({students.length})</h3>
                      <p className="text-sm text-muted-foreground">
                        Esta lista es de solo lectura. Si necesitas gestionar inscripciones, comunícate con soporte académico.
                      </p>
                    </header>
                    <div className="overflow-x-auto rounded-lg border border-border">
                      <table className="w-full text-sm">
                        <thead className="border-b border-border bg-background/70">
                          <tr>
                            <th className="px-4 py-3 text-left text-foreground font-semibold">Nombre</th>
                            <th className="px-4 py-3 text-left text-foreground font-semibold">Email</th>
                            <th className="px-4 py-3 text-left text-foreground font-semibold">Fecha de inscripción</th>
                            <th className="px-4 py-3 text-left text-foreground font-semibold">Progreso</th>
                          </tr>
                        </thead>
                        <tbody>
                          {isLoadingStudents ? (
                            <tr>
                              <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                                Cargando estudiantes...
                              </td>
                            </tr>
                          ) : studentsError ? (
                            <tr>
                              <td colSpan={4} className="px-4 py-6 text-center text-destructive">
                                {studentsError}
                              </td>
                            </tr>
                          ) : students.length > 0 ? (
                            students.map((student) => (
                              <tr key={student.id} className="border-b border-border hover:bg-background/50 transition-colors">
                                <td className="px-4 py-3 text-foreground font-medium">{student.name}</td>
                                <td className="px-4 py-3 text-muted-foreground">{student.email}</td>
                                <td className="px-4 py-3 text-muted-foreground">{student.enrolledDate}</td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    <div className="h-2 w-24 overflow-hidden rounded-full bg-background">
                                      <div
                                        className="h-full rounded-full bg-accent transition-all"
                                        style={{ width: `${student.progress}%` }}
                                      />
                                    </div>
                                    <span className="text-sm text-muted-foreground">{student.progress}%</span>
                                  </div>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                                Aún no hay estudiantes inscritos.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </TabsContent>
              )}
            </Tabs>
          </div>

          <div className="sticky bottom-0 bg-card border-t border-border px-6 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            {saveError && <p className="text-sm text-destructive">{saveError}</p>}
            <div className="flex items-center gap-4 md:ml-auto">
              <button
                onClick={onClose}
                className="px-6 py-2 border border-border text-foreground rounded-lg font-semibold hover:bg-background transition-colors disabled:opacity-60"
                disabled={isSaving}
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                className="px-6 py-2 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60"
                disabled={isSaving}
              >
                {primaryButtonLabel}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
