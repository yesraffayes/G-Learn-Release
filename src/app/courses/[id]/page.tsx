
"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  BookOpen,
  CheckCircle2,
  CirclePlay,
  Clock3,
  ChevronRight,
  Loader2,
  AlertCircle,
  Video,
  FileText,
  Play,
  ClipboardList,
  Award,
  Trophy,
} from "lucide-react";

type Course = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
};

type Lesson = {
  id: string;
  section_id: string;
  title: string;
  description: string | null;
  content_type: string;
  duration_seconds: number | null;
  sort_order: number;
};

type Section = {
  id: string;
  title: string;
  description: string | null;
  sort_order: number;
  lessons: Lesson[];
};

type Progress = {
  lesson_id: string;
  is_completed: boolean;
};

type Quiz = {
  id: string;
  title: string;
  description: string;
  time_limit_minutes: number | null;
  passing_score: number;
  max_attempts: number | null;
};

export default function CourseDetail() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;

  const [course, setCourse] = useState<Course | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadCourse() {
      const supabase = createClient();

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          router.replace("/login");
          return;
        }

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

        const { data: enrollment, error: enrollmentError } = await supabase
          .from("course_enrollments")
          .select("id")
          .eq("course_id", id)
          .eq("student_id", user.id)
          .maybeSingle();

        if (enrollmentError) throw enrollmentError;

        if (!enrollment) {
          router.replace("/courses");
          return;
        }

        const { data: courseData, error: courseError } = await supabase
          .from("courses")
          .select("id, title, description, category")
          .eq("id", id)
          .eq("is_published", true)
          .maybeSingle();

        if (courseError) throw courseError;

        if (!courseData) {
          throw new Error(
            "Course tidak ditemukan atau belum dipublikasikan."
          );
        }

        const { data: sectionData, error: sectionError } = await supabase
          .from("course_sections")
          .select("id, title, description, sort_order")
          .eq("course_id", id)
          .order("sort_order", { ascending: true });

        if (sectionError) throw sectionError;

        const sectionIds = (sectionData || []).map(
          (section) => section.id
        );

        let lessonData: Lesson[] = [];

        if (sectionIds.length > 0) {
          const { data, error: lessonError } = await supabase
            .from("lessons")
            .select(
              "id, section_id, title, description, content_type, duration_seconds, sort_order"
            )
            .in("section_id", sectionIds)
            .eq("is_published", true)
            .order("sort_order", { ascending: true });

          if (lessonError) throw lessonError;

          lessonData = data || [];
        }

        const groupedSections: Section[] = (sectionData || []).map(
          (section) => ({
            ...section,
            lessons: lessonData.filter(
              (lesson) => lesson.section_id === section.id
            ),
          })
        );

        const lessonIds = lessonData.map((lesson) => lesson.id);

        let progressData: Progress[] = [];

        if (lessonIds.length > 0) {
          const { data, error: progressError } = await supabase
            .from("lesson_progress")
            .select("lesson_id, is_completed")
            .eq("student_id", user.id)
            .in("lesson_id", lessonIds);

          if (progressError) throw progressError;

          progressData = data || [];
        }

        const { data: quizData, error: quizError } = await supabase
          .from("quizzes")
          .select(
            "id, title, description, time_limit_minutes, passing_score, max_attempts"
          )
          .eq("course_id", id)
          .eq("is_published", true)
          .order("created_at", { ascending: true });

        if (quizError) throw quizError;

        if (!active) return;

        setCourse(courseData);
        setSections(groupedSections);
        setProgress(progressData);
        setQuizzes(quizData || []);
      } catch (err) {
        console.error("Course detail error:", err);

        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat course."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadCourse();

    return () => {
      active = false;
    };
  }, [id, router]);

  // Flatten all published lessons.
  const allLessons = useMemo(
    () => sections.flatMap((section) => section.lessons),
    [sections]
  );

  // Use a Set so duplicate progress rows cannot inflate the percentage.
  const completedLessonIds = useMemo(() => {
    const validLessonIds = new Set(allLessons.map((lesson) => lesson.id));

    return new Set(
      progress
        .filter(
          (item) =>
            item.is_completed && validLessonIds.has(item.lesson_id)
        )
        .map((item) => item.lesson_id)
    );
  }, [progress, allLessons]);

  const completedCount = completedLessonIds.size;
  const totalLessons = allLessons.length;
  const remainingLessons = Math.max(0, totalLessons - completedCount);

  const percentage =
    totalLessons > 0
      ? Math.round((completedCount / totalLessons) * 100)
      : 0;

  const courseCompleted =
    totalLessons > 0 && completedCount === totalLessons;

  // Continue from the first unfinished lesson.
  const nextLesson = allLessons.find(
    (lesson) => !completedLessonIds.has(lesson.id)
  );

  const learningLesson = nextLesson || allLessons[0];

  const totalDuration = allLessons.reduce(
    (total, lesson) => total + (lesson.duration_seconds || 0),
    0
  );

  function formatDuration(seconds: number) {
    const minutes = Math.ceil(seconds / 60);

    if (minutes < 60) return `${minutes} min`;

    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    return remainingMinutes > 0
      ? `${hours} hr ${remainingMinutes} min`
      : `${hours} hr`;
  }

  function getLessonIcon(type: string) {
    switch (type) {
      case "video":
        return <Video size={17} />;
      case "pdf":
        return <FileText size={17} />;
      case "text":
        return <BookOpen size={17} />;
      default:
        return <CirclePlay size={17} />;
    }
  }

  if (loading) {
    return (
      <AppShell title="Course Detail">
        <div className="course-loading">
          <Loader2 size={28} className="animate-spin" />
          <p>Memuat course...</p>
        </div>
      </AppShell>
    );
  }

  if (error || !course) {
    return (
      <AppShell title="Course Detail">
        <div className="course-error">
          <AlertCircle size={24} />
          <p>{error || "Course tidak ditemukan."}</p>

          <Link href="/courses" className="btn btn-primary">
            Back to courses
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title={course.title}
      subtitle="Course overview and learning materials."
    >
      {/* COURSE HERO */}
      <div className="course-hero">
        <div>
          <span className="eyebrow">
            {course.category || "YOUR COURSE"}
          </span>

          <h2>{course.title}</h2>

          <p>
            {course.description ||
              "Pelajari konsep utama melalui materi dan latihan interaktif."}
          </p>

          <div className="hero-meta">
            <span>
              <BookOpen size={15} />
              {totalLessons} lessons
            </span>

            <span>
              <Clock3 size={15} />
              {formatDuration(totalDuration)}
            </span>
          </div>
        </div>

        <div className="course-hero-art">
          {courseCompleted ? (
            <Trophy size={64} />
          ) : (
            <BookOpen size={64} />
          )}
        </div>
      </div>

      {/* LEARNING PROGRESS */}
      <section
        className="panel"
        style={{
          marginBottom: 24,
          padding: 22,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 15,
            flexWrap: "wrap",
          }}
        >
          <div>
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: 1.3,
                color: "var(--muted, #888)",
              }}
            >
              YOUR LEARNING PROGRESS
            </span>

            <h3 style={{ margin: "7px 0", fontSize: 20 }}>
              {courseCompleted
                ? "Course completed!"
                : "Keep up the progress!"}
            </h3>

            <p
              style={{
                margin: 0,
                fontSize: 13,
                color: "var(--muted, #777)",
              }}
            >
              {totalLessons === 0
                ? "Belum ada materi yang tersedia."
                : courseCompleted
                  ? "Kamu telah menyelesaikan semua materi course ini."
                  : `${remainingLessons} materi lagi untuk menyelesaikan course.`}
            </p>
          </div>

          <div
            style={{
              minWidth: 75,
              textAlign: "right",
            }}
          >
            <strong
              style={{
                fontSize: 29,
                fontWeight: 800,
                color: "var(--primary, #315fca)",
              }}
            >
              {percentage}%
            </strong>

            <div
              style={{
                fontSize: 11,
                color: "var(--muted, #777)",
              }}
            >
              completed
            </div>
          </div>
        </div>

        <div
          style={{
            width: "100%",
            height: 10,
            borderRadius: 20,
            overflow: "hidden",
            background: "var(--background, #ededed)",
            marginTop: 20,
          }}
        >
          <div
            style={{
              width: `${percentage}%`,
              height: "100%",
              borderRadius: 20,
              background: courseCompleted
                ? "#16a36a"
                : "var(--primary, #315fca)",
              transition: "width 0.35s ease",
            }}
          />
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            marginTop: 13,
            fontSize: 12,
            color: "var(--muted, #777)",
          }}
        >
          <span>
            <CheckCircle2
              size={14}
              style={{
                display: "inline",
                verticalAlign: "middle",
                marginRight: 5,
                color: "#16a36a",
              }}
            />
            {completedCount} completed
          </span>

          <span>{remainingLessons} remaining</span>

          <strong>
            {completedCount} / {totalLessons} lessons
          </strong>
        </div>

        {courseCompleted && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 9,
              marginTop: 18,
              padding: 13,
              borderRadius: 9,
              background: "#eaf8ef",
              color: "#187442",
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <Trophy size={18} />
            Congratulations! Semua lesson telah diselesaikan.
          </div>
        )}
      </section>

      {/* COURSE CONTENT */}
      <div className="lesson-layout">
        <section className="panel lesson-panel">
          <div className="panel-heading">
            <div>
              <h3>Course content</h3>
              <p>
                {sections.length} sections · {totalLessons} lessons
              </p>
            </div>

            <span className="completion-tag">
              {percentage}% complete
            </span>
          </div>

          <div className="course-progress">
            <div
              className="course-progress-fill"
              style={{ width: `${percentage}%` }}
            />
          </div>

          {sections.length === 0 ? (
            <div className="empty-course">
              <BookOpen size={28} />
              <h3>No materials yet</h3>
              <p>Belum ada section yang tersedia.</p>
            </div>
          ) : (
            sections.map((section, index) => {
              const sectionCompleted = section.lessons.filter((lesson) =>
                completedLessonIds.has(lesson.id)
              ).length;

              return (
                <div className="lesson-section" key={section.id}>
                  <div className="lesson-section-title">
                    <b>
                      {String(index + 1).padStart(2, "0")} /{" "}
                      {section.title}
                    </b>

                    <small>
                      {sectionCompleted}/{section.lessons.length} completed
                    </small>
                  </div>

                  {section.description && (
                    <p className="section-description">
                      {section.description}
                    </p>
                  )}

                  {section.lessons.length === 0 ? (
                    <p className="empty-section">
                      Belum ada materi yang dipublikasikan.
                    </p>
                  ) : (
                    section.lessons.map((lesson) => {
                      const isCompleted = completedLessonIds.has(
                        lesson.id
                      );

                      return (
                        <Link
                          href={`/courses/${id}/lessons/${lesson.id}`}
                          className="lesson-row"
                          key={lesson.id}
                        >
                          <span className="lesson-state">
                            {isCompleted ? (
                              <CheckCircle2 size={17} />
                            ) : (
                              getLessonIcon(lesson.content_type)
                            )}
                          </span>

                          <span className="lesson-name">
                            {lesson.title}

                            <small>
                              {lesson.content_type.toUpperCase()}
                              {" · "}
                              {lesson.duration_seconds
                                ? formatDuration(lesson.duration_seconds)
                                : "Self-paced"}
                            </small>
                          </span>

                          {isCompleted ? (
                            <span className="done-label">
                              Completed
                            </span>
                          ) : (
                            <ChevronRight size={16} />
                          )}
                        </Link>
                      );
                    })
                  )}
                </div>
              );
            })
          )}
        </section>

        {/* CONTINUE LEARNING */}
        <aside className="panel next-panel">
          <div className="video-placeholder">
            <div className="video-play">
              {courseCompleted ? (
                <Trophy size={25} />
              ) : (
                <Play size={25} fill="currentColor" />
              )}
            </div>

            <span>
              {courseCompleted
                ? "COURSE COMPLETED"
                : "CONTINUE LEARNING"}
            </span>
          </div>

          <h3>
            {courseCompleted ? "Great work!" : "Keep learning!"}
          </h3>

          <p>
            {totalLessons === 0
              ? "Materi pembelajaran belum tersedia."
              : courseCompleted
                ? "Semua materi dalam course ini sudah kamu selesaikan."
                : `${completedCount} dari ${totalLessons} materi telah diselesaikan.`}
          </p>

          {learningLesson && (
            <Link
              href={`/courses/${id}/lessons/${learningLesson.id}`}
              className="btn btn-primary btn-full"
            >
              {courseCompleted
                ? "Review materials"
                : completedCount > 0
                  ? "Continue learning"
                  : "Start learning"}

              <ChevronRight size={16} />
            </Link>
          )}

          <div className="next-note">
            <CheckCircle2 size={15} />
            Progress tersimpan di akun kamu.
          </div>
        </aside>
      </div>

      {/* QUIZ SECTION */}
      <section
        className="panel lesson-panel"
        style={{ marginTop: 24 }}
      >
        <div className="panel-heading">
          <div>
            <h3>Course quizzes</h3>
            <p>{quizzes.length} quizzes available</p>
          </div>

          <ClipboardList size={22} />
        </div>

        {quizzes.length === 0 ? (
          <div className="empty-course">
            <ClipboardList size={28} />
            <h3>No quizzes available</h3>
            <p>
              Belum ada quiz yang dipublikasikan untuk course ini.
            </p>
          </div>
        ) : (
          quizzes.map((quiz) => (
            <Link
              href={`/courses/${id}/quizzes/${quiz.id}`}
              className="lesson-row"
              key={quiz.id}
            >
              <span className="lesson-state">
                <Award size={18} />
              </span>

              <span className="lesson-name">
                {quiz.title}

                <small>
                  {quiz.time_limit_minutes
                    ? `${quiz.time_limit_minutes} min`
                    : "No time limit"}
                  {" · "}
                  Passing score: {quiz.passing_score}
                  {quiz.max_attempts
                    ? ` · ${quiz.max_attempts} attempts`
                    : " · Unlimited attempts"}
                </small>
              </span>

              <ChevronRight size={16} />
            </Link>
          ))
        )}
      </section>
    </AppShell>
  );
}
