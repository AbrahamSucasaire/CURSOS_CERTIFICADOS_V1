"use client"

import { X, Users, CheckCircle2, Loader2, Search, Filter, SortAsc, SortDesc, BadgeCheck, Eye } from "lucide-react"
import { useLanguage } from "@/context/language-context"
import type { CourseDetailPayload } from "@/lib/course-transformers"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import CertificateModal from "@/components/certificate-modal"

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
        for (const c of list) map.set(c.dni, true)
        setStudentCertificates(map)
      } catch {
        // silent fail; UI still allows manual actions
      }
    }
    loadCertificates()
  }, [detail?.id])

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
      const certData = {
        studentName: cert.studentName,
        courseName: cert.courseName,
        completionDate: new Date(cert.completionDate).toLocaleDateString(),
        certificateNumber: cert.certificateNumber,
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
      const body = {
        studentName: enrollment.studentName,
        dni: enrollment.dni,
        courseName: detail?.title ?? "",
        completionDate: new Date().toISOString().slice(0,10),
        certificateNumber: `${courseId}-${enrollment.dni}-${Date.now()}`,
        status: "PENDING",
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
    } catch (e: any) {
      toast.error(t("certificateDownloadError"), { description: t("certificateDownloadErrorDescription") })
    } finally {
      setGeneratingId(null)
    }
  }

  return (
    <div className={`fixed inset-0 z-50 ${isOpen ? 'flex' : 'hidden'} items-center justify-center`}>
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-card border border-border rounded-2xl shadow-2xl w-[96vw] max-w-[1280px] max-h-[92vh] overflow-hidden">
        <div className="border-b border-border px-6 py-4 flex items-center justify-between bg-background/60 backdrop-blur">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-foreground">{t("admin.courseDetails")}</h2>
            {detail && (
              <p className="text-sm text-muted-foreground">{detail.title} • {detail.instructor.name}</p>
            )}
          </div>
          <button onClick={onClose} aria-label="close" className="p-2 hover:bg-background rounded-lg transition-colors text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 space-y-4">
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
            <div className="bg-background border border-border rounded-xl p-4">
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
            <div className="border border-border rounded-xl overflow-hidden bg-background">
              <div className="p-3 border-b border-border bg-background/50">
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
                        <option value={10}>10</option>
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                      </select>
                    </div>
                  </div>
                  {detail.enrollments && detail.enrollments.length > 0 ? (
                    <div className="overflow-x-auto overflow-y-auto max-h-[55vh] relative">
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
        </div>
      </div>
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
