
"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  FileText,
  Upload,
  Loader2,
  CheckCircle2,
  Clock,
  Download,
} from "lucide-react";

type Assignment = {
  id: string;
  course_id: string;
  title: string;
  description: string;
  assignment_type: string;
  due_at: string | null;
  max_score: number;
  courses: { title: string } | { title: string }[] | null;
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
};

const supabase = createClient();
const BUCKET = "qlearn-course-content";

function courseName(course: Assignment["courses"]) {
  if (!course) return "Course";
  return Array.isArray(course) ? course[0]?.title || "Course" : course.title;
}

function formatDate(value: string | null) {
  if (!value) return "No deadline";

  return new Date(value).toLocaleString("id-ID", {
    dateStyle: "long",
    timeStyle: "short",
  });
}

export default function AssignmentWorkspace() {
  const params = useParams();
  const router = useRouter();
  const assignmentId = params.id as string;

  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [answer, setAnswer] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.push("/login");
        return;
      }

      const { data: assignmentData, error: assignmentError } = await supabase
        .from("assignments")
        .select("*, courses(title)")
        .eq("id", assignmentId)
        .eq("is_published", true)
        .single();

      if (assignmentError) throw assignmentError;

      const { data: enrollment, error: enrollmentError } = await supabase
        .from("course_enrollments")
        .select("id")
        .eq("course_id", assignmentData.course_id)
        .eq("student_id", user.id)
        .maybeSingle();

      if (enrollmentError) throw enrollmentError;
      if (!enrollment) {
        throw new Error("Kamu belum terdaftar di course ini.");
      }

      const { data: submissionData, error: submissionError } =
        await supabase
          .from("essay_submissions")
          .select("*")
          .eq("assignment_id", assignmentId)
          .eq("student_id", user.id)
          .maybeSingle();

      if (submissionError) throw submissionError;

      setAssignment(assignmentData as Assignment);
      setSubmission(submissionData as Submission | null);
      setAnswer(submissionData?.answer_text || "");
    } catch (err: unknown) {
      console.error(err);
      setError(
        err instanceof Error ? err.message : "Gagal memuat assignment."
      );
    } finally {
      setLoading(false);
    }
  }, [assignmentId, router]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isGraded = Boolean(
    submission &&
    (submission.status === "graded" || submission.score !== null)
  );

  const isSubmitted = Boolean(
    submission && submission.status !== "draft"
  );

  const isOverdue = Boolean(
    assignment?.due_at &&
    new Date(assignment.due_at).getTime() < Date.now()
  );

  const canEdit = !isGraded && !isSubmitted && !isOverdue;

  async function saveSubmission(submit: boolean) {
    if (!assignment) return;

    if (submit && assignment.assignment_type === "essay" && !answer.trim()) {
      setError("Jawaban tidak boleh kosong.");
      return;
    }

    if (submit && assignment.assignment_type === "file" && !file && !submission?.file_path) {
      setError("Pilih file terlebih dahulu.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) throw new Error("Session tidak ditemukan.");

      let filePath = submission?.file_path || null;

      if (file) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${assignment.course_id}/assignments/${assignment.id}/${user.id}_${Date.now()}_${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from(BUCKET)
          .upload(path, file, { upsert: false });

        if (uploadError) throw uploadError;

        filePath = path;
      }

      const payload = {
        assignment_id: assignment.id,
        student_id: user.id,
        answer_text: answer,
        file_path: filePath,
        status: submit ? "submitted" : "draft",
        submitted_at: submit
          ? new Date().toISOString()
          : submission?.submitted_at || null,
        updated_at: new Date().toISOString(),
      };

      let result;

      if (submission) {
        result = await supabase
          .from("essay_submissions")
          .update(payload)
          .eq("id", submission.id)
          .select()
          .single();
      } else {
        result = await supabase
          .from("essay_submissions")
          .insert(payload)
          .select()
          .single();
      }

      if (result.error) throw result.error;

      setSubmission(result.data as Submission);
      setFile(null);
      setSuccess(
        submit ? "Assignment berhasil dikumpulkan!" : "Draft berhasil disimpan."
      );
    } catch (err: unknown) {
      console.error(err);
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan jawaban."
      );
    } finally {
      setSaving(false);
    }
  }

  async function openSubmittedFile() {
    if (!submission?.file_path) return;

    const { data, error: fileError } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(submission.file_path, 300);

    if (fileError) {
      setError(fileError.message);
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  if (loading) {
    return (
      <AppShell title="Assignment Workspace">
        <div className="panel" style={{ padding: 50, textAlign: "center" }}>
          <Loader2 className="spin" size={24} />
          <p>Loading assignment...</p>
        </div>
      </AppShell>
    );
  }

  if (!assignment) {
    return (
      <AppShell title="Assignment Not Found">
        <div className="panel" style={{ padding: 30 }}>
          <p>{error || "Assignment tidak ditemukan."}</p>
          <Link href="/assignments" className="btn btn-outline btn-small">
            <ArrowLeft size={15} /> Back to Assignments
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Assignment Workspace"
      subtitle="Baca instruksi dan selesaikan tugasmu."
    >
      <Link
        href="/assignments"
        className="btn btn-outline btn-small"
        style={{ marginBottom: 20 }}
      >
        <ArrowLeft size={15} /> Back to Assignments
      </Link>

      <div className="panel" style={{ padding: 26, marginBottom: 20 }}>
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
          <div className="task-icon task-0">
            {assignment.assignment_type === "file" ? (
              <FileText size={22} />
            ) : (
              <ClipboardList size={22} />
            )}
          </div>

          <div style={{ flex: 1 }}>
            <span className="question-eyebrow">
              {courseName(assignment.courses)}
            </span>
            <h2 style={{ margin: "7px 0" }}>{assignment.title}</h2>
            <p style={{ color: "var(--muted, #888)", fontSize: 13 }}>
              {assignment.assignment_type === "file"
                ? "File Submission"
                : "Essay Assignment"}
              {" · "}
              Maximum score: {assignment.max_score}
            </p>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: 10,
            flexWrap: "wrap",
            margin: "22px 0",
          }}
        >
          <span className="status-pill info">
            <CalendarDays size={13} /> {formatDate(assignment.due_at)}
          </span>

          {isGraded && (
            <span className="status-pill success">Graded</span>
          )}

          {isSubmitted && !isGraded && (
            <span className="status-pill warning">Submitted</span>
          )}

          {isOverdue && !isSubmitted && (
            <span className="status-pill warning">Overdue</span>
          )}
        </div>

        <div style={{ borderTop: "1px solid var(--border, #eee)", paddingTop: 20 }}>
          <h3 style={{ marginBottom: 10 }}>Instructions</h3>
          <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.8 }}>
            {assignment.description || "Tidak ada instruksi tambahan."}
          </p>
        </div>
      </div>

      {error && (
        <div className="panel" style={{ padding: 16, marginBottom: 18, color: "#dc6464" }}>
          {error}
        </div>
      )}

      {success && (
        <div className="panel" style={{ padding: 16, marginBottom: 18, color: "#269b69" }}>
          <CheckCircle2 size={16} style={{ verticalAlign: "middle" }} /> {success}
        </div>
      )}

      {isGraded ? (
        <div className="panel" style={{ padding: 26 }}>
          <h3>Assignment Result</h3>
          <div style={{ margin: "20px 0" }}>
            <span className="question-eyebrow">YOUR SCORE</span>
            <h1 style={{ fontSize: 42 }}>
              {submission?.score}{" "}
              <small style={{ fontSize: 17, color: "var(--muted, #888)" }}>
                / {assignment.max_score}
              </small>
            </h1>
          </div>

          <div style={{ background: "var(--surface, #f7f7f7)", padding: 18, borderRadius: 12 }}>
            <b>Teacher Feedback</b>
            <p style={{ marginTop: 8, whiteSpace: "pre-wrap" }}>
              {submission?.teacher_feedback || "Belum ada feedback."}
            </p>
          </div>

          {submission?.file_path && (
            <button className="btn btn-outline btn-small" style={{ marginTop: 15 }} onClick={openSubmittedFile}>
              <Download size={15} /> View submitted file
            </button>
          )}
        </div>
      ) : isSubmitted ? (
        <div className="panel" style={{ padding: 26 }}>
          <CheckCircle2 size={28} color="#269b69" />
          <h3 style={{ marginTop: 12 }}>Assignment Submitted</h3>
          <p style={{ color: "var(--muted, #888)", marginTop: 8 }}>
            Jawabanmu sudah dikumpulkan pada {formatDate(submission?.submitted_at || null)}.
            Tunggu guru memberikan penilaian.
          </p>

          {submission?.file_path && (
            <button className="btn btn-outline btn-small" style={{ marginTop: 15 }} onClick={openSubmittedFile}>
              <Download size={15} /> View submitted file
            </button>
          )}
        </div>
      ) : (
        <div className="panel" style={{ padding: 26 }}>
          <div style={{ marginBottom: 20 }}>
            <h3>Your Submission</h3>
            <p style={{ color: "var(--muted, #888)", fontSize: 13 }}>
              {submission ? "Edit your saved draft." : "Kerjakan tugas dan kumpulkan sebelum deadline."}
            </p>
          </div>

          {assignment.assignment_type === "essay" ? (
            <div>
              <label className="question-eyebrow">YOUR ANSWER</label>
              <textarea
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                placeholder="Tulis jawabanmu di sini..."
                rows={10}
                disabled={!canEdit}
                style={{
                  width: "100%",
                  marginTop: 10,
                  padding: 15,
                  borderRadius: 10,
                  border: "1px solid var(--border, #ddd)",
                  background: "var(--background, white)",
                  color: "inherit",
                  resize: "vertical",
                  font: "inherit",
                }}
              />
              <p style={{ fontSize: 12, color: "var(--muted, #888)", marginTop: 6 }}>
                {answer.length} characters
              </p>
            </div>
          ) : (
            <div>
              <label className="question-eyebrow">UPLOAD YOUR FILE</label>

              <label
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 10,
                  padding: 35,
                  border: "2px dashed var(--border, #ddd)",
                  borderRadius: 12,
                  cursor: canEdit ? "pointer" : "not-allowed",
                  marginTop: 12,
                }}
              >
                <Upload size={28} />
                <b>{file ? file.name : "Choose a file to upload"}</b>
                <small style={{ color: "var(--muted, #888)" }}>
                  PDF, DOC, DOCX, JPG, PNG
                </small>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                  disabled={!canEdit}
                  hidden
                  onChange={(event) => setFile(event.target.files?.[0] || null)}
                />
              </label>

              {submission?.file_path && (
                <button className="btn btn-outline btn-small" style={{ marginTop: 12 }} onClick={openSubmittedFile}>
                  <Download size={15} /> View current file
                </button>
              )}
            </div>
          )}

          {isOverdue && (
            <p style={{ color: "#dc6464", marginTop: 15 }}>
              Deadline tugas sudah lewat. Pengumpulan baru tidak tersedia.
            </p>
          )}

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 10,
              marginTop: 24,
              flexWrap: "wrap",
            }}
          >
            <button
              className="btn btn-outline"
              disabled={saving || !canEdit}
              onClick={() => saveSubmission(false)}
            >
              Save Draft
            </button>

            <button
              className="btn btn-primary"
              disabled={saving || !canEdit}
              onClick={() => saveSubmission(true)}
            >
              {saving ? (
                <><Loader2 size={15} className="spin" /> Saving...</>
              ) : (
                "Submit Assignment"
              )}
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
