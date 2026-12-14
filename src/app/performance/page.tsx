
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  TrendingUp,
  Target,
  ClipboardCheck,
  BookOpen,
  Loader2,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

type Assignment = {
  id: string;
  title: string;
  course_id: string;
  due_at: string | null;
  created_at: string;
};

type Submission = {
  id: string;
  assignment_id: string;
  status: string;
  score: number | null;
  submitted_at: string | null;
};

type ChartItem = {
  month: string;
  done: number;
  missed: number;
};

type MonthlyItem = {
  month: string;
  done: number;
  missed: number;
};

const monthNames = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function getMonthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getMonthLabel(date: Date) {
  return `${monthNames[date.getMonth()]} ${date.getFullYear()}`;
}

function getAssignmentStatus(
  assignment: Assignment,
  submissions: Submission[],
  now: Date
) {
  const submitted = submissions.some(
    (submission) =>
      submission.assignment_id === assignment.id &&
      submission.status !== "draft"
  );

  const overdue =
    assignment.due_at !== null &&
    new Date(assignment.due_at).getTime() < now.getTime();

  return {
    done: submitted,
    missed: !submitted && overdue,
  };
}

export default function Performance() {
  const supabase = useMemo(() => createClient(), []);

  const [range, setRange] = useState("month");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [averageScore, setAverageScore] = useState(0);
  const [completedLessons, setCompletedLessons] = useState(0);
  const [completedTasks, setCompletedTasks] = useState(0);
  const [missedTasks, setMissedTasks] = useState(0);
  const [totalTasks, setTotalTasks] = useState(0);
  const [monthlyData, setMonthlyData] = useState<MonthlyItem[]>([]);
  const [chartData, setChartData] = useState<ChartItem[]>([]);

  const completionRate =
    totalTasks > 0
      ? (completedTasks / totalTasks) * 100
      : 0;

  const loadPerformance = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) throw new Error("Sesi login tidak ditemukan.");

      const { data: enrollments, error: enrollmentError } = await supabase
        .from("course_enrollments")
        .select("course_id")
        .eq("student_id", user.id);

      if (enrollmentError) throw enrollmentError;

      const courseIds = [
        ...new Set((enrollments || []).map((item) => item.course_id)),
      ];

      if (courseIds.length === 0) {
        setAverageScore(0);
        setCompletedLessons(0);
        setCompletedTasks(0);
        setMissedTasks(0);
        setTotalTasks(0);
        setMonthlyData([]);
        setChartData([]);
        setLoading(false);
        return;
      }

      const [
        assignmentsResult,
        submissionsResult,
        quizResult,
        lessonsResult,
      ] = await Promise.all([
        supabase
          .from("assignments")
          .select("id, title, course_id, due_at, created_at")
          .in("course_id", courseIds)
          .eq("is_published", true),

        supabase
          .from("essay_submissions")
          .select("id, assignment_id, status, score, submitted_at")
          .eq("student_id", user.id),

        supabase
          .from("quiz_attempts")
          .select("id, score")
          .eq("student_id", user.id)
          .not("score", "is", null),

        supabase
          .from("lesson_progress")
          .select("id")
          .eq("student_id", user.id)
          .eq("is_completed", true),
      ]);

      if (assignmentsResult.error) throw assignmentsResult.error;
      if (submissionsResult.error) throw submissionsResult.error;
      if (quizResult.error) throw quizResult.error;
      if (lessonsResult.error) throw lessonsResult.error;

      const assignments = (assignmentsResult.data ||
        []) as Assignment[];

      const submissions = (submissionsResult.data ||
        []) as Submission[];

      const now = new Date();

      const eligibleAssignments = assignments.filter((assignment) => {
        const hasSubmission = submissions.some(
          (submission) =>
            submission.assignment_id === assignment.id &&
            submission.status !== "draft"
        );

        const isDue =
          assignment.due_at !== null &&
          new Date(assignment.due_at).getTime() <= now.getTime();

        return hasSubmission || isDue;
      });

      let completed = 0;
      let missed = 0;

      eligibleAssignments.forEach((assignment) => {
        const status = getAssignmentStatus(
          assignment,
          submissions,
          now
        );

        if (status.done) completed++;
        if (status.missed) missed++;
      });

      setCompletedTasks(completed);
      setMissedTasks(missed);
      setTotalTasks(eligibleAssignments.length);
      setCompletedLessons(lessonsResult.data?.length || 0);

      const quizScores = (quizResult.data || [])
        .map((item) => Number(item.score))
        .filter((score) => Number.isFinite(score));

      const gradedEssayScores = submissions
        .filter(
          (submission) =>
            submission.status === "graded" &&
            submission.score !== null
        )
        .map((submission) => Number(submission.score))
        .filter((score) => Number.isFinite(score));

      const allScores = [...quizScores, ...gradedEssayScores];

      const average =
        allScores.length > 0
          ? allScores.reduce((sum, score) => sum + score, 0) /
            allScores.length
          : 0;

      setAverageScore(average);

      // Monthly report: assignment berdasarkan bulan deadline.
      const monthly: MonthlyItem[] = [];

      for (let i = 11; i >= 0; i--) {
        const date = new Date(
          now.getFullYear(),
          now.getMonth() - i,
          1
        );

        const key = getMonthKey(date);

        const monthAssignments = eligibleAssignments.filter(
          (assignment) =>
            assignment.due_at &&
            getMonthKey(new Date(assignment.due_at)) === key
        );

        let monthDone = 0;
        let monthMissed = 0;

        monthAssignments.forEach((assignment) => {
          const status = getAssignmentStatus(
            assignment,
            submissions,
            now
          );

          if (status.done) monthDone++;
          if (status.missed) monthMissed++;
        });

        monthly.push({
          month: getMonthLabel(date),
          done: monthDone,
          missed: monthMissed,
        });
      }

      setMonthlyData(monthly);

      // Chart per hari: 7 hari terakhir.
      const daily: ChartItem[] = [];

      for (let i = 6; i >= 0; i--) {
        const date = new Date(now);
        date.setDate(now.getDate() - i);

        const start = new Date(date);
        start.setHours(0, 0, 0, 0);

        const end = new Date(date);
        end.setHours(23, 59, 59, 999);

        let dayDone = 0;
        let dayMissed = 0;

        eligibleAssignments.forEach((assignment) => {
          if (!assignment.due_at) return;

          const dueDate = new Date(assignment.due_at);

          if (dueDate >= start && dueDate <= end) {
            const status = getAssignmentStatus(
              assignment,
              submissions,
              now
            );

            if (status.done) dayDone++;
            if (status.missed) dayMissed++;
          }
        });

        daily.push({
          month: date.toLocaleDateString("id-ID", {
            weekday: "short",
          }),
          done: dayDone,
          missed: dayMissed,
        });
      }

      // Chart per minggu: 4 minggu terakhir.
      const weekly: ChartItem[] = [];

      for (let i = 3; i >= 0; i--) {
        const end = new Date(now);
        end.setDate(now.getDate() - i * 7);
        end.setHours(23, 59, 59, 999);

        const start = new Date(end);
        start.setDate(end.getDate() - 6);
        start.setHours(0, 0, 0, 0);

        let weekDone = 0;
        let weekMissed = 0;

        eligibleAssignments.forEach((assignment) => {
          if (!assignment.due_at) return;

          const dueDate = new Date(assignment.due_at);

          if (dueDate >= start && dueDate <= end) {
            const status = getAssignmentStatus(
              assignment,
              submissions,
              now
            );

            if (status.done) weekDone++;
            if (status.missed) weekMissed++;
          }
        });

        weekly.push({
          month: `Week ${4 - i}`,
          done: weekDone,
          missed: weekMissed,
        });
      }

      setChartData(
        range === "day"
          ? daily
          : range === "week"
            ? weekly
            : monthly
      );
    } catch (err: unknown) {
      console.error("Performance loading error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat data performance."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase, range]);

  useEffect(() => {
    loadPerformance();
  }, [loadPerformance]);

  const totalCompleted = completedTasks;
  const totalMissed = missedTasks;

  return (
    <AppShell
      title="Performance"
      subtitle="Pantau perkembangan dan kebiasaan belajarmu."
    >
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginBottom: 16,
        }}
      >
        <button
          className="btn btn-outline btn-small"
          onClick={loadPerformance}
          disabled={loading}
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
            <b>Gagal memuat performance</b>
            <p style={{ margin: "4px 0 0", fontSize: 13 }}>
              {error}
            </p>
          </div>
        </div>
      )}

      <div className="performance-stats">
        <div className="performance-stat">
          <div className="stat-icon blue">
            <Target size={19} />
          </div>
          <span>Average quiz score</span>
          <strong>
            {loading ? "..." : `${averageScore.toFixed(1)}%`}
          </strong>
          <small>
            From graded quizzes and assignments
          </small>
        </div>

        <div className="performance-stat">
          <div className="stat-icon peach">
            <ClipboardCheck size={19} />
          </div>
          <span>Tasks completed</span>
          <strong>
            {loading ? "..." : `${completedTasks} / ${totalTasks}`}
          </strong>
          <small>
            {loading
              ? "Loading..."
              : `${completionRate.toFixed(1)}% completion rate`}
          </small>
        </div>

        <div className="performance-stat">
          <div className="stat-icon violet">
            <BookOpen size={19} />
          </div>
          <span>Lessons completed</span>
          <strong>
            {loading ? "..." : completedLessons}
          </strong>
          <small>Completed learning materials</small>
        </div>
      </div>

      <div className="performance-grid">
        <section className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Assignment activity</h3>
              <p>Completed vs missed assignments by deadline</p>
            </div>

            <select
              className="select-control"
              value={range}
              onChange={(event) => setRange(event.target.value)}
            >
              <option value="day">Per day</option>
              <option value="week">Per week</option>
              <option value="month">Per month</option>
            </select>
          </div>

          <div className="chart-legend">
            <span>
              <i className="legend-dot done-dot" /> Completed
            </span>
            <span>
              <i className="legend-dot missed-dot" /> Missed
            </span>
          </div>

          <div className="chart-area">
            {loading ? (
              <div
                style={{
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  color: "var(--muted)",
                }}
              >
                <Loader2 size={18} className="spin" />
                Loading chart...
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} barGap={5}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#edf0f5"
                  />
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#8b93a4", fontSize: 12 }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#8b93a4", fontSize: 11 }}
                  />
                  <Tooltip />
                  <Bar
                    dataKey="done"
                    name="Completed"
                    fill="#3979ef"
                    radius={[5, 5, 0, 0]}
                  />
                  <Bar
                    dataKey="missed"
                    name="Missed"
                    fill="#f5b8a7"
                    radius={[5, 5, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="panel completion-panel">
          <h3>Overall completion</h3>
          <p>Your assignment progress</p>

          <div className="donut-wrap">
            {loading ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  height: "100%",
                }}
              >
                <Loader2 size={24} className="spin" />
              </div>
            ) : (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        {
                          name: "Completed",
                          value: totalCompleted,
                        },
                        {
                          name: "Missed",
                          value: totalMissed,
                        },
                      ]}
                      dataKey="value"
                      innerRadius={61}
                      outerRadius={78}
                      startAngle={90}
                      endAngle={-270}
                      stroke="none"
                    >
                      <Cell fill="#3979ef" />
                      <Cell fill="#e9edf4" />
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>

                <div className="donut-center">
                  <strong>
                    {Math.round(completionRate)}%
                  </strong>
                  <small>completed</small>
                </div>
              </>
            )}
          </div>

          <div className="completion-rows">
            <span>
              <i className="legend-dot done-dot" /> Completed
              <b>{loading ? "..." : totalCompleted}</b>
            </span>
            <span>
              <i className="legend-dot missed-dot" /> Missed
              <b>{loading ? "..." : totalMissed}</b>
            </span>
          </div>
        </section>
      </div>

      <section className="panel monthly-table">
        <div className="panel-heading">
          <div>
            <h3>Monthly assignment report</h3>
            <p>Breakdown of completed and missed tasks by deadline.</p>
          </div>
          <span className="table-year">
            {new Date().getFullYear()}
          </span>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Month</th>
                <th>Total tasks</th>
                <th>Completed</th>
                <th>Missed</th>
                <th>Completion rate</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: "center", padding: 24 }}>
                    Loading report...
                  </td>
                </tr>
              ) : monthlyData.length === 0 ||
                monthlyData.every(
                  (item) => item.done === 0 && item.missed === 0
                ) ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: "center", padding: 24 }}>
                    Belum ada data assignment.
                  </td>
                </tr>
              ) : (
                monthlyData.map((item) => {
                  const total = item.done + item.missed;
                  const rate =
                    total > 0
                      ? Math.round((item.done / total) * 100)
                      : 0;

                  return (
                    <tr key={item.month}>
                      <td>
                        <b>{item.month}</b>
                      </td>
                      <td>{total}</td>
                      <td className="green-text">{item.done}</td>
                      <td className="red-text">{item.missed}</td>
                      <td>
                        <div className="table-progress">
                          <span
                            style={{ width: `${rate}%` }}
                          />
                        </div>
                        <small>{rate}%</small>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
