
"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  Search,
  Users,
  BookOpen,
  FileQuestion,
  Eye,
  X,
  Loader2,
  GraduationCap,
  CalendarDays,
  CircleAlert,
  ClipboardList,
} from "lucide-react";

type Student = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  role: string;
};

type Enrollment = {
  id: string;
  student_id: string;
  course_id: string;
  enrolled_at: string;
};

type Course = {
  id: string;
  title: string;
};

type QuizAttempt = {
  id: string;
  quiz_id: string;
  student_id: string;
  attempt_number: number;
  score: number;
  correct_count: number;
  incorrect_count: number;
  total_questions: number;
  submitted_at: string;
};

type Quiz = {
  id: string;
  title: string;
  course_id: string;
};

export default function StudentManagement() {
  const supabase = createClient();

  const [students, setStudents] = useState<Student[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedStudent, setSelectedStudent] =
    useState<Student | null>(null);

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

      const [
        studentResult,
        enrollmentResult,
        courseResult,
        attemptResult,
        quizResult,
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, avatar_url, role")
          .eq("role", "student")
          .order("full_name"),

        supabase
          .from("course_enrollments")
          .select("id, student_id, course_id, enrolled_at"),

        supabase
          .from("courses")
          .select("id, title"),

        supabase
          .from("quiz_attempts")
          .select(
            "id, quiz_id, student_id, attempt_number, score, correct_count, incorrect_count, total_questions, submitted_at"
          )
          .order("submitted_at", { ascending: false }),

        supabase
          .from("quizzes")
          .select("id, title, course_id"),
      ]);

      if (studentResult.error) throw studentResult.error;
      if (enrollmentResult.error) throw enrollmentResult.error;
      if (courseResult.error) throw courseResult.error;
      if (attemptResult.error) throw attemptResult.error;
      if (quizResult.error) throw quizResult.error;

      setStudents((studentResult.data || []) as Student[]);
      setEnrollments((enrollmentResult.data || []) as Enrollment[]);
      setCourses((courseResult.data || []) as Course[]);
      setAttempts((attemptResult.data || []) as QuizAttempt[]);
      setQuizzes((quizResult.data || []) as Quiz[]);
    } catch (err) {
      console.error("Student management error:", err);

      const dbError = err as {
        message?: string;
        details?: string;
        code?: string;
      };

      setError(
        [
          dbError.message,
          dbError.details,
          dbError.code ? `Code: ${dbError.code}` : null,
        ]
          .filter(Boolean)
          .join(" | ") || "Gagal memuat data siswa."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const filteredStudents = students.filter((student) =>
    (student.full_name || "")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  function getStudentEnrollments(studentId: string) {
    return enrollments.filter(
      (item) => item.student_id === studentId
    );
  }

  function getStudentAttempts(studentId: string) {
    return attempts.filter(
      (item) => item.student_id === studentId
    );
  }

  function getAverageScore(studentId: string) {
    const studentAttempts = getStudentAttempts(studentId);

    if (studentAttempts.length === 0) return 0;

    const total = studentAttempts.reduce(
      (sum, item) => sum + Number(item.score),
      0
    );

    return Math.round(total / studentAttempts.length);
  }

  function getCourseTitle(courseId: string) {
    return (
      courses.find((course) => course.id === courseId)?.title ||
      "Unknown course"
    );
  }

  function getQuizTitle(quizId: string) {
    return (
      quizzes.find((quiz) => quiz.id === quizId)?.title ||
      "Unknown quiz"
    );
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  const totalEnrollments = enrollments.length;
  const totalAttempts = attempts.length;

  return (
    <AppShell
      title="Student Management"
      subtitle="Monitor registered students and their learning activities."
      role="admin"
    >
      <div className="toolbar">
        <div>
          <h2>Student Directory</h2>
          <p>View students, enrollments, and quiz performance.</p>
        </div>
      </div>

      {error && (
        <div className="quiz-alert error">
          <CircleAlert size={17} />
          <span>{error}</span>
        </div>
      )}

      <div className="quiz-summary-grid">
        <div className="panel quiz-summary-card">
          <Users size={22} />
          <div>
            <small>Total Students</small>
            <h3>{students.length}</h3>
          </div>
        </div>

        <div className="panel quiz-summary-card">
          <BookOpen size={22} />
          <div>
            <small>Total Enrollments</small>
            <h3>{totalEnrollments}</h3>
          </div>
        </div>

        <div className="panel quiz-summary-card">
          <FileQuestion size={22} />
          <div>
            <small>Quiz Attempts</small>
            <h3>{totalAttempts}</h3>
          </div>
        </div>
      </div>

      <div className="panel quiz-library-panel">
        <div className="quiz-library-toolbar">
          <div>
            <h3>All Students</h3>
            <p>{filteredStudents.length} students found</p>
          </div>

          <div className="quiz-search">
            <Search size={16} />
            <input
              placeholder="Search students..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="quiz-loading">
            <Loader2 className="spin" size={24} />
            <p>Loading students...</p>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="quiz-empty">
            <Users size={36} />
            <h3>No students found</h3>
            <p>Registered students will appear here.</p>
          </div>
        ) : (
          <div className="quiz-list">
            {filteredStudents.map((student) => {
              const studentEnrollments = getStudentEnrollments(
                student.id
              );

              const studentAttempts = getStudentAttempts(
                student.id
              );

              return (
                <div className="quiz-row" key={student.id}>
                  <div className="quiz-row-icon">
                    <GraduationCap size={22} />
                  </div>

                  <div className="quiz-row-info">
                    <h4>
                      {student.full_name?.trim() ||
                        "Unnamed Student"}
                    </h4>

                    <p>
                      Student ID: {student.id.slice(0, 8)}...
                    </p>

                    <div className="quiz-row-meta">
                      <span>
                        <BookOpen size={13} />
                        {studentEnrollments.length} Courses
                      </span>

                      <span>
                        <FileQuestion size={13} />
                        {studentAttempts.length} Quiz Attempts
                      </span>

                      <span>
                        Average: {getAverageScore(student.id)}%
                      </span>
                    </div>
                  </div>

                  <span className="status-pill success">
                    Student
                  </span>

                  <div className="quiz-row-actions">
                    <button
                      className="btn btn-secondary btn-small"
                      onClick={() =>
                        setSelectedStudent(student)
                      }
                    >
                      <Eye size={15} />
                      View Details
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {selectedStudent && (
        <div
          className="quiz-modal-overlay"
          onClick={() => setSelectedStudent(null)}
        >
          <div
            className="panel quiz-modal"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(760px, 95vw)",
              maxHeight: "85vh",
              overflowY: "auto",
            }}
          >
            <div className="quiz-modal-header">
              <div>
                <h2>
                  {selectedStudent.full_name?.trim() ||
                    "Unnamed Student"}
                </h2>
                <p>Student learning overview.</p>
              </div>

              <button
                className="icon-button"
                onClick={() => setSelectedStudent(null)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="quiz-summary-grid">
              <div className="panel quiz-summary-card">
                <BookOpen size={20} />
                <div>
                  <small>Enrolled Courses</small>
                  <h3>
                    {
                      getStudentEnrollments(selectedStudent.id)
                        .length
                    }
                  </h3>
                </div>
              </div>

              <div className="panel quiz-summary-card">
                <FileQuestion size={20} />
                <div>
                  <small>Quiz Attempts</small>
                  <h3>
                    {
                      getStudentAttempts(selectedStudent.id)
                        .length
                    }
                  </h3>
                </div>
              </div>

              <div className="panel quiz-summary-card">
                <ClipboardList size={20} />
                <div>
                  <small>Average Score</small>
                  <h3>
                    {getAverageScore(selectedStudent.id)}%
                  </h3>
                </div>
              </div>
            </div>

            <div style={{ marginTop: 24 }}>
              <h3 style={{ marginBottom: 12 }}>
                Enrolled Courses
              </h3>

              {getStudentEnrollments(selectedStudent.id).length ===
              0 ? (
                <p className="quiz-empty">
                  This student has not enrolled in any courses.
                </p>
              ) : (
                <div className="quiz-list">
                  {getStudentEnrollments(selectedStudent.id).map(
                    (enrollment) => (
                      <div
                        className="quiz-row"
                        key={enrollment.id}
                      >
                        <div className="quiz-row-icon">
                          <BookOpen size={20} />
                        </div>

                        <div className="quiz-row-info">
                          <h4>
                            {getCourseTitle(enrollment.course_id)}
                          </h4>

                          <p>
                            <CalendarDays
                              size={13}
                              style={{
                                display: "inline",
                                marginRight: 5,
                              }}
                            />
                            Enrolled{" "}
                            {formatDate(enrollment.enrolled_at)}
                          </p>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}
            </div>

            <div style={{ marginTop: 28 }}>
              <h3 style={{ marginBottom: 12 }}>
                Quiz History
              </h3>

              {getStudentAttempts(selectedStudent.id).length ===
              0 ? (
                <p className="quiz-empty">
                  No quiz attempts recorded yet.
                </p>
              ) : (
                <div className="quiz-list">
                  {getStudentAttempts(selectedStudent.id).map(
                    (attempt) => (
                      <div
                        className="quiz-row"
                        key={attempt.id}
                      >
                        <div className="quiz-row-icon">
                          <FileQuestion size={20} />
                        </div>

                        <div className="quiz-row-info">
                          <h4>
                            {getQuizTitle(attempt.quiz_id)}
                          </h4>

                          <p>
                            Attempt #{attempt.attempt_number}
                            {" · "}
                            {formatDate(attempt.submitted_at)}
                          </p>

                          <div className="quiz-row-meta">
                            <span>
                              Correct: {attempt.correct_count}
                            </span>

                            <span>
                              Incorrect: {attempt.incorrect_count}
                            </span>

                            <span>
                              Total: {attempt.total_questions}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`status-pill ${
                            Number(attempt.score) >= 70
                              ? "success"
                              : ""
                          }`}
                        >
                          {Number(attempt.score).toFixed(0)}%
                        </span>
                      </div>
                    )
                  )}
                </div>
              )}
            </div>

            <div className="quiz-modal-actions">
              <button
                className="btn btn-secondary"
                onClick={() => setSelectedStudent(null)}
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
