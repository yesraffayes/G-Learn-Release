
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  Plus,
  Search,
  ClipboardList,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  X,
  Loader2,
  CalendarDays,
  FileText,
  Users,
  Clock,
} from "lucide-react";

type Course = {
  id: string;
  title: string;
  is_published: boolean;
};

type Assignment = {
  id: string;
  course_id: string;
  title: string;
  description: string;
  assignment_type: string;
  due_at: string | null;
  max_score: number;
  is_published: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type Submission = {
  id: string;
  assignment_id: string;
  student_id: string;
  status: string;
  score: number | null;
};

const supabase = createClient();

const initialForm = {
  course_id: "",
  title: "",
  description: "",
  assignment_type: "essay",
  due_at: "",
  max_score: "100",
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

function getErrorMessage(error: any) {
  if (!error) return "Unknown error";
  return error.message || String(error);
}

function formatDate(value: string | null) {
  if (!value) return "No deadline";

  return new Date(value).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function toDateTimeLocal(value: string | null) {
  if (!value) return "";

  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60000);

  return local.toISOString().slice(0, 16);
}

export default function AdminAssignmentsPage() {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(initialForm);

  const [message, setMessage] = useState("");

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

      const [assignmentResult, courseResult, submissionResult] =
        await Promise.all([
          supabase
            .from("assignments")
            .select(
              "id, course_id, title, description, assignment_type, due_at, max_score, is_published, created_by, created_at, updated_at"
            )
            .order("created_at", { ascending: false }),

          supabase
            .from("courses")
            .select("id, title, is_published")
            .order("title", { ascending: true }),

          supabase
            .from("essay_submissions")
            .select("id, assignment_id, student_id, status, score"),
        ]);

      if (assignmentResult.error) throw assignmentResult.error;
      if (courseResult.error) throw courseResult.error;
      if (submissionResult.error) throw submissionResult.error;

      setAssignments((assignmentResult.data ?? []) as Assignment[]);
      setCourses((courseResult.data ?? []) as Course[]);
      setSubmissions((submissionResult.data ?? []) as Submission[]);
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredAssignments = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    if (!keyword) return assignments;

    return assignments.filter((assignment) => {
      const course = courses.find(
        (item) => item.id === assignment.course_id
      );

      return (
        assignment.title.toLowerCase().includes(keyword) ||
        assignment.description.toLowerCase().includes(keyword) ||
        (course?.title ?? "").toLowerCase().includes(keyword)
      );
    });
  }, [assignments, courses, search]);

  const publishedCount = assignments.filter(
    (item) => item.is_published
  ).length;

  const totalSubmissions = submissions.length;

  const pendingSubmissions = submissions.filter(
    (item) => item.status === "submitted"
  ).length;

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
    setForm({
      ...initialForm,
      course_id: courses[0]?.id ?? "",
    });
    setMessage("");
    setShowForm(true);
  }

  function openEditForm(assignment: Assignment) {
    setEditingId(assignment.id);

    setForm({
      course_id: assignment.course_id,
      title: assignment.title,
      description: assignment.description ?? "",
      assignment_type: assignment.assignment_type || "essay",
      due_at: toDateTimeLocal(assignment.due_at),
      max_score: String(assignment.max_score ?? 100),
    });

    setMessage("");
    setShowForm(true);
  }

  async function handleSave() {
    if (!form.course_id) {
      setMessage("Pilih course terlebih dahulu.");
      return;
    }

    if (!form.title.trim()) {
      setMessage("Assignment title wajib diisi.");
      return;
    }

    if (!form.description.trim()) {
      setMessage("Instruksi assignment wajib diisi.");
      return;
    }

    const maxScore = Number(form.max_score);

    if (!Number.isFinite(maxScore) || maxScore <= 0) {
      setMessage("Maximum score harus lebih besar dari 0.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Session login tidak ditemukan.");
      }

      const payload = {
        course_id: form.course_id,
        title: form.title.trim(),
        description: form.description.trim(),
        assignment_type: form.assignment_type,
        due_at: form.due_at
          ? new Date(form.due_at).toISOString()
          : null,
        max_score: maxScore,
        updated_at: new Date().toISOString(),
      };

      if (editingId) {
        const { error } = await supabase
          .from("assignments")
          .update(payload)
          .eq("id", editingId);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("assignments")
          .insert({
            ...payload,
            created_by: user.id,
            is_published: false,
          });

        if (error) throw error;
      }

      setShowForm(false);
      setEditingId(null);
      setForm(initialForm);

      await loadData();
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePublish(assignment: Assignment) {
    setMessage("");

    const { error } = await supabase
      .from("assignments")
      .update({
        is_published: !assignment.is_published,
        updated_at: new Date().toISOString(),
      })
      .eq("id", assignment.id);

    if (error) {
      setMessage(error.message);
      return;
    }

    await loadData();
  }

  async function handleDelete(assignment: Assignment) {
    const count = submissions.filter(
      (item) => item.assignment_id === assignment.id
    ).length;

    const confirmed = window.confirm(
      `Hapus assignment "${assignment.title}"? ${count} submission terkait juga dapat terpengaruh.`
    );

    if (!confirmed) return;

    setMessage("");

    const { error } = await supabase
      .from("assignments")
      .delete()
      .eq("id", assignment.id);

    if (error) {
      setMessage(error.message);
      return;
    }

    await loadData();
  }

  return (
    <AppShell
      title="Manage Assignments"
      subtitle="Create, organize, and review student assignments."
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
              placeholder="Search assignments..."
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
            disabled={courses.length === 0}
            style={{
              ...primaryButtonStyle,
              opacity: courses.length === 0 ? 0.6 : 1,
            }}
          >
            <Plus size={17} />
            Create assignment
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
            <span>All assignments</span>
            <strong>{assignments.length}</strong>
          </div>

          <div className="quiz-summary-card">
            <span>Published</span>
            <strong>{publishedCount}</strong>
          </div>

          <div className="quiz-summary-card">
            <span>Total submissions</span>
            <strong>{totalSubmissions}</strong>
          </div>

          <div className="quiz-summary-card">
            <span>Awaiting review</span>
            <strong>{pendingSubmissions}</strong>
          </div>
        </div>

        {/* Assignment list */}
        <section>
          <div style={{ marginBottom: 16 }}>
            <h2 style={{ margin: 0, fontSize: 17 }}>
              All assignments
            </h2>
            <p
              style={{
                margin: "5px 0 0",
                color: "var(--muted, #777)",
                fontSize: 12,
              }}
            >
              {filteredAssignments.length} assignments found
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
              Loading assignments...
            </div>
          ) : filteredAssignments.length === 0 ? (
            <div className="quiz-empty">
              <ClipboardList size={30} />
              <h3>No assignments found</h3>
              <p>
                {search
                  ? "Try another search keyword."
                  : "Create your first assignment."}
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
              {filteredAssignments.map((assignment) => {
                const course = courses.find(
                  (item) => item.id === assignment.course_id
                );

                const assignmentSubmissions = submissions.filter(
                  (item) => item.assignment_id === assignment.id
                );

                const pending = assignmentSubmissions.filter(
                  (item) => item.status === "submitted"
                ).length;

                return (
                  <article
                    key={assignment.id}
                    style={{
                      border: "1px solid var(--border, #e5e5e5)",
                      borderRadius: 14,
                      background: "var(--card, #fff)",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        height: 120,
                        display: "grid",
                        placeItems: "center",
                        background: "var(--background, #f3f4f6)",
                        color: "var(--muted, #777)",
                      }}
                    >
                      <ClipboardList size={40} strokeWidth={1.6} />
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
                          {course?.title || "Unknown course"}
                        </span>

                        <span
                          className="status-pill"
                          style={{
                            background: assignment.is_published
                              ? "#eaf8ef"
                              : "#fff4dc",
                            color: assignment.is_published
                              ? "#187442"
                              : "#9a6700",
                          }}
                        >
                          {assignment.is_published ? "Published" : "Draft"}
                        </span>
                      </div>

                      <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>
                        {assignment.title}
                      </h3>

                      <p
                        style={{
                          margin: "0 0 16px",
                          minHeight: 38,
                          fontSize: 12,
                          lineHeight: 1.6,
                          color: "var(--muted, #777)",
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {assignment.description}
                      </p>

                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 9,
                          fontSize: 12,
                          color: "var(--muted, #777)",
                          marginBottom: 17,
                        }}
                      >
                        <span style={{ display: "flex", gap: 7, alignItems: "center" }}>
                          <CalendarDays size={14} />
                          {formatDate(assignment.due_at)}
                        </span>

                        <span style={{ display: "flex", gap: 7, alignItems: "center" }}>
                          <FileText size={14} />
                          {assignment.assignment_type} · Max {assignment.max_score} points
                        </span>

                        <span style={{ display: "flex", gap: 7, alignItems: "center" }}>
                          <Users size={14} />
                          {assignmentSubmissions.length} submissions
                          {pending > 0 ? ` · ${pending} pending` : ""}
                        </span>
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr) 38px",
                          gap: 7,
                          alignItems: "center",
                        }}
                      >
                        <Link
                          href={`/admin/assignments/${assignment.id}`}
                          style={{
                            ...buttonStyle,
                            gridColumn: "1 / -1",
                            width: "100%",
                            justifyContent: "center",
                            textDecoration: "none",
                          }}
                        >
                          <Users size={13} />
                          Review Submissions ({assignmentSubmissions.length})
                        </Link>

                        <button
                          type="button"
                          style={{
                            ...buttonStyle,
                            width: "100%",
                            minWidth: 0,
                            padding: "9px 4px",
                            whiteSpace: "nowrap",
                          }}
                          onClick={() => openEditForm(assignment)}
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
                          onClick={() => handleTogglePublish(assignment)}
                        >
                          {assignment.is_published ? (
                            <EyeOff size={13} />
                          ) : (
                            <Eye size={13} />
                          )}
                          {assignment.is_published ? "Unpublish" : "Publish"}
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
                          onClick={() => handleDelete(assignment)}
                          title="Delete assignment"
                          aria-label="Delete assignment"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Create / Edit modal */}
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
              maxWidth: 560,
              maxHeight: "90vh",
              overflowY: "auto",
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
                    {editingId ? "Edit assignment" : "Create assignment"}
                  </h2>
                  <p
                    style={{
                      margin: "6px 0 0",
                      color: "var(--muted, #777)",
                      fontSize: 12,
                    }}
                  >
                    Set the task instructions and submission deadline.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  style={buttonStyle}
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <label style={{ display: "grid", gap: 7, fontSize: 13 }}>
                Course
                <select
                  style={inputStyle}
                  value={form.course_id}
                  onChange={(e) =>
                    setForm({ ...form, course_id: e.target.value })
                  }
                >
                  <option value="">Select course...</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: "grid", gap: 7, fontSize: 13 }}>
                Assignment title
                <input
                  style={inputStyle}
                  value={form.title}
                  onChange={(e) =>
                    setForm({ ...form, title: e.target.value })
                  }
                  placeholder="Enter assignment title"
                />
              </label>

              <label style={{ display: "grid", gap: 7, fontSize: 13 }}>
                Instructions
                <textarea
                  style={{
                    ...inputStyle,
                    minHeight: 130,
                    resize: "vertical",
                  }}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Explain what students need to do..."
                />
              </label>

              <label style={{ display: "grid", gap: 7, fontSize: 13 }}>
                Assignment type
                <select
                  style={inputStyle}
                  value={form.assignment_type}
                  onChange={(e) =>
                    setForm({ ...form, assignment_type: e.target.value })
                  }
                >
                  <option value="essay">Essay / Written response</option>
                  <option value="file">File submission</option>
                </select>
              </label>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 12,
                }}
              >
                <label style={{ display: "grid", gap: 7, fontSize: 13 }}>
                  Deadline
                  <input
                    type="datetime-local"
                    style={inputStyle}
                    value={form.due_at}
                    onChange={(e) =>
                      setForm({ ...form, due_at: e.target.value })
                    }
                  />
                  <span style={{ fontSize: 11, color: "var(--muted, #777)" }}>
                    Optional
                  </span>
                </label>

                <label style={{ display: "grid", gap: 7, fontSize: 13 }}>
                  Maximum score
                  <input
                    type="number"
                    min="1"
                    step="any"
                    style={inputStyle}
                    value={form.max_score}
                    onChange={(e) =>
                      setForm({ ...form, max_score: e.target.value })
                    }
                  />
                </label>
              </div>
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
                onClick={handleSave}
              >
                {saving && <Loader2 className="spin" size={15} />}
                {editingId ? "Save changes" : "Create assignment"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
