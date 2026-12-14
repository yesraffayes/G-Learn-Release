
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  CalendarDays,
  ClipboardList,
  Clock,
  FileText,
  Loader2,
  RefreshCw,
} from "lucide-react";

type Assignment = {
  id: string;
  course_id: string;
  title: string;
  description: string;
  assignment_type: string;
  due_at: string | null;
  max_score: number;
  created_at: string;
  courses: { title: string } | { title: string }[] | null;
};

type Submission = {
  id: string;
  assignment_id: string;
  status: string;
  score: number | null;
  submitted_at: string | null;
};

const supabase = createClient();

function getCourseTitle(course: Assignment["courses"]) {
  if (!course) return "Course";
  return Array.isArray(course) ? course[0]?.title || "Course" : course.title;
}

function formatDate(date: string | null) {
  if (!date) return "No deadline";

  return new Date(date).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getStatus(submission?: Submission) {
  if (!submission) {
    return { label: "Not Started", className: "info" };
  }

  if (
    submission.score !== null ||
    submission.status === "graded"
  ) {
    return { label: "Graded", className: "success" };
  }

  if (submission.status === "draft") {
    return { label: "Draft", className: "purple" };
  }

  return { label: "Submitted", className: "warning" };
}

export default function Assignments() {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Session tidak ditemukan. Silakan login kembali.");
      }

      // Ambil course yang diikuti student.
      const { data: enrollments, error: enrollmentError } = await supabase
        .from("course_enrollments")
        .select("course_id")
        .eq("student_id", user.id);

      if (enrollmentError) throw enrollmentError;

      const courseIds = [
        ...new Set((enrollments || []).map((item) => item.course_id)),
      ];

      if (courseIds.length === 0) {
        setAssignments([]);
        setSubmissions([]);
        return;
      }

      // Ambil assignment yang sudah dipublish dari course tersebut.
      const { data: assignmentData, error: assignmentError } = await supabase
        .from("assignments")
        .select("*, courses(title)")
        .in("course_id", courseIds)
        .eq("is_published", true)
        .order("due_at", { ascending: true, nullsFirst: false });

      if (assignmentError) throw assignmentError;

      const assignmentList = (assignmentData || []) as Assignment[];

      setAssignments(assignmentList);

      if (assignmentList.length === 0) {
        setSubmissions([]);
        return;
      }

      // Ambil submission milik student yang sedang login.
      const assignmentIds = assignmentList.map((item) => item.id);

      const { data: submissionData, error: submissionError } = await supabase
        .from("essay_submissions")
        .select("id, assignment_id, status, score, submitted_at")
        .eq("student_id", user.id)
        .in("assignment_id", assignmentIds);

      if (submissionError) throw submissionError;

      setSubmissions((submissionData || []) as Submission[]);
    } catch (err: unknown) {
      console.error("Load assignments error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat assignment."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  const getSubmission = (assignmentId: string) => {
    return submissions.find(
      (submission) => submission.assignment_id === assignmentId
    );
  };

  const pendingCount = assignments.filter((assignment) => {
    const submission = getSubmission(assignment.id);
    return !submission || submission.status === "draft";
  }).length;

  const submittedCount = assignments.filter((assignment) => {
    const submission = getSubmission(assignment.id);
    return submission && submission.status !== "draft";
  }).length;

  const gradedCount = assignments.filter((assignment) => {
    const submission = getSubmission(assignment.id);
    return submission &&
      (submission.score !== null || submission.status === "graded");
  }).length;

  return (
    <AppShell
      title="Assignments"
      subtitle="Semua tugas dari course yang kamu ikuti."
    >
      <div className="toolbar">
        <div>
          <h2>Your assignments</h2>
          <p>Kelola tugas dan pantau status pengumpulanmu.</p>
        </div>

        <button
          className="btn btn-outline btn-small"
          onClick={loadAssignments}
          disabled={loading}
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      <div className="question-stat-grid" style={{ marginBottom: 22 }}>
        <div className="question-stat-card">
          <span className="question-eyebrow">TOTAL TASKS</span>
          <h2>{assignments.length}</h2>
          <small>Published assignments</small>
        </div>

        <div className="question-stat-card">
          <span className="question-eyebrow">NOT COMPLETED</span>
          <h2>{pendingCount}</h2>
          <small>Need your attention</small>
        </div>

        <div className="question-stat-card">
          <span className="question-eyebrow">SUBMITTED</span>
          <h2>{submittedCount}</h2>
          <small>Including graded tasks</small>
        </div>
      </div>

      {error && (
        <div className="panel" style={{ padding: 20, marginBottom: 20 }}>
          <p style={{ color: "#dc6464", marginBottom: 12 }}>{error}</p>
          <button className="btn btn-outline btn-small" onClick={loadAssignments}>
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <div
          className="panel"
          style={{
            padding: 50,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: 12,
          }}
        >
          <Loader2 size={20} className="spin" />
          <span>Loading assignments...</span>
        </div>
      ) : !error && assignments.length === 0 ? (
        <div className="panel quiz-empty">
          <div style={{ marginBottom: 12 }}>
            <ClipboardList size={38} />
          </div>
          <h3>No assignments yet</h3>
          <p>
            Belum ada tugas yang dipublikasikan dari course yang kamu ikuti.
          </p>
          <Link href="/courses" className="btn btn-primary btn-small">
            Explore Courses
          </Link>
        </div>
      ) : !error ? (
        <div className="panel assignments-panel">
          {assignments.map((assignment, index) => {
            const submission = getSubmission(assignment.id);
            const status = getStatus(submission);
            const isOverdue =
              assignment.due_at &&
              new Date(assignment.due_at).getTime() < Date.now() &&
              !submission;

            return (
              <div className="assignment-row" key={assignment.id}>
                <div className={`task-icon task-${index % 4}`}>
                  {assignment.assignment_type === "file" ? (
                    <FileText size={18} />
                  ) : (
                    <ClipboardList size={18} />
                  )}
                </div>

                <div className="assignment-main">
                  <b>{assignment.title}</b>
                  <small>
                    {getCourseTitle(assignment.courses)} ·{" "}
                    {assignment.assignment_type === "file"
                      ? "File Submission"
                      : "Essay"}
                  </small>
                  <small>
                    Maximum score: {assignment.max_score}
                  </small>
                </div>

                <div className="assignment-date">
                  <CalendarDays size={14} />
                  <span>{formatDate(assignment.due_at)}</span>
                </div>

                <span
                  className={`status-pill ${
                    isOverdue ? "warning" : status.className
                  }`}
                >
                  {isOverdue ? "Overdue" : status.label}
                </span>

                <Link
                  href={`/assignments/${assignment.id}`}
                  className="btn btn-outline btn-small"
                >
                  Open
                </Link>
              </div>
            );
          })}
        </div>
      ) : null}

      {!loading && assignments.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginTop: 16,
            color: "var(--muted, #888)",
            fontSize: 12,
          }}
        >
          <Clock size={14} />
          {gradedCount} assignment{gradedCount !== 1 ? "s" : ""} graded.
        </div>
      )}
    </AppShell>
  );
}
