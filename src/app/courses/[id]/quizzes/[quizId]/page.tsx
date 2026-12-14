
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  AlertCircle,
  Loader2,
  ClipboardList,
  Award,
} from "lucide-react";

type Quiz = {
  id: string;
  course_id: string;
  title: string;
  description: string;
  time_limit_minutes: number | null;
  passing_score: number;
  max_attempts: number | null;
};

type Question = {
  id: string;
  question_text: string;
  question_type: string;
  options: string[];
  points: number;
  sort_order: number;
};

type QuizResult = {
  attempt_id?: string;
  score?: number;
  correct_count?: number;
  incorrect_count?: number;
  total_questions?: number;
};

function getErrorMessage(err: any) {
  if (!err) return "Terjadi kesalahan.";

  const parts = [
    err.message,
    err.details,
    err.hint,
    err.code ? `Code: ${err.code}` : null,
  ].filter(Boolean);

  return parts.length > 0
    ? parts.join(" | ")
    : "Terjadi kesalahan.";
}

export default function StudentQuiz() {
  const params = useParams<{
    id: string;
    quizId: string;
  }>();

  const router = useRouter();

  const courseId = params.id;
  const quizId = params.quizId;

  const [courseTitle, setCourseTitle] = useState("");
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [currentQuestion, setCurrentQuestion] = useState(0);

  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [started, setStarted] = useState(false);

  const [result, setResult] = useState<QuizResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const autoSubmitTriggered = useRef(false);

  useEffect(() => {
    let active = true;

    async function loadQuiz() {
      const supabase = createClient();

      try {
        // 1. Authentication
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          router.replace("/login");
          return;
        }

        // 2. Student role
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();

        if (profileError) throw profileError;

        if (!profile || profile.role !== "student") {
          router.replace("/admin");
          return;
        }

        // 3. Enrollment
        const { data: enrollment, error: enrollmentError } =
          await supabase
            .from("course_enrollments")
            .select("id")
            .eq("course_id", courseId)
            .eq("student_id", user.id)
            .maybeSingle();

        if (enrollmentError) throw enrollmentError;

        if (!enrollment) {
          router.replace("/courses");
          return;
        }

        // 4. Course
        const { data: course, error: courseError } = await supabase
          .from("courses")
          .select("id, title")
          .eq("id", courseId)
          .eq("is_published", true)
          .maybeSingle();

        if (courseError) throw courseError;

        if (!course) {
          throw new Error("Course tidak ditemukan.");
        }

        // 5. Quiz
        const { data: quizData, error: quizError } = await supabase
          .from("quizzes")
          .select(
            "id, course_id, title, description, time_limit_minutes, passing_score, max_attempts"
          )
          .eq("id", quizId)
          .eq("course_id", courseId)
          .eq("is_published", true)
          .maybeSingle();

        if (quizError) throw quizError;

        if (!quizData) {
          throw new Error("Quiz tidak ditemukan atau belum dipublikasikan.");
        }

        // 6. Questions
        const { data: questionData, error: questionError } =
          await supabase
            .from("quiz_questions")
            .select(
              "id, question_text, question_type, options, points, sort_order"
            )
            .eq("quiz_id", quizId)
            .order("sort_order", { ascending: true });

        if (questionError) throw questionError;

        if (!questionData || questionData.length === 0) {
          throw new Error("Quiz belum memiliki soal.");
        }

        if (!active) return;

        setCourseTitle(course.title);
        setQuiz(quizData);
        setQuestions(questionData as Question[]);

        if (quizData.time_limit_minutes) {
          setTimeLeft(quizData.time_limit_minutes * 60);
        }
      } catch (err) {
        console.error("Quiz loading error:", err);

        if (active) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadQuiz();

    return () => {
      active = false;
    };
  }, [courseId, quizId, router]);

  // Timer
  useEffect(() => {
    if (!started || timeLeft === null || timeLeft <= 0 || result) {
      return;
    }

    const timer = window.setInterval(() => {
      setTimeLeft((previous) => {
        if (previous === null || previous <= 0) return 0;
        return previous - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [started, timeLeft, result]);

  const submitQuiz = useCallback(async () => {
    if (submitting || result || questions.length === 0) return;

    setSubmitting(true);
    setError("");

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        router.replace("/login");
        return;
      }

      // Send every question, including unanswered questions.
      const payload = questions.map((question) => ({
        question_id: question.id,
        selected_option_index: answers[question.id] ?? null,
      }));

      const { data, error: submitError } = await supabase.rpc(
        "submit_quiz_attempt",
        {
          p_quiz_id: quizId,
          p_answers: payload,
        }
      );

      if (submitError) throw submitError;

      const response = Array.isArray(data) ? data[0] : data;

      setResult({
        attempt_id: response?.attempt_id,
        score:
          response?.score !== undefined
            ? Number(response.score)
            : undefined,
        correct_count:
          response?.correct_count !== undefined
            ? Number(response.correct_count)
            : undefined,
        incorrect_count:
          response?.incorrect_count !== undefined
            ? Number(response.incorrect_count)
            : undefined,
        total_questions:
          response?.total_questions !== undefined
            ? Number(response.total_questions)
            : questions.length,
      });
    } catch (err) {
      console.error("Quiz submission error:", err);
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }, [
    submitting,
    result,
    questions,
    answers,
    quizId,
    router,
  ]);

  // Automatically submit when time runs out.
  useEffect(() => {
    if (
      timeLeft === 0 &&
      started &&
      !result &&
      !submitting &&
      !autoSubmitTriggered.current
    ) {
      autoSubmitTriggered.current = true;
      void submitQuiz();
    }
  }, [timeLeft, started, result, submitting, submitQuiz]);

  function formatTime(seconds: number) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(
      remainingSeconds
    ).padStart(2, "0")}`;
  }

  function selectAnswer(questionId: string, optionIndex: number) {
    if (!started || result || submitting) return;

    setAnswers((previous) => ({
      ...previous,
      [questionId]: optionIndex,
    }));
  }

  function startQuiz() {
    setStarted(true);
  }

  if (loading) {
    return (
      <AppShell title="Quiz">
        <div className="course-loading">
          <Loader2 size={28} className="animate-spin" />
          <p>Memuat quiz...</p>
        </div>
      </AppShell>
    );
  }

  if (error && !quiz) {
    return (
      <AppShell title="Quiz">
        <div className="course-error">
          <AlertCircle size={24} />
          <p>{error}</p>

          <Link
            href={`/courses/${courseId}`}
            className="btn btn-primary"
          >
            Back to course
          </Link>
        </div>
      </AppShell>
    );
  }

  if (!quiz) return null;

  const answeredCount = Object.keys(answers).length;
  const activeQuestion = questions[currentQuestion];

  // Result screen
  if (result) {
    const passed =
      result.score !== undefined &&
      result.score >= Number(quiz.passing_score);

    return (
      <AppShell
        title="Quiz Result"
        subtitle={courseTitle}
      >
        <div className="panel" style={{ padding: 28, maxWidth: 700, margin: "0 auto" }}>
          <div style={{ textAlign: "center", padding: "20px 0" }}>
            {passed ? (
              <CheckCircle2 size={56} color="#16a34a" />
            ) : (
              <Award size={56} />
            )}

            <h2 style={{ marginTop: 16 }}>
              {passed ? "Quiz Passed!" : "Quiz Submitted"}
            </h2>

            <p style={{ opacity: 0.7 }}>
              {quiz.title}
            </p>

            <div style={{ margin: "28px 0" }}>
              <div style={{ fontSize: 14, opacity: 0.7 }}>
                Your Score
              </div>

              <div style={{ fontSize: 56, fontWeight: 800 }}>
                {result.score !== undefined
                  ? `${result.score}`
                  : "Submitted"}
              </div>

              <div style={{ fontSize: 13, opacity: 0.7 }}>
                Passing score: {quiz.passing_score}
              </div>
            </div>

            {result.correct_count !== undefined && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  gap: 28,
                  marginBottom: 24,
                }}
              >
                <div>
                  <strong style={{ fontSize: 24 }}>
                    {result.correct_count}
                  </strong>
                  <p style={{ opacity: 0.7 }}>Correct</p>
                </div>

                <div>
                  <strong style={{ fontSize: 24 }}>
                    {result.incorrect_count ?? 0}
                  </strong>
                  <p style={{ opacity: 0.7 }}>Incorrect</p>
                </div>
              </div>
            )}

            <Link
              href={`/courses/${courseId}`}
              className="btn btn-primary"
            >
              Back to course
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  // Quiz instructions
  if (!started) {
    return (
      <AppShell
        title="Quiz Instructions"
        subtitle={courseTitle}
      >
        <div style={{ maxWidth: 760, margin: "0 auto" }}>
          <Link
            href={`/courses/${courseId}`}
            className="back-to-course"
          >
            <ArrowLeft size={17} />
            Back to course
          </Link>

          <section className="panel" style={{ padding: 28, marginTop: 20 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <ClipboardList size={36} />

              <div>
                <span className="eyebrow">QUIZ</span>
                <h2 style={{ margin: 0 }}>{quiz.title}</h2>
              </div>
            </div>

            <p style={{ marginTop: 22 }}>
              {quiz.description || "Tidak ada deskripsi quiz."}
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                gap: 14,
                margin: "26px 0",
              }}
            >
              <div className="panel" style={{ padding: 16 }}>
                <ClipboardList size={20} />
                <h3>{questions.length}</h3>
                <small>Total Questions</small>
              </div>

              <div className="panel" style={{ padding: 16 }}>
                <Clock3 size={20} />
                <h3>
                  {quiz.time_limit_minutes
                    ? `${quiz.time_limit_minutes} min`
                    : "No limit"}
                </h3>
                <small>Time Limit</small>
              </div>

              <div className="panel" style={{ padding: 16 }}>
                <Award size={20} />
                <h3>{quiz.passing_score}</h3>
                <small>Passing Score</small>
              </div>
            </div>

            <div style={{ marginBottom: 24 }}>
              <strong>Before you begin</strong>
              <ul style={{ paddingLeft: 20, lineHeight: 1.9 }}>
                <li>Pastikan kamu siap sebelum memulai quiz.</li>
                <li>Jawaban yang belum dipilih akan dihitung salah.</li>
                <li>
                  {quiz.time_limit_minutes
                    ? "Quiz akan otomatis dikirim ketika waktu habis."
                    : "Kamu tidak memiliki batas waktu pengerjaan."}
                </li>
                <li>
                  {quiz.max_attempts
                    ? `Maksimal percobaan: ${quiz.max_attempts} kali.`
                    : "Jumlah percobaan tidak dibatasi."}
                </li>
              </ul>
            </div>

            <button
              className="btn btn-primary btn-full"
              onClick={startQuiz}
            >
              Start Quiz
              <ArrowRight size={17} />
            </button>
          </section>
        </div>
      </AppShell>
    );
  }

  // Quiz workspace
  return (
    <AppShell
      title={quiz.title}
      subtitle="Quiz in progress"
    >
      <div style={{ maxWidth: 850, margin: "0 auto" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 20,
          }}
        >
          <Link
            href={`/courses/${courseId}`}
            className="back-to-course"
          >
            <ArrowLeft size={17} />
            Back to course
          </Link>

          {timeLeft !== null && (
            <div
              className="panel"
              style={{
                padding: "10px 16px",
                display: "flex",
                alignItems: "center",
                gap: 9,
                fontWeight: 700,
              }}
            >
              <Clock3 size={18} />
              {formatTime(timeLeft)}
            </div>
          )}
        </div>

        <div className="panel" style={{ padding: 22, marginBottom: 18 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <strong>
              Question {currentQuestion + 1} of {questions.length}
            </strong>

            <span style={{ opacity: 0.7 }}>
              {answeredCount}/{questions.length} answered
            </span>
          </div>

          <div
            style={{
              height: 7,
              background: "var(--border, #e5e7eb)",
              borderRadius: 10,
              marginTop: 14,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${((currentQuestion + 1) / questions.length) * 100}%`,
                background: "var(--primary, #6366f1)",
                transition: "width 0.2s",
              }}
            />
          </div>
        </div>

        {activeQuestion && (
          <section className="panel" style={{ padding: 26 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 20,
              }}
            >
              <span className="eyebrow">
                {activeQuestion.question_type === "true_false"
                  ? "TRUE / FALSE"
                  : "MULTIPLE CHOICE"}
              </span>

              <small>{activeQuestion.points} points</small>
            </div>

            <h2 style={{ fontSize: 21, lineHeight: 1.5 }}>
              {activeQuestion.question_text}
            </h2>

            <div style={{ display: "grid", gap: 12, marginTop: 28 }}>
              {activeQuestion.options.map((option, index) => {
                const selected =
                  answers[activeQuestion.id] === index;

                return (
                  <button
                    key={index}
                    type="button"
                    onClick={() =>
                      selectAnswer(activeQuestion.id, index)
                    }
                    disabled={submitting}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 14,
                      textAlign: "left",
                      padding: 16,
                      borderRadius: 12,
                      border: selected
                        ? "2px solid var(--primary, #6366f1)"
                        : "1px solid var(--border, #e5e7eb)",
                      background: selected
                        ? "var(--surface-secondary, rgba(99,102,241,0.08))"
                        : "transparent",
                      cursor: "pointer",
                      color: "inherit",
                    }}
                  >
                    <span
                      style={{
                        width: 30,
                        height: 30,
                        flexShrink: 0,
                        borderRadius: "50%",
                        display: "grid",
                        placeItems: "center",
                        border: "1px solid currentColor",
                        fontWeight: 700,
                      }}
                    >
                      {String.fromCharCode(65 + index)}
                    </span>

                    <span style={{ flex: 1 }}>{option}</span>

                    {selected && <CheckCircle2 size={19} />}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <div
          className="panel"
          style={{
            padding: 18,
            marginTop: 18,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <button
            className="btn btn-secondary"
            disabled={currentQuestion === 0 || submitting}
            onClick={() =>
              setCurrentQuestion((previous) => previous - 1)
            }
          >
            <ArrowLeft size={16} />
            Previous
          </button>

          {currentQuestion < questions.length - 1 ? (
            <button
              className="btn btn-primary"
              disabled={submitting}
              onClick={() =>
                setCurrentQuestion((previous) => previous + 1)
              }
            >
              Next
              <ArrowRight size={16} />
            </button>
          ) : (
            <button
              className="btn btn-primary"
              disabled={submitting}
              onClick={submitQuiz}
            >
              {submitting ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  Submit Quiz
                  <CheckCircle2 size={17} />
                </>
              )}
            </button>
          )}
        </div>

        {error && (
          <div className="lesson-save-error" style={{ marginTop: 16 }}>
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        <div className="panel" style={{ padding: 18, marginTop: 18 }}>
          <strong>Question navigation</strong>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 9,
              marginTop: 14,
            }}
          >
            {questions.map((question, index) => {
              const answered = answers[question.id] !== undefined;
              const active = currentQuestion === index;

              return (
                <button
                  key={question.id}
                  type="button"
                  disabled={submitting}
                  onClick={() => setCurrentQuestion(index)}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 9,
                    border: active
                      ? "2px solid var(--primary, #6366f1)"
                      : "1px solid var(--border, #e5e7eb)",
                    background: answered
                      ? "var(--surface-secondary, rgba(99,102,241,0.12))"
                      : "transparent",
                    color: "inherit",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {index + 1}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
