
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  BookOpen,
  Users,
  ClipboardCheck,
  TrendingUp,
  Plus,
  ArrowRight,
  Loader2,
  Clock,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

type Activity = {
  id: string;
  student_name: string;
  assignment_title: string;
  status: string;
  submitted_at: string | null;
};

type DashboardStats = {
  totalStudents: number;
  publishedCourses: number;
  totalSubmissions: number;
  pendingReviews: number;
  averageScore: number;
  totalCategories: number;
};

const initialStats: DashboardStats = {
  totalStudents: 0,
  publishedCourses: 0,
  totalSubmissions: 0,
  pendingReviews: 0,
  averageScore: 0,
  totalCategories: 0,
};

export default function Admin() {
  const supabase = createClient();

  const [stats, setStats] = useState(initialStats);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) throw new Error("Sesi login tidak ditemukan.");

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profileError) throw profileError;

      if (profile?.role !== "admin") {
        throw new Error("Halaman ini hanya dapat diakses oleh admin.");
      }

      const [
        studentsResult,
        coursesResult,
        essayCountResult,
        pendingResult,
        quizCountResult,
        quizScoresResult,
        essayScoresResult,
        recentResult,
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("role", "student"),

        supabase
          .from("courses")
          .select("id, category", { count: "exact" })
          .eq("is_published", true),

        supabase
          .from("essay_submissions")
          .select("id", { count: "exact", head: true }),

        supabase
          .from("essay_submissions")
          .select("id", { count: "exact", head: true })
          .eq("status", "submitted"),

        supabase
          .from("quiz_attempts")
          .select("id", { count: "exact", head: true }),

        supabase
          .from("quiz_attempts")
          .select("score")
          .not("score", "is", null),

        supabase
          .from("essay_submissions")
          .select("score")
          .eq("status", "graded")
          .not("score", "is", null),

        supabase
          .from("essay_submissions")
          .select("id, student_id, assignment_id, status, submitted_at")
          .not("submitted_at", "is", null)
          .order("submitted_at", { ascending: false })
          .limit(5),
      ]);

      const queryErrors = [
        studentsResult.error,
        coursesResult.error,
        essayCountResult.error,
        pendingResult.error,
        quizCountResult.error,
        quizScoresResult.error,
        essayScoresResult.error,
        recentResult.error,
      ].filter(Boolean);

      if (queryErrors.length > 0) {
        throw queryErrors[0];
      }

      const quizScores = (quizScoresResult.data || [])
        .map((item) => Number(item.score))
        .filter((score) => Number.isFinite(score));

      const essayScores = (essayScoresResult.data || [])
        .map((item) => Number(item.score))
        .filter((score) => Number.isFinite(score));

      const allScores = [...quizScores, ...essayScores];

      const averageScore =
        allScores.length > 0
          ? allScores.reduce((total, score) => total + score, 0) /
            allScores.length
          : 0;

      const categories = new Set(
        (coursesResult.data || [])
          .map((course) => course.category)
          .filter(Boolean)
      );

      setStats({
        totalStudents: studentsResult.count || 0,
        publishedCourses: coursesResult.count || 0,
        totalSubmissions:
          (essayCountResult.count || 0) + (quizCountResult.count || 0),
        pendingReviews: pendingResult.count || 0,
        averageScore,
        totalCategories: categories.size,
      });

      const recentSubmissions = recentResult.data || [];

      if (recentSubmissions.length > 0) {
        const studentIds = [
          ...new Set(recentSubmissions.map((item) => item.student_id)),
        ];

        const assignmentIds = [
          ...new Set(recentSubmissions.map((item) => item.assignment_id)),
        ];

        const [profilesResult, assignmentsResult] = await Promise.all([
          supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", studentIds),

          supabase
            .from("assignments")
            .select("id, title")
            .in("id", assignmentIds),
        ]);

        if (profilesResult.error) throw profilesResult.error;
        if (assignmentsResult.error) throw assignmentsResult.error;

        const profileMap = new Map(
          (profilesResult.data || []).map((item) => [
            item.id,
            item.full_name || "Unnamed Student",
          ])
        );

        const assignmentMap = new Map(
          (assignmentsResult.data || []).map((item) => [
            item.id,
            item.title,
          ])
        );

        setActivities(
          recentSubmissions.map((item) => ({
            id: item.id,
            student_name:
              profileMap.get(item.student_id) || "Unnamed Student",
            assignment_title:
              assignmentMap.get(item.assignment_id) || "Assignment",
            status: item.status,
            submitted_at: item.submitted_at,
          }))
        );
      } else {
        setActivities([]);
      }
    } catch (err: unknown) {
      console.error("Admin dashboard error:", err);

      const message =
        err instanceof Error
          ? err.message
          : "Gagal memuat dashboard admin.";

      setError(message);
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const formatDate = (date: string | null) => {
    if (!date) return "-";

    return new Date(date).toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <AppShell
      title="Admin overview"
      subtitle="Manage your learning platform at a glance."
      role="admin"
    >
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginBottom: 16,
        }}
      >
        <button
          onClick={loadDashboard}
          disabled={loading}
          className="btn btn-outline btn-small"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <RefreshCw size={14} />
          Refresh data
        </button>
      </div>

      {error && (
        <div
          className="panel"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginBottom: 20,
            color: "#dc2626",
          }}
        >
          <AlertCircle size={20} />
          <div>
            <b>Gagal memuat dashboard</b>
            <p style={{ margin: "4px 0 0", fontSize: 13 }}>{error}</p>
          </div>
        </div>
      )}

      <div className="stats-grid admin-stats">
        <div className="mini-stat">
          <div className="mini-icon blue">
            <Users size={19} />
          </div>
          <span>Total students</span>
          <strong>
            {loading ? "..." : stats.totalStudents.toLocaleString("id-ID")}
          </strong>
          <small>Registered student accounts</small>
        </div>

        <div className="mini-stat">
          <div className="mini-icon peach">
            <BookOpen size={19} />
          </div>
          <span>Published courses</span>
          <strong>
            {loading ? "..." : stats.publishedCourses.toLocaleString("id-ID")}
          </strong>
          <small>
            Across {loading ? "..." : stats.totalCategories} categories
          </small>
        </div>

        <div className="mini-stat">
          <div className="mini-icon violet">
            <ClipboardCheck size={19} />
          </div>
          <span>Total submissions</span>
          <strong>
            {loading ? "..." : stats.totalSubmissions.toLocaleString("id-ID")}
          </strong>
          <small>
            {loading ? "..." : `${stats.pendingReviews} need review`}
          </small>
        </div>

        <div className="mini-stat">
          <div className="mini-icon yellow">
            <TrendingUp size={19} />
          </div>
          <span>Average score</span>
          <strong>
            {loading ? "..." : `${stats.averageScore.toFixed(1)}%`}
          </strong>
          <small>From graded quizzes and assignments</small>
        </div>
      </div>

      <div className="admin-action-grid">
        <Link
          href="/admin/materials"
          className="admin-action-card"
        >
          <div className="admin-action-icon">
            <Plus size={21} />
          </div>
          <h3>Add learning material</h3>
          <p>Upload video, PDF, or create a lesson.</p>
          <span>
            Manage materials <ArrowRight size={15} />
          </span>
        </Link>

        <Link
          href="/admin/questions"
          className="admin-action-card"
        >
          <div className="admin-action-icon peach">
            <ClipboardCheck size={21} />
          </div>
          <h3>Question bank</h3>
          <p>Create quizzes and essay exercises.</p>
          <span>
            Manage questions <ArrowRight size={15} />
          </span>
        </Link>

        <Link
          href="/admin/students"
          className="admin-action-card"
        >
          <div className="admin-action-icon violet">
            <Users size={21} />
          </div>
          <h3>Student management</h3>
          <p>Review student activity and progress.</p>
          <span>
            View students <ArrowRight size={15} />
          </span>
        </Link>
      </div>

      <div
        className="panel"
        style={{ marginTop: 24, padding: 22 }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            marginBottom: 18,
          }}
        >
          <div>
            <h3 style={{ margin: 0 }}>Recent submissions</h3>
            <p
              style={{
                margin: "5px 0 0",
                fontSize: 13,
                color: "var(--muted)",
              }}
            >
              Latest student assignment submissions.
            </p>
          </div>

          <Link
            href="/admin/assignments"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            View all <ArrowRight size={15} />
          </Link>
        </div>

        {loading ? (
          <div
            style={{
              padding: 30,
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: 10,
              color: "var(--muted)",
            }}
          >
            <Loader2 size={18} className="spin" />
            Loading activity...
          </div>
        ) : activities.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              padding: "32px 12px",
              color: "var(--muted)",
            }}
          >
            <Clock size={28} style={{ marginBottom: 8, opacity: 0.5 }} />
            <p style={{ margin: 0 }}>Belum ada submission dari siswa.</p>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 0 }}>
            {activities.map((activity, index) => (
              <div
                key={activity.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 14,
                  flexWrap: "wrap",
                  padding: "15px 0",
                  borderBottom:
                    index === activities.length - 1
                      ? "none"
                      : "1px solid var(--border, #e5e7eb)",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <b style={{ display: "block", fontSize: 14 }}>
                    {activity.student_name}
                  </b>
                  <span
                    style={{
                      display: "block",
                      fontSize: 13,
                      color: "var(--muted)",
                      marginTop: 4,
                    }}
                  >
                    Submitted: {activity.assignment_title}
                  </span>
                  <small
                    style={{
                      display: "block",
                      color: "var(--muted)",
                      marginTop: 4,
                    }}
                  >
                    {formatDate(activity.submitted_at)}
                  </small>
                </div>

                <span
                  className="status-pill"
                  style={{
                    color:
                      activity.status === "graded"
                        ? "#15803d"
                        : "#b45309",
                    background:
                      activity.status === "graded"
                        ? "#dcfce7"
                        : "#fef3c7",
                    padding: "5px 10px",
                    borderRadius: 20,
                    fontSize: 11,
                    fontWeight: 700,
                    whiteSpace: "nowrap",
                  }}
                >
                  {activity.status === "graded"
                    ? "Graded"
                    : activity.status === "submitted"
                      ? "Needs review"
                      : activity.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
