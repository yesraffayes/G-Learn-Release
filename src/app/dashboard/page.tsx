
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  BookOpen,
  CheckCircle2,
  Clock3,
  ArrowRight,
  Play,
  GraduationCap,
  Loader2,
  AlertCircle,
} from "lucide-react";

type Course = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  lessons: {
    id: string;
    title: string;
    duration_seconds: number | null;
  }[];
  completed: number;
  total: number;
  nextLessonId: string | null;
  nextLessonTitle: string | null;
};

type Progress = {
  lesson_id: string;
  is_completed: boolean;
};

export default function Dashboard() {
  const router = useRouter();

  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      const supabase = createClient();

      if (!supabase) {
        setError("Supabase belum dikonfigurasi.");
        setLoading(false);
        return;
      }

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

        // 2. Check role
        const { data: profile, error: profileError } =
          await supabase
            .from("profiles")
            .select("role, full_name")
            .eq("id", user.id)
            .maybeSingle();

        if (profileError) throw profileError;

        if (!profile || profile.role !== "student") {
          router.replace("/admin");
          return;
        }

        // 3. Get enrollments
        const { data: enrollments, error: enrollmentError } =
          await supabase
            .from("course_enrollments")
            .select("course_id")
            .eq("student_id", user.id);

        if (enrollmentError) throw enrollmentError;

        const courseIds = (enrollments || []).map(
          (item) => item.course_id
        );

        if (courseIds.length === 0) {
          if (active) setCourses([]);
          return;
        }

        // 4. Get enrolled courses
        const { data: courseData, error: courseError } =
          await supabase
            .from("courses")
            .select("id, title, description, category")
            .in("id", courseIds)
            .eq("is_published", true)
            .order("created_at", { ascending: false });

        if (courseError) throw courseError;

        // 5. Get sections
        const { data: sectionData, error: sectionError } =
          await supabase
            .from("course_sections")
            .select("id, course_id")
            .in("course_id", courseIds);

        if (sectionError) throw sectionError;

        const sectionIds = (sectionData || []).map(
          (section) => section.id
        );

        // 6. Get published lessons
        let lessonData: {
          id: string;
          section_id: string;
          title: string;
          duration_seconds: number | null;
          sort_order: number;
        }[] = [];

        if (sectionIds.length > 0) {
          const { data, error: lessonError } = await supabase
            .from("lessons")
            .select(
              "id, section_id, title, duration_seconds, sort_order"
            )
            .in("section_id", sectionIds)
            .eq("is_published", true)
            .order("sort_order", { ascending: true });

          if (lessonError) throw lessonError;

          lessonData = data || [];
        }

        // 7. Get progress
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

        // 8. Build course dashboard data
        const dashboardCourses: Course[] = (courseData || []).map(
          (course) => {
            const courseSectionIds = (sectionData || [])
              .filter((section) => section.course_id === course.id)
              .map((section) => section.id);

            const courseLessons = lessonData.filter((lesson) =>
              courseSectionIds.includes(lesson.section_id)
            );

            const completedIds = progressData
              .filter((item) => item.is_completed)
              .map((item) => item.lesson_id);

            const completedLessons = courseLessons.filter((lesson) =>
              completedIds.includes(lesson.id)
            );

            const nextLesson = courseLessons.find(
              (lesson) => !completedIds.includes(lesson.id)
            );

            return {
              ...course,
              lessons: courseLessons,
              completed: completedLessons.length,
              total: courseLessons.length,
              nextLessonId:
                nextLesson?.id || courseLessons[0]?.id || null,
              nextLessonTitle:
                nextLesson?.title || courseLessons[0]?.title || null,
            };
          }
        );

        if (active) {
          setCourses(dashboardCourses);
        }
      } catch (err) {
        console.error("Dashboard error:", err);

        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat dashboard."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDashboard();

    return () => {
      active = false;
    };
  }, [router]);

  const totalCourses = courses.length;

  const totalLessons = courses.reduce(
    (sum, course) => sum + course.total,
    0
  );

  const completedLessons = courses.reduce(
    (sum, course) => sum + course.completed,
    0
  );

  const overallProgress =
    totalLessons > 0
      ? Math.round((completedLessons / totalLessons) * 100)
      : 0;

  if (loading) {
    return (
      <AppShell title="Dashboard" subtitle="Your learning overview">
        <div className="course-loading">
          <Loader2 size={28} className="animate-spin" />
          <p>Loading your dashboard...</p>
        </div>
      </AppShell>
    );
  }

  if (error) {
    return (
      <AppShell title="Dashboard">
        <div className="course-error">
          <AlertCircle size={24} />
          <p>{error}</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Dashboard"
      subtitle="Track your learning journey and progress."
    >
      <div className="dashboard-welcome">
        <div>
          <span className="eyebrow">LEARNING SPACE</span>
          <h2>Welcome back!</h2>
          <p>Keep learning, one lesson at a time.</p>
        </div>

        <div className="dashboard-welcome-icon">
          <GraduationCap size={42} />
        </div>
      </div>

      <div className="dashboard-stats">
        <div className="dashboard-stat-card">
          <div className="dashboard-stat-icon blue">
            <BookOpen size={21} />
          </div>
          <div>
            <span>Enrolled Courses</span>
            <strong>{totalCourses}</strong>
          </div>
        </div>

        <div className="dashboard-stat-card">
          <div className="dashboard-stat-icon green">
            <CheckCircle2 size={21} />
          </div>
          <div>
            <span>Completed Lessons</span>
            <strong>{completedLessons}</strong>
          </div>
        </div>

        <div className="dashboard-stat-card">
          <div className="dashboard-stat-icon purple">
            <GraduationCap size={21} />
          </div>
          <div>
            <span>Overall Progress</span>
            <strong>{overallProgress}%</strong>
          </div>
        </div>

        <div className="dashboard-stat-card">
          <div className="dashboard-stat-icon orange">
            <Clock3 size={21} />
          </div>
          <div>
            <span>Total Lessons</span>
            <strong>{totalLessons}</strong>
          </div>
        </div>
      </div>

      <section className="dashboard-courses-section">
        <div className="dashboard-section-heading">
          <div>
            <h3>My Learning</h3>
            <p>Continue where you left off.</p>
          </div>

          <Link href="/courses" className="dashboard-view-all">
            Explore courses <ArrowRight size={16} />
          </Link>
        </div>

        {courses.length === 0 ? (
          <div className="dashboard-empty">
            <BookOpen size={38} />
            <h3>No courses yet</h3>
            <p>
              Kamu belum mengikuti course apa pun.
              Mulai enrollment untuk melihat materi di sini.
            </p>
            <Link href="/courses" className="btn btn-primary">
              Explore courses
            </Link>
          </div>
        ) : (
          <div className="dashboard-course-grid">
            {courses.map((course) => {
              const percentage =
                course.total > 0
                  ? Math.round(
                      (course.completed / course.total) * 100
                    )
                  : 0;

              return (
                <article
                  className="dashboard-course-card"
                  key={course.id}
                >
                  <div className="dashboard-course-top">
                    <div className="dashboard-course-icon">
                      <BookOpen size={25} />
                    </div>

                    <span className="dashboard-category">
                      {course.category || "General"}
                    </span>
                  </div>

                  <h3>{course.title}</h3>

                  <p className="dashboard-course-description">
                    {course.description ||
                      "Explore the learning materials in this course."}
                  </p>

                  <div className="dashboard-course-progress">
                    <div className="dashboard-progress-label">
                      <span>Progress</span>
                      <strong>{percentage}%</strong>
                    </div>

                    <div className="course-progress">
                      <div
                        className="course-progress-fill"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>

                  <div className="dashboard-course-meta">
                    <span>
                      <CheckCircle2 size={15} />
                      {course.completed}/{course.total} lessons
                    </span>
                  </div>

                  {course.nextLessonId ? (
                    <Link
                      href={`/courses/${course.id}/lessons/${course.nextLessonId}`}
                      className="btn btn-primary btn-full"
                    >
                      <Play size={15} fill="currentColor" />
                      {percentage === 100
                        ? "Review course"
                        : "Continue learning"}
                      <ArrowRight size={16} />
                    </Link>
                  ) : (
                    <Link
                      href={`/courses/${course.id}`}
                      className="btn btn-secondary btn-full"
                    >
                      View course
                      <ArrowRight size={16} />
                    </Link>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </AppShell>
  );
}
