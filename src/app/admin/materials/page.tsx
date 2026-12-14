
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";
import {
  Plus, Trash2, Pencil, BookOpen, Folder,
  Video, FileText, UploadCloud, Eye, EyeOff,
  X, ExternalLink
} from "lucide-react";

type Course = {
  id: string;
  title: string;
};

type Section = {
  id: string;
  course_id: string;
  title: string;
  description: string;
  sort_order: number;
};

type Lesson = {
  id: string;
  section_id: string;
  title: string;
  description: string;
  content_type: string;
  video_url: string | null;
  body: string | null;
  storage_path: string | null;
  duration_seconds: number;
  sort_order: number;
  is_published: boolean;
};

const BUCKET = "qlearn-course-content";

export default function Materials() {
  const router = useRouter();
  const supabase = createClient();

  const [courses, setCourses] = useState<Course[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);

  const [courseId, setCourseId] = useState("");
  const [sectionId, setSectionId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const [sectionTitle, setSectionTitle] = useState("");
  const [sectionDescription, setSectionDescription] = useState("");
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);

  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonDescription, setLessonDescription] = useState("");
  const [lessonType, setLessonType] = useState("video");
  const [lessonBody, setLessonBody] = useState("");
  const [lessonFile, setLessonFile] = useState<File | null>(null);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);

  useEffect(() => {
    async function initialize() {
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

      if (profile?.role !== "admin") {
        router.replace("/dashboard");
        return;
      }

      const { data, error } = await supabase
        .from("courses")
        .select("id, title")
        .order("title");

      if (error) {
        setMessage(error.message);
      } else {
        setCourses(data ?? []);

        if (data?.length) {
          setCourseId(data[0].id);
          await loadSections(data[0].id);
        }
      }

      setLoading(false);
    }

    initialize();
  }, []);

  async function loadSections(id: string) {
    const { data, error } = await supabase
      .from("course_sections")
      .select("*")
      .eq("course_id", id)
      .order("sort_order");

    if (error) {
      setMessage(error.message);
      return;
    }

    const result = data ?? [];
    setSections(result);

    if (result.length) {
      setSectionId(result[0].id);
      await loadLessons(result[0].id);
    } else {
      setSectionId("");
      setLessons([]);
    }
  }

  async function loadLessons(id: string) {
    const { data, error } = await supabase
      .from("lessons")
      .select("*")
      .eq("section_id", id)
      .order("sort_order");

    if (error) {
      setMessage(error.message);
      return;
    }

    setLessons(data ?? []);
  }

  async function changeCourse(id: string) {
    setCourseId(id);
    setSectionId("");
    setSections([]);
    setLessons([]);
    setMessage("");

    await loadSections(id);
  }

  async function changeSection(id: string) {
    setSectionId(id);
    setMessage("");
    await loadLessons(id);
  }

  async function saveSection() {
    if (!courseId || !sectionTitle.trim()) {
      setMessage("Section title wajib diisi.");
      return;
    }

    setSaving(true);

    const payload = {
      title: sectionTitle.trim(),
      description: sectionDescription.trim(),
    };

    const result = editingSectionId
      ? await supabase
          .from("course_sections")
          .update(payload)
          .eq("id", editingSectionId)
      : await supabase
          .from("course_sections")
          .insert({
            ...payload,
            course_id: courseId,
            sort_order: sections.length,
          });

    if (result.error) {
      setMessage(result.error.message);
    } else {
      setMessage("Section berhasil disimpan.");
      setSectionTitle("");
      setSectionDescription("");
      setEditingSectionId(null);
      await loadSections(courseId);
    }

    setSaving(false);
  }

  function editSection(section: Section) {
    setEditingSectionId(section.id);
    setSectionTitle(section.title);
    setSectionDescription(section.description);
  }

  async function deleteSection(section: Section) {
    if (!window.confirm(`Hapus section "${section.title}" beserta semua lesson-nya?`)) {
      return;
    }

    const { data: sectionLessons, error: fetchError } = await supabase
      .from("lessons")
      .select("storage_path")
      .eq("section_id", section.id);

    if (fetchError) {
      setMessage(fetchError.message);
      return;
    }

    const { error } = await supabase
      .from("course_sections")
      .delete()
      .eq("id", section.id);

    if (error) {
      setMessage(error.message);
      return;
    }

    const paths = (sectionLessons ?? [])
      .map((lesson) => lesson.storage_path)
      .filter((path): path is string => Boolean(path));

    if (paths.length) {
      const { error: storageError } = await supabase.storage
        .from(BUCKET)
        .remove(paths);

      if (storageError) {
        setMessage("Section terhapus, tetapi sebagian file Storage gagal dihapus: " + storageError.message);
      }
    }

    setSectionTitle("");
    setSectionDescription("");
    setEditingSectionId(null);
    setMessage("Section berhasil dihapus.");
    await loadSections(courseId);
  }

  function resetLessonForm() {
    setLessonTitle("");
    setLessonDescription("");
    setLessonBody("");
    setLessonFile(null);
    setEditingLessonId(null);
    setLessonType("video");
  }

  function editLesson(lesson: Lesson) {
    setEditingLessonId(lesson.id);
    setLessonTitle(lesson.title);
    setLessonDescription(lesson.description);
    setLessonBody(lesson.body ?? "");
    setLessonType(lesson.content_type);
    setLessonFile(null);
  }

  async function saveLesson() {
    if (!sectionId || !lessonTitle.trim()) {
      setMessage("Pilih section dan isi lesson title.");
      return;
    }

    if (lessonType === "article" && !lessonBody.trim()) {
      setMessage("Isi materi artikel wajib diisi.");
      return;
    }

    if (lessonFile) {
      const valid =
        lessonType === "video"
          ? lessonFile.type.startsWith("video/")
          : lessonType === "pdf"
            ? lessonFile.type === "application/pdf"
            : false;

      if (!valid) {
        setMessage(
          lessonType === "video"
            ? "File harus berupa video."
            : "File harus berupa PDF."
        );
        return;
      }

      if (lessonFile.size > 100 * 1024 * 1024) {
        setMessage("Ukuran file maksimal 100 MB.");
        return;
      }
    }

    setSaving(true);
    setMessage("");

    let uploadedPath: string | null = null;

    const existingLesson = lessons.find(
      (lesson) => lesson.id === editingLessonId
    );

    if (lessonFile) {
      const extension = lessonFile.name.split(".").pop() || "file";
      const filename = `${crypto.randomUUID()}.${extension}`;

      uploadedPath = `${courseId}/${sectionId}/${filename}`;

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(uploadedPath, lessonFile, {
          contentType: lessonFile.type,
          upsert: false,
        });

      if (uploadError) {
        setMessage(uploadError.message);
        setSaving(false);
        return;
      }
    }

    const payload = {
      title: lessonTitle.trim(),
      description: lessonDescription.trim(),
      content_type: lessonType,
      body: lessonType === "article" ? lessonBody : null,
      video_url: null,
      storage_path:
        uploadedPath ?? existingLesson?.storage_path ?? null,
      updated_at: new Date().toISOString(),
    };

    const result = editingLessonId
      ? await supabase
          .from("lessons")
          .update(payload)
          .eq("id", editingLessonId)
      : await supabase
          .from("lessons")
          .insert({
            ...payload,
            section_id: sectionId,
            duration_seconds: 0,
            sort_order: lessons.length,
            is_published: false,
          });

    if (result.error) {
      if (uploadedPath) {
        await supabase.storage.from(BUCKET).remove([uploadedPath]);
      }

      setMessage(result.error.message);
    } else {
      if (uploadedPath && existingLesson?.storage_path) {
        const { error: oldFileError } = await supabase.storage
          .from(BUCKET)
          .remove([existingLesson.storage_path]);

        if (oldFileError) {
          setMessage("Materi tersimpan, tetapi file lama gagal dihapus: " + oldFileError.message);
        }
      }

      setMessage("Lesson berhasil disimpan.");
      resetLessonForm();
      await loadLessons(sectionId);
    }

    setSaving(false);
  }

  async function deleteLesson(lesson: Lesson) {
    if (!window.confirm(`Hapus lesson "${lesson.title}"?`)) return;

    const { error } = await supabase
      .from("lessons")
      .delete()
      .eq("id", lesson.id);

    if (error) {
      setMessage(error.message);
      return;
    }

    if (lesson.storage_path) {
      const { error: storageError } = await supabase.storage
        .from(BUCKET)
        .remove([lesson.storage_path]);

      if (storageError) {
        setMessage("Lesson terhapus, tetapi file Storage gagal dihapus: " + storageError.message);
      }
    }

    setMessage("Lesson berhasil dihapus.");
    await loadLessons(sectionId);
  }

  async function togglePublish(lesson: Lesson) {
    const { error } = await supabase
      .from("lessons")
      .update({
        is_published: !lesson.is_published,
        updated_at: new Date().toISOString(),
      })
      .eq("id", lesson.id);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage(
        lesson.is_published
          ? "Lesson dipindahkan ke draft."
          : "Lesson berhasil dipublikasikan."
      );

      await loadLessons(sectionId);
    }
  }

  async function openLessonFile(lesson: Lesson) {
    if (!lesson.storage_path) return;

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(lesson.storage_path, 60 * 10);

    if (error) {
      setMessage(error.message);
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <AppShell
      title="Manage materials"
      subtitle="Organize course sections and learning materials."
      role="admin"
    >
      <div className="materials-manager">
        {message && (
          <div className="material-message">
            {message}
            <button onClick={() => setMessage("")}>
              <X size={15} />
            </button>
          </div>
        )}

        {loading ? (
          <div className="panel">Loading materials...</div>
        ) : (
          <>
            <section className="panel material-selector">
              <label className="field-label">
                Select course
                <select
                  value={courseId}
                  onChange={(e) => changeCourse(e.target.value)}
                >
                  {courses.length === 0 && (
                    <option value="">No courses available</option>
                  )}

                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </select>
              </label>
            </section>

            <div className="materials-layout">
              <section className="panel section-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Course sections</h3>
                    <p>Organize lessons into chapters.</p>
                  </div>
                  <Folder size={20} />
                </div>

                <label className="field-label">
                  Section title
                  <input
                    value={sectionTitle}
                    onChange={(e) => setSectionTitle(e.target.value)}
                    placeholder="e.g. Introduction"
                  />
                </label>

                <label className="field-label">
                  Description
                  <textarea
                    value={sectionDescription}
                    onChange={(e) => setSectionDescription(e.target.value)}
                    placeholder="Section description..."
                    rows={2}
                  />
                </label>

                <div className="section-form-actions">
                  <button
                    className="btn btn-primary"
                    disabled={saving || !courseId}
                    onClick={saveSection}
                  >
                    <Plus size={15} />
                    {saving ? "Saving..." : editingSectionId ? "Update section" : "Add section"}
                  </button>

                  {editingSectionId && (
                    <button
                      className="btn btn-secondary"
                      onClick={() => {
                        setEditingSectionId(null);
                        setSectionTitle("");
                        setSectionDescription("");
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>

                <div className="section-list">
                  {sections.map((section) => (
                    <div
                      key={section.id}
                      className={`section-item ${sectionId === section.id ? "selected" : ""}`}
                    >
                      <button
                        className="section-select"
                        onClick={() => changeSection(section.id)}
                      >
                        <Folder size={17} />
                        <span>{section.title}</span>
                      </button>

                      <button
                        className="icon-button"
                        onClick={() => editSection(section)}
                        aria-label="Edit section"
                      >
                        <Pencil size={15} />
                      </button>

                      <button
                        className="icon-button delete-button"
                        onClick={() => deleteSection(section)}
                        aria-label="Delete section"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}

                  {sections.length === 0 && (
                    <p className="muted">No sections yet.</p>
                  )}
                </div>
              </section>

              <section className="panel lesson-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Learning materials</h3>
                    <p>Add videos, PDF documents, or article lessons.</p>
                  </div>
                  <BookOpen size={20} />
                </div>

                {sectionId ? (
                  <>
                    <div className="lesson-form">
                      <h4>
                        {editingLessonId ? "Edit lesson" : "Add new lesson"}
                      </h4>

                      <label className="field-label">
                        Lesson title
                        <input
                          value={lessonTitle}
                          onChange={(e) => setLessonTitle(e.target.value)}
                          placeholder="e.g. Introduction to Cartography"
                        />
                      </label>

                      <label className="field-label">
                        Description
                        <textarea
                          value={lessonDescription}
                          onChange={(e) => setLessonDescription(e.target.value)}
                          placeholder="What will students learn?"
                          rows={2}
                        />
                      </label>

                      <label className="field-label">
                        Content type
                        <select
                          value={lessonType}
                          onChange={(e) => {
                            setLessonType(e.target.value);
                            setLessonFile(null);
                          }}
                        >
                          <option value="video">Video</option>
                          <option value="pdf">PDF document</option>
                          <option value="article">Article / Text lesson</option>
                        </select>
                      </label>

                      {lessonType === "article" ? (
                        <label className="field-label">
                          Lesson content
                          <textarea
                            value={lessonBody}
                            onChange={(e) => setLessonBody(e.target.value)}
                            placeholder="Write your lesson content here..."
                            rows={7}
                          />
                        </label>
                      ) : (
                        <label className="field-label">
                          Upload {lessonType === "video" ? "video" : "PDF"}
                          <div className="material-upload">
                            <UploadCloud size={24} />
                            <b>
                              {lessonFile
                                ? lessonFile.name
                                : "Choose a file to upload"}
                            </b>
                            <small>
                              {lessonType === "video"
                                ? "Video files · Maximum 100 MB"
                                : "PDF files · Maximum 100 MB"}
                            </small>
                            <input
                              type="file"
                              accept={
                                lessonType === "video"
                                  ? "video/*"
                                  : "application/pdf"
                              }
                              onChange={(e) =>
                                setLessonFile(e.target.files?.[0] ?? null)
                              }
                            />
                          </div>
                        </label>
                      )}

                      <div className="lesson-form-actions">
                        <button
                          className="btn btn-primary"
                          disabled={saving}
                          onClick={saveLesson}
                        >
                          <Plus size={15} />
                          {saving
                            ? "Saving..."
                            : editingLessonId
                              ? "Update lesson"
                              : "Save lesson as draft"}
                        </button>

                        {editingLessonId && (
                          <button
                            className="btn btn-secondary"
                            onClick={resetLessonForm}
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="lesson-list-heading">
                      <h4>Lessons in this section</h4>
                      <span>{lessons.length} lessons</span>
                    </div>

                    <div className="lesson-list">
                      {lessons.map((lesson) => (
                        <article className="lesson-item" key={lesson.id}>
                          <div className="lesson-type-icon">
                            {lesson.content_type === "video" ? (
                              <Video size={20} />
                            ) : lesson.content_type === "pdf" ? (
                              <FileText size={20} />
                            ) : (
                              <BookOpen size={20} />
                            )}
                          </div>

                          <div className="lesson-info">
                            <b>{lesson.title}</b>
                            <small>
                              {lesson.content_type.toUpperCase()} ·{" "}
                              {lesson.is_published ? "Published" : "Draft"}
                            </small>
                          </div>

                          {lesson.storage_path && (
                            <button
                              className="icon-button"
                              onClick={() => openLessonFile(lesson)}
                              title="Open file"
                            >
                              <ExternalLink size={16} />
                            </button>
                          )}

                          <button
                            className="icon-button"
                            onClick={() => editLesson(lesson)}
                            title="Edit lesson"
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            className="icon-button"
                            onClick={() => togglePublish(lesson)}
                            title="Toggle publish"
                          >
                            {lesson.is_published ? (
                              <EyeOff size={16} />
                            ) : (
                              <Eye size={16} />
                            )}
                          </button>

                          <button
                            className="icon-button delete-button"
                            onClick={() => deleteLesson(lesson)}
                            title="Delete lesson"
                          >
                            <Trash2 size={16} />
                          </button>
                        </article>
                      ))}

                      {lessons.length === 0 && (
                        <p className="muted">
                          No lessons in this section yet.
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="empty-materials">
                    <Folder size={32} />
                    <h3>Select or create a section</h3>
                    <p>Choose a section to start adding lessons.</p>
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
