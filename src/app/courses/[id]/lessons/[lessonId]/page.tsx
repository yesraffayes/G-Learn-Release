
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  FileText,
  Video,
  BookOpen,
  Loader2,
  AlertCircle,
  ExternalLink,
  Download,
} from "lucide-react";

type Lesson = {
  id: string;
  section_id: string;
  title: string;
  description: string | null;
  content_type: string;
  video_url: string | null;
  body: string | null;
  storage_path: string | null;
  duration_seconds: number | null;
};

type Course = {
  id: string;
  title: string;
};

function getErrorMessage(err: any) {
  if (!err) return "Unknown error";

  if (typeof err === "string") return err;

  const parts = [
    err.message,
    err.details,
    err.hint,
    err.code ? `Code: ${err.code}` : null,
  ].filter(Boolean);

  return parts.length > 0
    ? parts.join(" | ")
    : JSON.stringify(err);
}

export default function LessonViewer() {
  const params = useParams<{ id: string; lessonId: string }>();
  const router = useRouter();

  const courseId = params.id;
  const lessonId = params.lessonId;

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [fileUrl, setFileUrl] = useState("");
  const [completed, setCompleted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadLesson() {
      const supabase = createClient();

      if (!supabase) {
        setError("Supabase belum dikonfigurasi. Periksa file .env.local.");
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

        // 2. Student role
        const { data: profile, error: profileError } =
          await supabase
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
        const { data: courseData, error: courseError } =
          await supabase
            .from("courses")
            .select("id, title")
            .eq("id", courseId)
            .eq("is_published", true)
            .maybeSingle();

        if (courseError) throw courseError;

        if (!courseData) {
          throw new Error("Course tidak ditemukan atau belum dipublikasikan.");
        }

        // 5. Lesson
        const { data: lessonData, error: lessonError } =
          await supabase
            .from("lessons")
            .select(
              "id, section_id, title, description, content_type, video_url, body, storage_path, duration_seconds"
            )
            .eq("id", lessonId)
            .eq("is_published", true)
            .maybeSingle();

        if (lessonError) throw lessonError;

        if (!lessonData) {
          throw new Error(
            "Lesson tidak ditemukan atau belum dipublikasikan."
          );
        }

        // 6. Verify lesson belongs to this course
        const { data: sectionData, error: sectionError } =
          await supabase
            .from("course_sections")
            .select("id")
            .eq("id", lessonData.section_id)
            .eq("course_id", courseId)
            .maybeSingle();

        if (sectionError) throw sectionError;

        if (!sectionData) {
          throw new Error(
            "Lesson ini tidak termasuk dalam course yang sedang dibuka."
          );
        }

        // 7. Existing progress
        const { data: progressData, error: progressError } =
          await supabase
            .from("lesson_progress")
            .select("is_completed")
            .eq("lesson_id", lessonId)
            .eq("student_id", user.id)
            .maybeSingle();

        if (progressError) throw progressError;

        // 8. Private storage signed URL
        let signedUrl = "";

        if (lessonData.storage_path) {
          const { data: signedData, error: signedError } =
            await supabase.storage
              .from("qlearn-course-content")
              .createSignedUrl(lessonData.storage_path, 3600);

          if (signedError) {
            throw new Error(
              `Gagal membuat signed URL (${lessonData.storage_path}): ${getErrorMessage(signedError)}`
            );
          }

          if (!signedData?.signedUrl) {
            throw new Error("Supabase tidak mengembalikan signed URL.");
          }

          signedUrl = signedData.signedUrl;
        }

        if (!active) return;

        setCourse(courseData);
        setLesson(lessonData as Lesson);
        setCompleted(progressData?.is_completed ?? false);
        setFileUrl(signedUrl);
      } catch (err) {
        console.error("Lesson viewer error:", err);

        if (active) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadLesson();

    return () => {
      active = false;
    };
  }, [courseId, lessonId, router]);

  async function toggleComplete() {
    const supabase = createClient();

    if (!supabase || !lesson || saving) return;

    setSaving(true);
    setError("");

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

      const { data: existing, error: selectError } =
        await supabase
          .from("lesson_progress")
          .select("id")
          .eq("lesson_id", lesson.id)
          .eq("student_id", user.id)
          .maybeSingle();

      if (selectError) throw selectError;

      if (existing) {
        const { error: updateError } = await supabase
          .from("lesson_progress")
          .update({
            is_completed: !completed,
            completed_at: completed
              ? null
              : new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id);

        if (updateError) throw updateError;
      } else if (!completed) {
        const { error: insertError } = await supabase
          .from("lesson_progress")
          .insert({
            lesson_id: lesson.id,
            student_id: user.id,
            is_completed: true,
            completed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });

        if (insertError) throw insertError;
      }

      setCompleted(!completed);
    } catch (err) {
      console.error("Progress update error:", err);
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function renderContent() {
    if (!lesson) return null;

    // VIDEO
    if (lesson.content_type === "video") {
      const videoSource = fileUrl || lesson.video_url;

      if (!videoSource) {
        return (
          <div className="lesson-empty">
            Video belum tersedia.
          </div>
        );
      }

      return (
        <video
          className="lesson-video"
          controls
          preload="metadata"
          src={videoSource}
        >
          Browser kamu tidak mendukung pemutar video.
        </video>
      );
    }

    // PDF
    if (lesson.content_type === "pdf") {
      if (!fileUrl) {
        return (
          <div className="lesson-empty">
            PDF belum tersedia.
          </div>
        );
      }

      return (
        <div className="lesson-pdf-wrapper">
          <div className="lesson-pdf-toolbar">
            <span>
              <FileText size={17} />
              PDF Document
            </span>

            <a
              href={fileUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open in new tab
              <ExternalLink size={15} />
            </a>
          </div>

          <iframe
            src={fileUrl}
            title={lesson.title}
            className="lesson-pdf"
          />
        </div>
      );
    }

    // ARTICLE / TEXT
    if (
      lesson.content_type === "article" ||
      lesson.content_type === "text"
    ) {
      return (
        <article className="lesson-text">
          {lesson.body ? (
            <div className="lesson-body">
              {lesson.body}
            </div>
          ) : (
            <div className="lesson-empty">
              Konten artikel belum tersedia.
            </div>
          )}
        </article>
      );
    }

    // GENERAL FILE
    if (lesson.content_type === "file") {
      if (!fileUrl) {
        return (
          <div className="lesson-empty">
            File belum tersedia.
          </div>
        );
      }

      return (
        <div className="lesson-file-content">
          <FileText size={42} />

          <h3>{lesson.title}</h3>

          <p>
            File materi tersedia untuk dibuka atau diunduh.
          </p>

          <div className="lesson-file-actions">
            <a
              href={fileUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary"
            >
              <ExternalLink size={17} />
              Open file
            </a>

            <a
              href={fileUrl}
              download
              className="btn btn-primary"
            >
              <Download size={17} />
              Download file
            </a>
          </div>
        </div>
      );
    }

    return (
      <div className="lesson-empty">
        Tipe materi tidak dikenali: {lesson.content_type}
      </div>
    );
  }

  if (loading) {
    return (
      <AppShell title="Lesson Viewer">
        <div className="course-loading">
          <Loader2 size={28} className="animate-spin" />
          <p>Memuat materi...</p>
        </div>
      </AppShell>
    );
  }

  if (error && !lesson) {
    return (
      <AppShell title="Lesson Viewer">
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

  if (!lesson || !course) return null;

  return (
    <AppShell
      title={course.title}
      subtitle="Learning materials"
    >
      <div className="lesson-viewer">
        <Link
          href={`/courses/${courseId}`}
          className="back-to-course"
        >
          <ArrowLeft size={17} />
          Back to course
        </Link>

        <div className="lesson-viewer-header">
          <div>
            <span className="eyebrow">
              {lesson.content_type.toUpperCase()} LESSON
            </span>

            <h2>{lesson.title}</h2>

            {lesson.description && (
              <p>{lesson.description}</p>
            )}
          </div>

          <div className="lesson-type-icon">
            {lesson.content_type === "video" ? (
              <Video size={25} />
            ) : lesson.content_type === "pdf" ||
              lesson.content_type === "file" ? (
              <FileText size={25} />
            ) : (
              <BookOpen size={25} />
            )}
          </div>
        </div>

        <section className="panel lesson-content-panel">
          {renderContent()}
        </section>

        {error && (
          <div className="lesson-save-error">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        <section className="panel lesson-completion-panel">
          <div className="completion-info">
            {completed ? (
              <CheckCircle2 size={24} />
            ) : (
              <Circle size={24} />
            )}

            <div>
              <strong>
                {completed
                  ? "Lesson completed"
                  : "Mark this lesson as complete"}
              </strong>

              <p>
                {completed
                  ? "Progress kamu sudah tersimpan."
                  : "Tandai selesai setelah kamu mempelajari materi ini."}
              </p>
            </div>
          </div>

          <button
            className={`btn ${completed ? "btn-secondary" : "btn-primary"}`}
            onClick={toggleComplete}
            disabled={saving}
          >
            {saving ? (
              <Loader2 size={17} className="animate-spin" />
            ) : completed ? (
              "Undo completion"
            ) : (
              "Mark as complete"
            )}
          </button>
        </section>
      </div>
    </AppShell>
  );
}
