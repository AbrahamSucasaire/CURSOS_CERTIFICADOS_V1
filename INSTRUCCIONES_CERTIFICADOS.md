# Mejoras pendientes para certificados

## Cambios necesarios en course-detail-modal.tsx

### 1. Agregar estado para trackear certificados existentes (línea ~66):

```tsx
const [studentCertificates, setStudentCertificates] = useState<Map<string, boolean>>(new Map())

// Load certificates status when detail changes
useMemo(() => {
  if (!detail?.id || !detail?.enrollments) return
  const loadCertificates = async () => {
    try {
      const courseId = Number(detail.id)
      const res = await fetch(`/api/certificates?courseId=${courseId}`)
      const data = await res.json()
      if (res.ok && data.certificates) {
        const certMap = new Map<string, boolean>()
        data.certificates.forEach((cert: any) => {
          certMap.set(cert.dni, true)
        })
        setStudentCertificates(certMap)
      }
    } catch (e) {
      console.error('[loadCertificates] Error:', e)
    }
  }
  loadCertificates()
}, [detail?.id, detail?.enrollments])
```

### 2. Mejorar mensaje en viewCertificate cuando no hay certificado (línea ~95):

```tsx
if (!cert) {
  console.log('[viewCertificate] No certificate found for DNI:', enrollment.dni)
  toast.warning(t("noCertificateFound"), { 
    description: `${enrollment.studentName} aún no tiene un certificado generado. Usa el botón "Generar Certificado" primero.`,
    duration: 5000
  })
  return
}
```

### 3. Actualizar mapa después de generar certificado (línea ~142):

```tsx
const data = await res.json().catch(()=>({}))
if (!res.ok) throw new Error(data?.message || "certificate_error")

// Update certificates map
setStudentCertificates(prev => new Map(prev).set(enrollment.dni, true))

toast.success(t("certificateDownloadReady"), { 
  description: `Certificado generado exitosamente para ${enrollment.studentName}`,
  duration: 4000
})
```

### 4. Agregar columna "Certificado" en el header de la tabla (línea ~290):

```tsx
<th className="px-2 py-1.5 text-left font-semibold">{t("admin.progress")}</th>
<th className="px-2 py-1.5 text-left font-semibold">{t("admin.paymentStatus")}</th>
<th className="px-2 py-1.5 text-left font-semibold">Certificado</th>
<th className="sticky right-0 z-20 bg-background px-2 py-1.5 text-left font-semibold border-l border-border">Acciones</th>
```

### 5. Agregar celda con indicador de certificado (después de celda de pago, línea ~330):

```tsx
</td>
<td className="px-2 py-1.5">
  {studentCertificates.get(enrollment.dni) ? (
    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300 rounded text-[10px] font-semibold">
      <BadgeCheck className="w-2.5 h-2.5" />
      Generado
    </span>
  ) : (
    <span className="text-[10px] text-muted-foreground">Sin cert.</span>
  )}
</td>
```

### 6. Modificar botón generar para deshabilitar si ya existe (línea ~350):

```tsx
<button
  onClick={() => {
    if (studentCertificates.get(enrollment.dni)) {
      toast.warning("Certificado ya existe", { 
        description: `${enrollment.studentName} ya tiene un certificado generado para este curso.`,
        duration: 4000
      })
      return
    }
    const proceed = window.confirm(t("confirmGenerateCertificate") || "¿Generar certificado?")
    if (proceed) generateCertificate(enrollment)
  }}
  disabled={generatingId === enrollment.id || studentCertificates.get(enrollment.dni)}
  title={studentCertificates.get(enrollment.dni) ? "Certificado ya generado" : t("generateCertificateButton")}
  className="inline-flex items-center justify-center p-1 bg-primary text-primary-foreground rounded hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
>
  {generatingId === enrollment.id ? (
    <Loader2 className="w-3 h-3 animate-spin" />
  ) : (
    <BadgeCheck className="w-3 h-3" />
  )}
</button>
```

## Resultado esperado:

✅ Solo se puede generar UN certificado por alumno por curso
✅ Indicador visual en la tabla mostrando si tiene certificado
✅ Botón "Generar" deshabilitado si ya existe el certificado
✅ Toast de advertencia claro cuando se intenta ver un certificado inexistente
✅ Toast de advertencia si se intenta generar un certificado duplicado
✅ Mensaje de éxito personalizado con el nombre del estudiante
