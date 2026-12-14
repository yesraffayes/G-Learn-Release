
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  Play,
  BookOpen,
  AlertCircle,
  CheckCircle2,
  GraduationCap,
  Loader2,
} from "lucide-react";

type Course = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
};

export default function Courses() {
  const router = useRouter();

  const [courses, setCourses] = useState<Course[]>([]);
  const [enrolledIds, setEnrolledIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadCourses() {
      const supabase = createClient();

      if (!supabase) {
        router.replace("/login");
        return;
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profile?.role !== "student") {
        router.replace("/admin");
        return;
      }

      const { data: courseData, error: courseError } = await supabase
        .from("courses")
        .select("id, title, description, category")
        .eq("is_published", true)
        .order("created_at", { ascending: false });

      if (courseError) {
        setMessage(courseError.message);
        setLoading(false);
        return;
      }

      const { data: enrollmentData, error: enrollmentError } =
        await supabase
          .from("course_enrollments")
          .select("course_id")
          .eq("student_id", user.id);

      if (enrollmentError) {
        setMessage(enrollmentError.message);
        setLoading(false);
        return;
      }

      setCourses(courseData ?? []);
      setEnrolledIds(
        (enrollmentData ?? []).map((item) => item.course_id)
      );

      setLoading(false);
    }

    loadCourses();
  }, [router]);

  async function enrollCourse(courseId: string) {
    const supabase = createClient();

    if (!supabase) {
      setMessage("Supabase belum dikonfigurasi.");
      return;
    }

    setEnrolling(courseId);
    setMessage("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace("/login");
      return;
    }

    const { error } = await supabase
      .from("course_enrollments")
      .insert({
        course_id: courseId,
        student_id: user.id,
      });

    if (error) {
      if (error.code === "23505") {
        setMessage("Kamu sudah terdaftar di course ini.");
        setEnrolledIds((old) => [...old, courseId]);
      } else {
        setMessage(error.message);
      }
    } else {
      setEnrolledIds((old) => [...old, courseId]);
      setMessage("Berhasil bergabung dengan course!");
    }

    setEnrolling(null);
  }

  return (
    <AppShell
      title="Course Catalog"
      subtitle="Temukan course dan mulai perjalanan belajarmu."
    >
      <div className="toolbar">
        <div>
          <h2>Explore courses</h2>
          <p>Pilih course yang ingin kamu pelajari.</p>
        </div>
      </div>

      {message && (
        <div className="form-success" style={{ marginBottom: 20 }}>
          <AlertCircle size={16} />
          <span>{message}</span>
        </div>
      )}

      {loading ? (
        <div className="empty-state">
          <Loader2 size={26} className="animate-spin" />
          <p>Loading courses...</p>
        </div>
      ) : courses.length > 0 ? (
        <div className="course-grid course-grid-large">
          {courses.map((course) => {
            const enrolled = enrolledIds.includes(course.id);
            const isEnrolling = enrolling === course.id;

            return (
              <article className="course-card" key={course.id}>
                <div className="course-art blue large-art">
                  <span>◈</span>
                  <small>{course.category || "General"}</small>
                </div>

                <div className="course-body">
                  <div className="course-kicker">
                    {enrolled ? "ENROLLED COURSE" : "AVAILABLE COURSE"}
                  </div>

                  <h3>{course.title}</h3>

                  <p>
                    <BookOpen size={14} />
                    {course.description || "Belum ada deskripsi."}
                  </p>

                  <div className="course-foot">
                    <small>
                      {enrolled ? (
                        <span style={{ color: "#16a36a" }}>
                          <CheckCircle2
                            size={13}
                            style={{
                              display: "inline",
                              verticalAlign: "middle",
                            }}
                          />{" "}
                          Enrolled
                        </span>
                      ) : (
                        "Available to join"
                      )}
                    </small>

                    {enrolled ? (
                      <Link
                        href={`/courses/${course.id}`}
                        className="btn btn-primary btn-small"
                      >
                        <Play size={14} />
                        Continue
                      </Link>
                    ) : (
                      <button
                        className="btn btn-primary btn-small"
                        disabled={isEnrolling}
                        onClick={() => enrollCourse(course.id)}
                      >
                        {isEnrolling ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <GraduationCap size={15} />
                        )}
                        {isEnrolling ? "Joining..." : "Enroll"}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-state">
          <BookOpen size={26} />
          <h3>No courses available</h3>
          <p>Belum ada course yang dipublikasikan oleh admin.</p>
        </div>
      )}
    </AppShell>
  );
}
