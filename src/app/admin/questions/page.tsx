
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  Plus,
  Search,
  FileQuestion,
  Clock,
  Pencil,
  Trash2,
  X,
  BookOpen,
  Loader2,
  Eye,
  EyeOff,
  CircleAlert,
} from "lucide-react";

type Quiz = {
  id: string;
  course_id: string;
  lesson_id: string | null;
  title: string;
  description: string;
  time_limit_minutes: number | null;
  passing_score: number;
  max_attempts: number | null;
  is_published: boolean;
  created_at: string;
};

type Course = {
  id: string;
  title: string;
};

type SupabaseError = {
  message?: string;
  details?: string;
  hint?: string;
  code?: string;
};

const emptyForm = {
  title: "",
  description: "",
  course_id: "",
  time_limit_minutes: "",
  passing_score: "70",
  max_attempts: "",
};

function getErrorMessage(err: unknown) {
  console.error("Quiz management error:", err);

  const dbError = err as SupabaseError;

  const messages = [
    dbError?.message,
    dbError?.details,
    dbError?.hint,
    dbError?.code ? `Code: ${dbError.code}` : null,
  ].filter(Boolean);

  return messages.length > 0
    ? messages.join(" | ")
    : "Terjadi kesalahan yang tidak diketahui. Periksa Console browser.";
}

