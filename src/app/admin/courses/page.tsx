
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  Plus,
  Search,
  BookOpen,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Users,
  UserPlus,
  X,
  Loader2,
  GraduationCap,
} from "lucide-react";

type Course = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  created_by: string;
  is_published: boolean;
  created_at: string;
};

type Student = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  role: string;
};

type Enrollment = {
  id: string;
  course_id: string;
  student_id: string;
  enrolled_at: string;
};

const supabase = createClient();

const initialForm = {
  title: "",
  description: "",
  category: "General",
};

const buttonStyle = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 7,
  padding: "9px 12px",
  borderRadius: 9,
  border: "1px solid var(--border, #e5e5e5)",
  background: "var(--card, #fff)",
  color: "inherit",
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
} as const;

const primaryButtonStyle = {
  ...buttonStyle,
  background: "var(--primary, #315fca)",
  color: "#fff",
  border: "1px solid var(--primary, #315fca)",
} as const;

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enrollmentSaving, setEnrollmentSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState(initialForm);
  const [message, setMessage] = useState("");

  const [activeCourse, setActiveCourse] = useState<Course | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Session login tidak ditemukan.");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profileError) throw profileError;

      if (profile?.role !== "admin") {
        throw new Error("Akses hanya tersedia untuk administrator.");
      }

      const [
        coursesResult,
        studentsResult,
        enrollmentsResult,
      ] = await Promise.all([
        supabase
          .from("courses")
          .select(
            "id, title, description, category, created_by, is_published, created_at"
          )
          .order("created_at", { ascending: false }),

        supabase
          .from("profiles")
          .select("id, full_name, avatar_url, role")
          .eq("role", "student")
          .order("full_name", { ascending: true }),

        supabase
          .from("course_enrollments")
          .select("id, course_id, student_id, enrolled_at"),
      ]);

      if (coursesResult.error) throw coursesResult.error;
      if (studentsResult.error) throw studentsResult.error;
      if (enrollmentsResult.error) throw enrollmentsResult.error;

      setCourses((coursesResult.data ?? []) as Course[]);
      setStudents((studentsResult.data ?? []) as Student[]);
      setEnrollments((enrollmentsResult.data ?? []) as Enrollment[]);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Gagal memuat data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredCourses = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    if (!keyword) return courses;

    return courses.filter(
      (course) =>
        course.title.toLowerCase().includes(keyword) ||
        (course.description ?? "").toLowerCase().includes(keyword) ||
        (course.category ?? "").toLowerCase().includes(keyword)
    );
  }, [courses, search]);

  const publishedCount = courses.filter(
    (course) => course.is_published
  ).length;

  const totalEnrollments = enrollments.length;

  const activeEnrollments = enrollments.filter(
    (enrollment) => enrollment.course_id === activeCourse?.id
  );

  const enrolledStudentIds = activeEnrollments.map(
    (enrollment) => enrollment.student_id
  );

  const availableStudents = students.filter(
    (student) => !enrolledStudentIds.includes(student.id)
  );

  const inputStyle = {
    width: "100%",
    padding: "11px 13px",
    border: "1px solid var(--border, #ddd)",
    borderRadius: 9,
    background: "var(--background, #fff)",
    color: "inherit",
    font: "inherit",
    fontSize: 13,
    boxSizing: "border-box" as const,
  };

  function openCreateForm() {
    setEditingId(null);
    setForm(initialForm);
    setMessage("");
    setShowForm(true);
  }

  function openEditForm(course: Course) {
    setEditingId(course.id);
    setForm({
      title: course.title,
      description: course.description ?? "",
      category: course.category ?? "General",
    });
    setMessage("");
    setShowForm(true);
  }

  async function handleSaveCourse() {
    if (!form.title.trim()) {
      setMessage("Course title wajib diisi.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      if (editingId) {
        const { error } = await supabase
          .from("courses")
          .update({
            title: form.title.trim(),
            description: form.description.trim(),
            category: form.category.trim() || "General",
          })
          .eq("id", editingId);

        if (error) throw error;
      } else {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
          throw new Error("Session login tidak ditemukan.");
        }

        const { error } = await supabase.from("courses").insert({
          title: form.title.trim(),
          description: form.description.trim(),
          category: form.category.trim() || "General",
          created_by: user.id,
          is_published: false,
        });

        if (error) throw error;
      }

      setShowForm(false);
      setForm(initialForm);
      setEditingId(null);
      await loadData();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Gagal menyimpan course."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteCourse(course: Course) {
    const confirmed = window.confirm(
      `Hapus course "${course.title}"? Data course terkait juga dapat terpengaruh.`
    );

    if (!confirmed) return;

    setMessage("");

    const { error } = await supabase
      .from("courses")
      .delete()
      .eq("id", course.id);

    if (error) {
      setMessage(error.message);
      return;
    }

    if (activeCourse?.id === course.id) {
      setActiveCourse(null);
    }

    await loadData();
  }

  async function handleTogglePublish(course: Course) {
    setMessage("");

    const { error } = await supabase
      .from("courses")
      .update({ is_published: !course.is_published })
      .eq("id", course.id);

    if (error) {
      setMessage(error.message);
      return;
    }

    await loadData();
  }

  async function handleAddStudent() {
    if (!activeCourse || !selectedStudentId) {
      setMessage("Pilih student terlebih dahulu.");
      return;
    }

    setEnrollmentSaving(true);
    setMessage("");

    try {
      const { error } = await supabase
        .from("course_enrollments")
        .insert({
          course_id: activeCourse.id,
          student_id: selectedStudentId,
        });

      if (error) throw error;

      setSelectedStudentId("");
      await loadData();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Gagal menambahkan student."
      );
    } finally {
      setEnrollmentSaving(false);
    }
  }

  async function handleRemoveStudent(enrollment: Enrollment) {
    const student = students.find(
      (item) => item.id === enrollment.student_id
    );

    const confirmed = window.confirm(
      `Hapus ${student?.full_name || "student"} dari course ini?`
    );

    if (!confirmed) return;

    setMessage("");

    const { error } = await supabase
      .from("course_enrollments")
      .delete()
      .eq("id", enrollment.id);

    if (error) {
      setMessage(error.message);
      return;
    }

    await loadData();
  }

  return (
    <AppShell
      title="Manage Courses"
      subtitle="Create, edit, and organize your learning courses."
      role="admin"
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        {/* Toolbar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 14,
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "0 13px",
              width: 320,
              maxWidth: "100%",
              border: "1px solid var(--border, #e5e5e5)",
              borderRadius: 10,
              background: "var(--card, #fff)",
            }}
          >
            <Search size={17} color="var(--muted, #888)" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search courses..."
              style={{
                border: "none",
                outline: "none",
                background: "transparent",
                color: "inherit",
                padding: "12px 0",
                width: "100%",
                fontSize: 13,
              }}
            />
          </div>

          <button
            type="button"
            onClick={openCreateForm}
            style={primaryButtonStyle}
          >
            <Plus size={17} />
            Create course
          </button>
        </div>

        {message && (
          <div
            style={{
              padding: 13,
              borderRadius: 9,
              background: "#fff0f0",
              border: "1px solid #ffd2d2",
              color: "#b42318",
              fontSize: 13,
            }}
          >
            {message}
          </div>
        )}

        {/* Summary */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 14,
          }}
        >
          <div className="quiz-summary-card">
            <span>All courses</span>
            <strong>{courses.length}</strong>
          </div>

          <div className="quiz-summary-card">
            <span>Published courses</span>
            <strong>{publishedCount}</strong>
          </div>

          <div className="quiz-summary-card">
            <span>Total enrollments</span>
            <strong>{totalEnrollments}</strong>
          </div>
        </div>

        {/* Course list */}
        <section>
          <div style={{ marginBottom: 16 }}>
            <h2 style={{ margin: 0, fontSize: 17 }}>All courses</h2>
            <p
              style={{
                margin: "5px 0 0",
                color: "var(--muted, #777)",
                fontSize: 12,
              }}
            >
              {courses.length} courses in total
            </p>
          </div>

          {loading ? (
            <div
              style={{
                minHeight: 220,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                color: "var(--muted, #777)",
              }}
            >
              <Loader2 className="spin" size={20} />
              Loading courses...
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="quiz-empty">
              <BookOpen size={30} />
              <h3>No courses found</h3>
              <p>
                {search
                  ? "Try another search keyword."
                  : "Create your first learning course."}
              </p>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                gap: 18,
              }}
            >
              {filteredCourses.map((course) => {
                const courseEnrollments = enrollments.filter(
                  (item) => item.course_id === course.id
                );

                return (
                  <article
                    key={course.id}
                    style={{
                      border: "1px solid var(--border, #e5e5e5)",
                      borderRadius: 14,
                      background: "var(--card, #fff)",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        height: 135,
                        display: "grid",
                        placeItems: "center",
                        background: "var(--background, #f3f4f6)",
                        color: "var(--muted, #777)",
                      }}
                    >
                      <BookOpen size={42} strokeWidth={1.6} />
                    </div>

                    <div style={{ padding: 17 }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
                          marginBottom: 13,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 11,
                            color: "var(--muted, #777)",
                          }}
                        >
                          {course.category || "General"}
                        </span>

                        <span
                          className="status-pill"
                          style={{
                            background: course.is_published
                              ? "#eaf8ef"
                              : "#fff4dc",
                            color: course.is_published
                              ? "#187442"
                              : "#9a6700",
                          }}
                        >
                          {course.is_published ? "Published" : "Draft"}
                        </span>
                      </div>

                      <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>
                        {course.title}
                      </h3>

                      <p
                        style={{
                          margin: "0 0 18px",
                          minHeight: 36,
                          fontSize: 12,
                          lineHeight: 1.6,
                          color: "var(--muted, #777)",
                        }}
                      >
                        {course.description || "No description available."}
                      </p>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 7,
                          fontSize: 12,
                          color: "var(--muted, #777)",
                          marginBottom: 17,
                        }}
                      >
                        <Users size={15} />
                        {courseEnrollments.length} students enrolled
                      </div>

                      {/* Action buttons: fixed three-column layout */}
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr) 38px",
                          gap: 7,
                          alignItems: "center",
                        }}
                      >
                        <button
                          type="button"
                          style={{
                            ...buttonStyle,
                            width: "100%",
                            minWidth: 0,
                            padding: "9px 4px",
                            whiteSpace: "nowrap",
                          }}
                          onClick={() => openEditForm(course)}
                        >
                          <Pencil size={13} />
                          Edit
                        </button>

                        <button
                          type="button"
                          style={{
                            ...buttonStyle,
                            width: "100%",
                            minWidth: 0,
                            padding: "9px 4px",
                            whiteSpace: "nowrap",
                          }}
                          onClick={() => handleTogglePublish(course)}
                        >
                          {course.is_published ? (
                            <EyeOff size={13} />
                          ) : (
                            <Eye size={13} />
                          )}
                          {course.is_published ? "Unpublish" : "Publish"}
                        </button>

                        <button
                          type="button"
                          style={{
                            ...buttonStyle,
                            width: 38,
                            height: 36,
                            padding: 0,
                            color: "#dc4545",
                          }}
                          onClick={() => handleDeleteCourse(course)}
                          title="Delete course"
                          aria-label="Delete course"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveCourse(course);
                          setSelectedStudentId("");
                          setMessage("");
                        }}
                        style={{
                          ...buttonStyle,
                          width: "100%",
                          marginTop: 12,
                          background: "var(--background, #f5f5f5)",
                        }}
                      >
                        <Users size={15} />
                        Manage students
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Create / Edit course modal */}
      {showForm && (
        <div
          onClick={() => setShowForm(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            background: "rgba(15,23,42,0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 520,
              background: "var(--card, #fff)",
              color: "var(--foreground, #171717)",
              border: "1px solid var(--border, #e5e5e5)",
              borderRadius: 15,
              padding: 24,
              boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 23,
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: 20 }}>
                  {editingId ? "Edit course" : "Create course"}
                </h2>
                <p
                  style={{
                    margin: "6px 0 0",
                    color: "var(--muted, #777)",
                    fontSize: 12,
                  }}
                >
                  Enter your course information.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                style={buttonStyle}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 17 }}>
              <label style={{ display: "grid", gap: 7, fontSize: 13 }}>
                Course title
                <input
                  style={inputStyle}
                  value={form.title}
                  onChange={(e) =>
                    setForm({ ...form, title: e.target.value })
                  }
                  placeholder="Enter course title"
                />
              </label>

              <label style={{ display: "grid", gap: 7, fontSize: 13 }}>
                Category
                <input
                  style={inputStyle}
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value })
                  }
                  placeholder="General"
                />
              </label>

              <label style={{ display: "grid", gap: 7, fontSize: 13 }}>
                Description
                <textarea
                  style={{
                    ...inputStyle,
                    minHeight: 100,
                    resize: "vertical",
                  }}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Describe this course..."
                />
              </label>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
                marginTop: 24,
                paddingTop: 17,
                borderTop: "1px solid var(--border, #e5e5e5)",
              }}
            >
              <button
                type="button"
                style={buttonStyle}
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>

              <button
                type="button"
                style={primaryButtonStyle}
                disabled={saving}
                onClick={handleSaveCourse}
              >
                {saving && <Loader2 className="spin" size={15} />}
                {editingId ? "Save changes" : "Create course"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manage students modal */}
      {activeCourse && (
        <div
          onClick={() => setActiveCourse(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10001,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
            background: "rgba(15,23,42,0.55)",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "relative",
              width: "100%",
              maxWidth: 650,
              maxHeight: "85vh",
              overflowY: "auto",
              boxSizing: "border-box",
              padding: 24,
              borderRadius: 16,
              border: "1px solid var(--border, #e5e5e5)",
              background: "var(--card, #fff)",
              color: "var(--foreground, #171717)",
              boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 15,
                marginBottom: 23,
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: 21 }}>
                  Manage students
                </h2>
                <p
                  style={{
                    margin: "6px 0 0",
                    color: "var(--muted, #777)",
                    fontSize: 13,
                  }}
                >
                  {activeCourse.title}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setActiveCourse(null)}
                style={buttonStyle}
                aria-label="Close modal"
              >
                <X size={17} />
              </button>
            </div>

            <div
              style={{
                padding: 17,
                border: "1px solid var(--border, #e5e5e5)",
                borderRadius: 11,
                background: "var(--background, #fafafa)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 13,
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                <UserPlus size={17} />
                Add student to this course
              </div>

              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                style={inputStyle}
              >
                <option value="">Select a student...</option>

                {availableStudents.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.full_name?.trim() || "Unnamed Student"}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleAddStudent}
                disabled={!selectedStudentId || enrollmentSaving}
                style={{
                  ...primaryButtonStyle,
                  marginTop: 11,
                  opacity: !selectedStudentId || enrollmentSaving ? 0.6 : 1,
                  cursor:
                    !selectedStudentId || enrollmentSaving
                      ? "not-allowed"
                      : "pointer",
                }}
              >
                {enrollmentSaving ? (
                  <Loader2 className="spin" size={15} />
                ) : (
                  <UserPlus size={15} />
                )}
                Add student
              </button>

              {availableStudents.length === 0 && (
                <p
                  style={{
                    margin: "12px 0 0",
                    fontSize: 12,
                    color: "var(--muted, #777)",
                  }}
                >
                  Semua student sudah terdaftar di course ini, atau belum ada
                  akun student.
                </p>
              )}
            </div>

            <div style={{ marginTop: 24 }}>
              <div style={{ marginBottom: 13 }}>
                <h3 style={{ margin: 0, fontSize: 16 }}>
                  Enrolled students ({activeEnrollments.length})
                </h3>
                <p
                  style={{
                    margin: "5px 0 0",
                    fontSize: 12,
                    color: "var(--muted, #777)",
                  }}
                >
                  Students currently enrolled in this course.
                </p>
              </div>

              {activeEnrollments.length === 0 ? (
                <div
                  style={{
                    padding: 25,
                    textAlign: "center",
                    border: "1px dashed var(--border, #ddd)",
                    borderRadius: 10,
                    color: "var(--muted, #777)",
                    fontSize: 13,
                  }}
                >
                  <GraduationCap
                    size={27}
                    style={{ margin: "0 auto 9px" }}
                  />
                  No students enrolled yet.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column" }}>
                  {activeEnrollments.map((enrollment) => {
                    const student = students.find(
                      (item) => item.id === enrollment.student_id
                    );

                    return (
                      <div
                        key={enrollment.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 12,
                          padding: "13px 12px",
                          borderBottom: "1px solid var(--border, #e5e5e5)",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 11,
                            minWidth: 0,
                          }}
                        >
                          <div
                            style={{
                              width: 37,
                              height: 37,
                              flexShrink: 0,
                              borderRadius: "50%",
                              display: "grid",
                              placeItems: "center",
                              background: "var(--background, #eee)",
                              fontSize: 13,
                              fontWeight: 700,
                            }}
                          >
                            {(student?.full_name || "S")
                              .trim()
                              .charAt(0)
                              .toUpperCase()}
                          </div>

                          <div style={{ minWidth: 0 }}>
                            <strong
                              style={{
                                display: "block",
                                fontSize: 13,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {student?.full_name?.trim() ||
                                "Unnamed Student"}
                            </strong>
                            <span
                              style={{
                                display: "block",
                                marginTop: 4,
                                fontSize: 11,
                                color: "var(--muted, #777)",
                              }}
                            >
                              Enrolled{" "}
                              {new Date(
                                enrollment.enrolled_at
                              ).toLocaleDateString("en-GB")}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveStudent(enrollment)}
                          title="Remove student"
                          style={{
                            ...buttonStyle,
                            padding: 8,
                            color: "#dc4545",
                            flexShrink: 0,
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                marginTop: 22,
                paddingTop: 16,
                borderTop: "1px solid var(--border, #e5e5e5)",
              }}
            >
              <button
                type="button"
                onClick={() => setActiveCourse(null)}
                style={buttonStyle}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
