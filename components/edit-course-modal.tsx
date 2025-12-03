"use client"

import type React from "react"
import { useEffect, useState } from "react"
import { X, Plus, Trash2 } from "lucide-react"

interface Student {
  id: string
  name: string
  email: string
  enrolledDate: string
  progress: number
  isPersisted?: boolean
}

interface EditCourseModalProps {
  isOpen: boolean
  onClose: () => void
  course: {
    id: string
    title: string
    category: string
    instructor: string
    description?: string
    price?: number
    level?: string
    duration?: string
    status: "active" | "draft" | "archived"
  }
  onSave: (updatedCourse: any) => void
}

export default function EditCourseModal({ isOpen, onClose, course, onSave }: EditCourseModalProps) {
  const [formData, setFormData] = useState({
    title: course.title,
    category: course.category,
    instructor: course.instructor,
    description: course.description || "",
    price: course.price || 0,
    level: course.level || "Beginner",
    duration: course.duration || "8 weeks",
    status: course.status,
  })

  const [students, setStudents] = useState<Student[]>([])
  const [newStudent, setNewStudent] = useState({ name: "", email: "" })
  const [showStudentForm, setShowStudentForm] = useState(false)
  const [isLoadingStudents, setIsLoadingStudents] = useState(false)
  const [studentsError, setStudentsError] = useState<string | null>(null)

  useEffect(() => {
    setFormData({
      title: course.title,
      category: course.category,
      instructor: course.instructor,
      description: course.description || "",
      price: course.price || 0,
      level: course.level || "Beginner",
      duration: course.duration || "8 weeks",
      status: course.status,
    })
  }, [course])

  useEffect(() => {
    if (!isOpen) {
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
            isPersisted: true,
          })),
        )
      } catch (error) {
        console.error("[EditCourseModal] Unable to load students", error)
        if (!cancelled) {
          setStudentsError("Unable to load students for this course.")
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
  }, [course.id, isOpen])

  if (!isOpen) return null

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }))
  }

  const handleAddStudent = () => {
    if (newStudent.name && newStudent.email) {
      setStudents([
        ...students,
        {
          id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `temp-${Date.now()}`,
          name: newStudent.name,
          email: newStudent.email,
          enrolledDate: new Date().toISOString().split("T")[0],
          progress: 0,
        },
      ])
      setNewStudent({ name: "", email: "" })
      setShowStudentForm(false)
    }
  }

  const handleRemoveStudent = (id: string) => {
    setStudents(students.filter((s) => s.id !== id))
  }

  const handleSave = () => {
    onSave({
      ...formData,
      students: students.map(({ isPersisted, ...student }) => student),
    })
    onClose()
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-40" onClick={onClose} />
      <div className="fixed inset-0 z-50 overflow-y-auto flex items-start justify-center pt-8 px-4">
        <div className="bg-card border border-border rounded-lg shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
          {/* Header */}
          <div className="sticky top-0 bg-card border-b border-border px-6 py-4 flex items-center justify-between">
            <h2 className="text-2xl font-bold text-foreground">Edit Course</h2>
            <button
              onClick={onClose}
              className="p-2 hover:bg-background rounded-lg transition-colors text-muted-foreground hover:text-foreground"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 space-y-8">
            {/* Course Information Section */}
            <div>
              <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
                <span className="w-1 h-6 bg-primary rounded" />
                Course Information
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">Course Title</label>
                  <input
                    type="text"
                    name="title"
                    value={formData.title}
                    onChange={handleInputChange}
                    className="w-full px-4 py-2 bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">Instructor</label>
                  <input
                    type="text"
                    name="instructor"
                    value={formData.instructor}
                    onChange={handleInputChange}
                    className="w-full px-4 py-2 bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">Category</label>
                  <input
                    type="text"
                    name="category"
                    value={formData.category}
                    onChange={handleInputChange}
                    className="w-full px-4 py-2 bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">Level</label>
                  <select
                    name="level"
                    value={formData.level}
                    onChange={handleInputChange}
                    className="w-full px-4 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option>Beginner</option>
                    <option>Intermediate</option>
                    <option>Advanced</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">Price ($)</label>
                  <input
                    type="number"
                    name="price"
                    value={formData.price}
                    onChange={handleInputChange}
                    className="w-full px-4 py-2 bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">Status</label>
                  <select
                    name="status"
                    value={formData.status}
                    onChange={handleInputChange}
                    className="w-full px-4 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="active">Active</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>
              <div className="mt-4">
                <label className="block text-sm font-medium text-foreground mb-2">Description</label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleInputChange}
                  rows={4}
                  className="w-full px-4 py-2 bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            {/* Students Management Section */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
                  <span className="w-1 h-6 bg-accent rounded" />
                  Students Enrolled ({students.length})
                </h3>
                {!showStudentForm && (
                  <button
                    onClick={() => setShowStudentForm(true)}
                    className="inline-flex items-center gap-2 px-3 py-2 bg-accent text-accent-foreground rounded-lg font-semibold hover:bg-accent/90 transition-colors text-sm"
                  >
                    <Plus className="w-4 h-4" /> Add Student
                  </button>
                )}
              </div>

              {/* Add Student Form */}
              {showStudentForm && (
                <div className="mb-6 p-4 bg-background border border-border rounded-lg">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <input
                      type="text"
                      placeholder="Student Name"
                      value={newStudent.name}
                      onChange={(e) => setNewStudent({ ...newStudent, name: e.target.value })}
                      className="px-4 py-2 bg-card border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                    <input
                      type="email"
                      placeholder="Student Email"
                      value={newStudent.email}
                      onChange={(e) => setNewStudent({ ...newStudent, email: e.target.value })}
                      className="px-4 py-2 bg-card border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={handleAddStudent}
                      className="px-4 py-2 bg-accent text-accent-foreground rounded-lg font-semibold hover:bg-accent/90 transition-colors"
                    >
                      Add
                    </button>
                    <button
                      onClick={() => setShowStudentForm(false)}
                      className="px-4 py-2 bg-background border border-border text-foreground rounded-lg font-semibold hover:bg-background/50 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Students List */}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-border bg-background/50">
                    <tr>
                      <th className="px-4 py-3 text-left text-foreground font-semibold">Student Name</th>
                      <th className="px-4 py-3 text-left text-foreground font-semibold">Email</th>
                      <th className="px-4 py-3 text-left text-foreground font-semibold">Enrolled Date</th>
                      <th className="px-4 py-3 text-left text-foreground font-semibold">Progress</th>
                      <th className="px-4 py-3 text-left text-foreground font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isLoadingStudents ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                          Loading students...
                        </td>
                      </tr>
                    ) : studentsError ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-destructive">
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
                              <div className="w-16 h-2 bg-background rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-accent rounded-full transition-all"
                                  style={{ width: `${student.progress}%` }}
                                />
                              </div>
                              <span className="text-sm text-muted-foreground">{student.progress}%</span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              onClick={() => handleRemoveStudent(student.id)}
                              className="p-1.5 hover:bg-background rounded-lg transition-colors text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                          No students enrolled yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="sticky bottom-0 bg-card border-t border-border px-6 py-4 flex items-center justify-end gap-4">
            <button
              onClick={onClose}
              className="px-6 py-2 border border-border text-foreground rounded-lg font-semibold hover:bg-background transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-6 py-2 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors"
            >
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
