
"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  ArrowLeft,
  ClipboardList,
  FileText,
  Download,
  Loader2,
  RefreshCw,
  Save,
  CheckCircle2,
  User,
} from "lucide-react";

type Assignment = {
  id: string;
  title: string;
  description: string;
  course_id: string;
  assignment_type: string;
  max_score: number;
  due_at: string | null;
};

type Submission = {
  id: string;
  assignment_id: string;
  student_id: string;
  answer_text: string;
  file_path: string | null;
  status: string;
  score: number | null;
  teacher_feedback: string | null;
  submitted_at: string | null;
  student_name: string;
};

const supabase = createClient();
const BUCKET = "qlearn-course-content";

function formatDate(value: string | null) {
  if (!value) return "-";

  return new Date(value).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function AssignmentGradingPage() {
  const params = useParams();
  const router = useRouter();
  const assignmentId = params.id as string;

  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [scores, setScores] = useState<Record<string, string>>({});
  const [feedbacks, setFeedbacks] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.push("/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profileError) throw profileError;

      if (profile?.role !== "admin") {
        throw new Error("Akses hanya tersedia untuk admin/guru.");
      }

      const { data: assignmentData, error: assignmentError } =
        await supabase
          .from("assignments")
          .select("id, title, description, course_id, assignment_type, max_score, due_at")
          .eq("id", assignmentId)
          .single();

      if (assignmentError) throw assignmentError;

      const { data: submissionData, error: submissionError } =
        await supabase
          .from("essay_submissions")
          .select("*")
          .eq("assignment_id", assignmentId)
          .order("submitted_at", { ascending: false });

      if (submissionError) throw submissionError;

      const studentIds = [
        ...new Set((submissionData || []).map((item) => item.student_id)),
      ];

      let profiles: { id: string; full_name: string | null }[] = [];

      if (studentIds.length > 0) {
        const { data: profileData, error: studentsError } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", studentIds);

        if (studentsError) throw studentsError;
        profiles = profileData || [];
      }

      const formatted: Submission[] = (submissionData || []).map((item) => {
        const student = profiles.find((p) => p.id === item.student_id);

        return {
          ...item,
          student_name: student?.full_name?.trim() || "Unnamed Student",
        };
      });

      setAssignment(assignmentData as Assignment);
      setSubmissions(formatted);

      const nextScores: Record<string, string> = {};
      const nextFeedbacks: Record<string, string> = {};

      formatted.forEach((item) => {
        nextScores[item.id] =
          item.score !== null ? String(item.score) : "";

        nextFeedbacks[item.id] = item.teacher_feedback || "";
      });

      setScores(nextScores);
      setFeedbacks(nextFeedbacks);
    } catch (error) {
      console.error(error);
      setMessage(
        error instanceof Error ? error.message : "Gagal memuat submission."
      );
    } finally {
      setLoading(false);
    }
  }, [assignmentId, router]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function openFile(path: string) {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, 300);

    if (error) {
      setMessage(error.message);
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function saveGrade(submission: Submission) {
    if (!assignment) return;

    const score = Number(scores[submission.id]);

    if (
      scores[submission.id]?.trim() === "" ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > assignment.max_score
    ) {
      setMessage(
        `Nilai harus antara 0 sampai ${assignment.max_score}.`
      );
      return;
    }

    setSavingId(submission.id);
    setMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Session tidak ditemukan.");
      }

      const { error } = await supabase
        .from("essay_submissions")
        .update({
          score,
          teacher_feedback: feedbacks[submission.id]?.trim() || null,
          status: "graded",
          graded_by: user.id,
          graded_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", submission.id);

      if (error) throw error;

      setMessage(`Penilaian ${submission.student_name} berhasil disimpan.`);
      await loadData();
    } catch (error) {
      console.error(error);
      setMessage(
        error instanceof Error ? error.message : "Gagal menyimpan nilai."
      );
    } finally {
      setSavingId(null);
    }
  }

  const submittedCount = submissions.filter(
    (item) => item.status !== "draft"
  ).length;

  const gradedCount = submissions.filter(
    (item) => item.status === "graded" || item.score !== null
  ).length;

  const pendingCount = submissions.filter(
    (item) => item.status === "submitted"
  ).length;

  if (loading) {
    return (
      <AppShell title="Assignment Grading" role="admin">
        <div className="panel" style={{ padding: 45, textAlign: "center" }}>
          <Loader2 size={23} className="spin" />
          <p>Loading submissions...</p>
        </div>
      </AppShell>
    );
  }

  if (!assignment) {
    return (
      <AppShell title="Assignment Not Found" role="admin">
        <div className="panel" style={{ padding: 25 }}>
          <p>{message || "Assignment tidak ditemukan."}</p>
          <Link
            href="/admin/assignments"
            className="btn btn-outline btn-small"
          >
            <ArrowLeft size={15} /> Back
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Review Submissions"
      subtitle="Periksa jawaban dan berikan penilaian kepada siswa."
      role="admin"
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <Link
            href="/admin/assignments"
            className="btn btn-outline btn-small"
          >
            <ArrowLeft size={15} /> Back to Assignments
          </Link>

          <button
            className="btn btn-outline btn-small"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        <div className="panel" style={{ padding: 23 }}>
          <span className="question-eyebrow">ASSIGNMENT DETAILS</span>
          <h2 style={{ margin: "8px 0" }}>{assignment.title}</h2>

          <p style={{ color: "var(--muted, #888)", fontSize: 13 }}>
            {assignment.description}
          </p>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 18,
              marginTop: 17,
              fontSize: 12,
              color: "var(--muted, #888)",
            }}
          >
            <span>
              <ClipboardList size={14} style={{ verticalAlign: "middle" }} />{" "}
              {assignment.assignment_type}
            </span>
            <span>Maximum score: {assignment.max_score}</span>
            <span>Deadline: {formatDate(assignment.due_at)}</span>
          </div>
        </div>

        <div className="question-stat-grid">
          <div className="question-stat-card">
            <span className="question-eyebrow">TOTAL SUBMITTED</span>
            <h2>{submittedCount}</h2>
          </div>

          <div className="question-stat-card">
            <span className="question-eyebrow">AWAITING REVIEW</span>
            <h2>{pendingCount}</h2>
          </div>

          <div className="question-stat-card">
            <span className="question-eyebrow">GRADED</span>
            <h2>{gradedCount}</h2>
          </div>
        </div>

        {message && (
          <div
            className="panel"
            style={{
              padding: 14,
              color: message.includes("berhasil") ? "#269b69" : "#dc6464",
            }}
          >
            {message}
          </div>
        )}

        <div>
          <h2 style={{ fontSize: 17, marginBottom: 15 }}>
            Student Submissions
          </h2>

          {submissions.length === 0 ? (
            <div className="panel quiz-empty">
              <ClipboardList size={34} />
              <h3>No submissions yet</h3>
              <p>Belum ada siswa yang mengumpulkan tugas ini.</p>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 17 }}>
              {submissions.map((submission) => {
                const graded =
                  submission.status === "graded" ||
                  submission.score !== null;

                return (
                  <article
                    key={submission.id}
                    className="panel"
                    style={{ padding: 22 }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 12,
                        flexWrap: "wrap",
                        marginBottom: 18,
                      }}
                    >
                      <div style={{ display: "flex", gap: 12 }}>
                        <div className="task-icon task-0">
                          <User size={19} />
                        </div>

                        <div>
                          <h3 style={{ margin: 0, fontSize: 15 }}>
                            {submission.student_name}
                          </h3>
                          <p
                            style={{
                              margin: "5px 0 0",
                              fontSize: 12,
                              color: "var(--muted, #888)",
                            }}
                          >
                            Submitted: {formatDate(submission.submitted_at)}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`status-pill ${
                          graded ? "success" : "warning"
                        }`}
                      >
                        {graded ? "Graded" : submission.status}
                      </span>
                    </div>

                    {assignment.assignment_type === "essay" && (
                      <div
                        style={{
                          padding: 17,
                          background: "var(--background, #f7f7f7)",
                          borderRadius: 10,
                          marginBottom: 18,
                        }}
                      >
                        <span className="question-eyebrow">
                          STUDENT ANSWER
                        </span>
                        <p
                          style={{
                            margin: "10px 0 0",
                            whiteSpace: "pre-wrap",
                            lineHeight: 1.8,
                            fontSize: 13,
                          }}
                        >
                          {submission.answer_text || "No answer provided."}
                        </p>
                      </div>
                    )}

                    {submission.file_path && (
                      <button
                        className="btn btn-outline btn-small"
                        onClick={() => openFile(submission.file_path!)}
                        style={{ marginBottom: 18 }}
                      >
                        {assignment.assignment_type === "file" ? (
                          <FileText size={15} />
                        ) : (
                          <Download size={15} />
                        )}
                        Open submitted file
                      </button>
                    )}

                    {submission.status === "draft" ? (
                      <p style={{ color: "var(--muted, #888)", fontSize: 12 }}>
                        Student masih menyimpan draft. Belum dikumpulkan untuk
                        dinilai.
                      </p>
                    ) : (
                      <div
                        style={{
                          borderTop: "1px solid var(--border, #e5e5e5)",
                          paddingTop: 18,
                        }}
                      >
                        <h4 style={{ margin: "0 0 15px" }}>
                          {graded ? "Update Grade" : "Give Grade"}
                        </h4>

                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "minmax(120px, 180px) 1fr",
                            gap: 12,
                          }}
                        >
                          <label style={{ fontSize: 12 }}>
                            Score (0–{assignment.max_score})
                            <input
                              type="number"
                              min="0"
                              max={assignment.max_score}
                              step="any"
                              value={scores[submission.id] ?? ""}
                              onChange={(e) =>
                                setScores((old) => ({
                                  ...old,
                                  [submission.id]: e.target.value,
                                }))
                              }
                              style={{
                                display: "block",
                                width: "100%",
                                marginTop: 7,
                                padding: 11,
                                border: "1px solid var(--border, #ddd)",
                                borderRadius: 8,
                                background: "var(--background, #fff)",
                                color: "inherit",
                              }}
                            />
                          </label>

                          <label style={{ fontSize: 12 }}>
                            Teacher Feedback
                            <textarea
                              rows={3}
                              value={feedbacks[submission.id] ?? ""}
                              onChange={(e) =>
                                setFeedbacks((old) => ({
                                  ...old,
                                  [submission.id]: e.target.value,
                                }))
                              }
                              placeholder="Write feedback for this student..."
                              style={{
                                display: "block",
                                width: "100%",
                                marginTop: 7,
                                padding: 11,
                                border: "1px solid var(--border, #ddd)",
                                borderRadius: 8,
                                background: "var(--background, #fff)",
                                color: "inherit",
                                resize: "vertical",
                                font: "inherit",
                                boxSizing: "border-box",
                              }}
                            />
                          </label>
                        </div>

                        <div
                          style={{
                            display: "flex",
                            justifyContent: "flex-end",
                            marginTop: 15,
                          }}
                        >
                          <button
                            className="btn btn-primary btn-small"
                            disabled={savingId === submission.id}
                            onClick={() => saveGrade(submission)}
                          >
                            {savingId === submission.id ? (
                              <>
                                <Loader2 size={14} className="spin" />
                                Saving...
                              </>
                            ) : (
                              <>
                                {graded ? (
                                  <Save size={14} />
                                ) : (
                                  <CheckCircle2 size={14} />
                                )}
                                {graded ? "Update Grade" : "Save Grade"}
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