export default function Questions() {
  const supabase = createClient();

  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState<Quiz | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState(emptyForm);

  async function loadData() {
    setLoading(true);
    setError("");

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
        throw new Error("Akses hanya tersedia untuk admin.");
      }

      const [quizResult, courseResult] = await Promise.all([
        supabase
          .from("quizzes")
          .select("*")
          .order("created_at", { ascending: false }),

        supabase
          .from("courses")
          .select("id, title")
          .order("title"),
      ]);

      if (quizResult.error) throw quizResult.error;
      if (courseResult.error) throw courseResult.error;

      setQuizzes((quizResult.data || []) as Quiz[]);
      setCourses((courseResult.data || []) as Course[]);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function openCreateModal() {
    setEditingQuiz(null);
    setForm(emptyForm);
    setError("");
    setShowModal(true);
  }

  function openEditModal(quiz: Quiz) {
    setEditingQuiz(quiz);

    setForm({
      title: quiz.title,
      description: quiz.description || "",
      course_id: quiz.course_id,
      time_limit_minutes: quiz.time_limit_minutes?.toString() || "",
      passing_score: quiz.passing_score.toString(),
      max_attempts: quiz.max_attempts?.toString() || "",
    });

    setError("");
    setShowModal(true);
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      if (!form.title.trim()) {
        throw new Error("Judul quiz wajib diisi.");
      }

      if (!form.course_id) {
        throw new Error("Pilih course terlebih dahulu.");
      }

      const passingScore = Number(form.passing_score);

      if (
        !Number.isFinite(passingScore) ||
        passingScore < 0 ||
        passingScore > 100
      ) {
        throw new Error("Passing score harus antara 0–100.");
      }

      const timeLimit = form.time_limit_minutes
        ? Number(form.time_limit_minutes)
        : null;

      const maxAttempts = form.max_attempts
        ? Number(form.max_attempts)
        : null;

      if (
        timeLimit !== null &&
        (!Number.isInteger(timeLimit) || timeLimit <= 0)
      ) {
        throw new Error("Batas waktu harus berupa angka positif.");
      }

      if (
        maxAttempts !== null &&
        (!Number.isInteger(maxAttempts) || maxAttempts <= 0)
      ) {
        throw new Error("Maksimal percobaan harus berupa angka positif.");
      }

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Session login tidak ditemukan.");
      }

      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        course_id: form.course_id,
        time_limit_minutes: timeLimit,
        passing_score: passingScore,
        max_attempts: maxAttempts,
      };

      if (editingQuiz) {
        const { error } = await supabase
          .from("quizzes")
          .update(payload)
          .eq("id", editingQuiz.id);

        if (error) throw error;

        setSuccess("Quiz berhasil diperbarui.");
      } else {
        const insertPayload = {
          ...payload,
          lesson_id: null,
          is_published: false,
          created_by: user.id,
        };

        const { error } = await supabase
          .from("quizzes")
          .insert(insertPayload);

        if (error) throw error;

        setSuccess("Quiz berhasil dibuat.");
      }

      setShowModal(false);
      setForm(emptyForm);
      setEditingQuiz(null);

      await loadData();
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(quiz: Quiz) {
    setError("");
    setSuccess("");

    try {
      const { error } = await supabase
        .from("quizzes")
        .update({ is_published: !quiz.is_published })
        .eq("id", quiz.id);

      if (error) throw error;

      setSuccess(
        quiz.is_published
          ? "Quiz berhasil di-unpublish."
          : "Quiz berhasil dipublish."
      );

      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function deleteQuiz(quiz: Quiz) {
    const confirmed = window.confirm(
      `Hapus quiz "${quiz.title}"? Semua pertanyaan dan riwayat pengerjaan terkait mungkin ikut terhapus jika relasi database menggunakan cascade.`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      const { error } = await supabase
        .from("quizzes")
        .delete()
        .eq("id", quiz.id);

      if (error) throw error;

      setSuccess("Quiz berhasil dihapus.");

      await loadData();
    } catch (err) {
      setError(
        "Quiz gagal dihapus: " + getErrorMessage(err)
      );
    }
  }

  const filteredQuizzes = quizzes.filter((quiz) =>
    quiz.title.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AppShell
      title="Quiz Management"
      subtitle="Create and organize assessments for your courses."
      role="admin"
    >
      <div className="toolbar">
        <div>
          <h2>Quiz Library</h2>
          <p>Manage quizzes and their questions.</p>
        </div>

        <button
          className="btn btn-primary"
          onClick={openCreateModal}
        >
          <Plus size={16} />
          Create Quiz
        </button>
      </div>

      {error && (
        <div className="quiz-alert error">
          <CircleAlert size={17} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="quiz-alert success">
          {success}
        </div>
      )}

      <div className="quiz-summary-grid">
        <div className="panel quiz-summary-card">
          <FileQuestion size={22} />
          <div>
            <small>Total Quizzes</small>
            <h3>{quizzes.length}</h3>
          </div>
        </div>

        <div className="panel quiz-summary-card">
          <Eye size={22} />
          <div>
            <small>Published</small>
            <h3>
              {quizzes.filter((q) => q.is_published).length}
            </h3>
          </div>
        </div>

        <div className="panel quiz-summary-card">
          <EyeOff size={22} />
          <div>
            <small>Drafts</small>
            <h3>
              {quizzes.filter((q) => !q.is_published).length}
            </h3>
          </div>
        </div>
      </div>

      <div className="panel quiz-library-panel">
        <div className="quiz-library-toolbar">
          <div>
            <h3>All Quizzes</h3>
            <p>{quizzes.length} quizzes available</p>
          </div>

          <div className="quiz-search">
            <Search size={16} />
            <input
              placeholder="Search quizzes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="quiz-loading">
            <Loader2 className="spin" size={24} />
            <p>Loading quizzes...</p>
          </div>
        ) : filteredQuizzes.length === 0 ? (
          <div className="quiz-empty">
            <FileQuestion size={36} />
            <h3>No quizzes found</h3>
            <p>Create your first quiz to get started.</p>
          </div>
        ) : (
          <div className="quiz-list">
            {filteredQuizzes.map((quiz) => {
              const course = courses.find(
                (item) => item.id === quiz.course_id
              );

              return (
                <div className="quiz-row" key={quiz.id}>
                  <div className="quiz-row-icon">
                    <FileQuestion size={22} />
                  </div>

                  <div className="quiz-row-info">
                    <h4>{quiz.title}</h4>
                    <p>
                      {quiz.description || "No description"}
                    </p>

                    <div className="quiz-row-meta">
                      <span>
                        <BookOpen size={13} />
                        {course?.title || "Unknown course"}
                      </span>

                      <span>
                        <Clock size={13} />
                        {quiz.time_limit_minutes
                          ? `${quiz.time_limit_minutes} min`
                          : "No time limit"}
                      </span>

                      <span>
                        Passing: {quiz.passing_score}%
                      </span>
                    </div>
                  </div>

                  <span
                    className={`status-pill ${
                      quiz.is_published ? "success" : ""
                    }`}
                  >
                    {quiz.is_published ? "Published" : "Draft"}
                  </span>

                  <div className="quiz-row-actions">
                    <Link
                      href={`/admin/questions/${quiz.id}`}
                      className="btn btn-secondary btn-small"
                    >
                      Manage Questions
                    </Link>

                    <button
                      className="icon-button"
                      title="Edit quiz"
                      onClick={() => openEditModal(quiz)}
                    >
                      <Pencil size={16} />
                    </button>

                    <button
                      className="icon-button"
                      title={
                        quiz.is_published ? "Unpublish" : "Publish"
                      }
                      onClick={() => togglePublish(quiz)}
                    >
                      {quiz.is_published ? (
                        <EyeOff size={16} />
                      ) : (
                        <Eye size={16} />
                      )}
                    </button>

                    <button
                      className="icon-button danger"
                      title="Delete quiz"
                      onClick={() => deleteQuiz(quiz)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showModal && (
        <div className="quiz-modal-overlay">
          <div className="panel quiz-modal">
            <div className="quiz-modal-header">
              <div>
                <h2>
                  {editingQuiz ? "Edit Quiz" : "Create New Quiz"}
                </h2>
                <p>Configure your quiz details.</p>
              </div>

              <button
                className="icon-button"
                onClick={() => setShowModal(false)}
                disabled={saving}
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <label>Quiz Title *</label>
              <input
                className="input"
                placeholder="e.g. Introduction to Geography"
                value={form.title}
                onChange={(e) =>
                  setForm({
                    ...form,
                    title: e.target.value,
                  })
                }
                required
              />

              <label>Description</label>
              <textarea
                className="input"
                placeholder="Describe this quiz..."
                value={form.description}
                onChange={(e) =>
                  setForm({
                    ...form,
                    description: e.target.value,
                  })
                }
                rows={3}
              />

              <label>Course *</label>
              <select
                className="input"
                value={form.course_id}
                onChange={(e) =>
                  setForm({
                    ...form,
                    course_id: e.target.value,
                  })
                }
                required
              >
                <option value="">Select a course</option>

                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>

              <div className="quiz-form-grid">
                <div>
                  <label>Time Limit (minutes)</label>
                  <input
                    className="input"
                    type="number"
                    min="1"
                    placeholder="Unlimited"
                    value={form.time_limit_minutes}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        time_limit_minutes: e.target.value,
                      })
                    }
                  />
                </div>

                <div>
                  <label>Passing Score (%)</label>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    max="100"
                    value={form.passing_score}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        passing_score: e.target.value,
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label>Max Attempts</label>
                  <input
                    className="input"
                    type="number"
                    min="1"
                    placeholder="Unlimited"
                    value={form.max_attempts}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        max_attempts: e.target.value,
                      })
                    }
                  />
                </div>
              </div>

              {error && (
                <div className="quiz-alert error">
                  <CircleAlert size={17} />
                  <span>{error}</span>
                </div>
              )}

              <div className="quiz-modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowModal(false)}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={saving}
                >
                  {saving ? (
                    <Loader2 size={16} className="spin" />
                  ) : (
                    <Plus size={16} />
                  )}

                  {editingQuiz ? "Save Changes" : "Create Quiz"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
