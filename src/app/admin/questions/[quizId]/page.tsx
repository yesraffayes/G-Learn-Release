
"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  Save,
  X,
  ListChecks,
  CircleCheck,
  Loader2,
} from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/client";

type QuestionType = "multiple_choice" | "true_false";

type Question = {
  id: string;
  quiz_id: string;
  question_text: string;
  question_type: QuestionType;
  options: string[];
  points: number;
  sort_order: number;
};

type AnswerKey = {
  question_id: string;
  correct_option_index: number;
  explanation: string;
};

const DEFAULT_OPTIONS = ["", "", "", ""];

export default function QuestionManagementPage() {
  const params = useParams();
  const router = useRouter();
  const quizId = params.quizId as string;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [quiz, setQuiz] = useState<any>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answerKeys, setAnswerKeys] = useState<Record<string, AnswerKey>>({});

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [questionText, setQuestionText] = useState("");
  const [questionType, setQuestionType] =
    useState<QuestionType>("multiple_choice");
  const [options, setOptions] = useState<string[]>(DEFAULT_OPTIONS);
  const [correctAnswer, setCorrectAnswer] = useState(0);
  const [points, setPoints] = useState("1");
  const [explanation, setExplanation] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const supabase = createClient();

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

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

    const { data: quizData, error: quizError } = await supabase
      .from("quizzes")
      .select("id, title, description, course_id")
      .eq("id", quizId)
      .single();

    if (quizError || !quizData) {
      setError("Quiz tidak ditemukan atau tidak dapat diakses.");
      setLoading(false);
      return;
    }

    setQuiz(quizData);

    const { data: questionData, error: questionError } = await supabase
      .from("quiz_questions")
      .select("*")
      .eq("quiz_id", quizId)
      .order("sort_order", { ascending: true });

    if (questionError) {
      setError(questionError.message);
      setLoading(false);
      return;
    }

    const loadedQuestions = (questionData || []) as Question[];
    setQuestions(loadedQuestions);

    if (loadedQuestions.length > 0) {
      const ids = loadedQuestions.map((question) => question.id);

      const { data: keys, error: keyError } = await supabase
        .from("quiz_answer_keys")
        .select("*")
        .in("question_id", ids);

      if (keyError) {
        setError("Gagal memuat kunci jawaban: " + keyError.message);
        setLoading(false);
        return;
      }

      const keyMap: Record<string, AnswerKey> = {};

      (keys || []).forEach((key: AnswerKey) => {
        keyMap[key.question_id] = key;
      });

      setAnswerKeys(keyMap);
    } else {
      setAnswerKeys({});
    }

    setLoading(false);
  }, [quizId, router, supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function resetForm() {
    setEditingId(null);
    setQuestionText("");
    setQuestionType("multiple_choice");
    setOptions(DEFAULT_OPTIONS);
    setCorrectAnswer(0);
    setPoints("1");
    setExplanation("");
    setError("");
    setShowForm(false);
  }

  function openCreateForm() {
    resetForm();
    setShowForm(true);
  }

  function openEditForm(question: Question) {
    const key = answerKeys[question.id];

    setEditingId(question.id);
    setQuestionText(question.question_text);
    setQuestionType(question.question_type);
    setOptions(
      question.question_type === "true_false"
        ? ["Benar", "Salah"]
        : [...question.options]
    );
    setCorrectAnswer(key?.correct_option_index ?? 0);
    setPoints(String(question.points));
    setExplanation(key?.explanation || "");
    setError("");
    setSuccess("");
    setShowForm(true);

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function changeQuestionType(type: QuestionType) {
    setQuestionType(type);
    setCorrectAnswer(0);

    if (type === "true_false") {
      setOptions(["Benar", "Salah"]);
    } else {
      setOptions(DEFAULT_OPTIONS);
    }
  }

  function updateOption(index: number, value: string) {
    setOptions((current) =>
      current.map((option, i) => (i === index ? value : option))
    );
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setSuccess("");

    const trimmedQuestion = questionText.trim();
    const numericPoints = Number(points);

    if (!trimmedQuestion) {
      setError("Pertanyaan wajib diisi.");
      return;
    }

    if (!Number.isFinite(numericPoints) || numericPoints <= 0) {
      setError("Poin harus lebih besar dari 0.");
      return;
    }

    const finalOptions =
      questionType === "true_false"
        ? ["Benar", "Salah"]
        : options.map((option) => option.trim());

    if (
      questionType === "multiple_choice" &&
      (finalOptions.length !== 4 || finalOptions.some((option) => !option))
    ) {
      setError("Lengkapi semua 4 pilihan jawaban.");
      return;
    }

    if (
      correctAnswer < 0 ||
      correctAnswer >= finalOptions.length
    ) {
      setError("Pilih jawaban yang benar.");
      return;
    }

    setSaving(true);

    const questionPayload = {
      quiz_id: quizId,
      question_text: trimmedQuestion,
      question_type: questionType,
      options: finalOptions,
      points: numericPoints,
      sort_order: editingId
        ? questions.find((q) => q.id === editingId)?.sort_order ?? 0
        : questions.length + 1,
    };

    let questionId = editingId;

    if (editingId) {
      const { error: updateError } = await supabase
        .from("quiz_questions")
        .update(questionPayload)
        .eq("id", editingId)
        .eq("quiz_id", quizId);

      if (updateError) {
        setError("Gagal memperbarui pertanyaan: " + updateError.message);
        setSaving(false);
        return;
      }
    } else {
      const { data, error: insertError } = await supabase
        .from("quiz_questions")
        .insert(questionPayload)
        .select("id")
        .single();

      if (insertError || !data) {
        setError(
          "Gagal menambahkan pertanyaan: " +
            (insertError?.message || "ID pertanyaan tidak ditemukan.")
        );
        setSaving(false);
        return;
      }

      questionId = data.id;
    }

    const { error: answerError } = await supabase
      .from("quiz_answer_keys")
      .upsert(
        {
          question_id: questionId,
          correct_option_index: correctAnswer,
          explanation: explanation.trim(),
        },
        { onConflict: "question_id" }
      );

    if (answerError) {
      setError(
        "Pertanyaan tersimpan, tetapi kunci jawaban gagal disimpan: " +
          answerError.message
      );
      setSaving(false);
      await loadData();
      return;
    }

    setSuccess(
      editingId
        ? "Pertanyaan berhasil diperbarui."
        : "Pertanyaan berhasil ditambahkan."
    );

    resetForm();
    await loadData();
    setSuccess(
      editingId
        ? "Pertanyaan berhasil diperbarui."
        : "Pertanyaan berhasil ditambahkan."
    );

    setSaving(false);
  }

  async function handleDelete(question: Question) {
    const confirmed = window.confirm(
      "Hapus pertanyaan ini? Kunci jawabannya juga akan terhapus."
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    const { error: deleteError } = await supabase
      .from("quiz_questions")
      .delete()
      .eq("id", question.id)
      .eq("quiz_id", quizId);

    if (deleteError) {
      setError("Gagal menghapus pertanyaan: " + deleteError.message);
      return;
    }

    setSuccess("Pertanyaan berhasil dihapus.");
    await loadData();
  }

  if (loading) {
    return (
      <AppShell
        title="Question Management"
        subtitle="Manage quiz questions and answer keys."
        role="admin"
      >
        <div className="question-loading">
          <Loader2 className="spin" size={24} />
          <span>Loading questions...</span>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Question Management"
      subtitle="Create and organize questions for your quiz."
      role="admin"
    >
      <div className="question-page">
        <Link href="/admin/questions" className="question-back-link">
          <ArrowLeft size={16} />
          Back to Quiz Management
        </Link>

        <div className="question-page-header">
          <div>
            <span className="question-eyebrow">QUESTION BANK</span>
            <h2>{quiz?.title}</h2>
            <p>{quiz?.description || "Manage questions for this quiz."}</p>
          </div>

          <button
            className="btn btn-primary"
            onClick={openCreateForm}
            type="button"
          >
            <Plus size={16} />
            Add Question
          </button>
        </div>

        <div className="question-stat-grid">
          <div className="question-stat-card">
            <span>Total Questions</span>
            <strong>{questions.length}</strong>
          </div>

          <div className="question-stat-card">
            <span>Total Points</span>
            <strong>
              {questions.reduce(
                (total, question) => total + Number(question.points),
                0
              )}
            </strong>
          </div>

          <div className="question-stat-card">
            <span>Answer Keys</span>
            <strong>{Object.keys(answerKeys).length}</strong>
          </div>
        </div>

        {error && <div className="question-alert error">{error}</div>}
        {success && <div className="question-alert success">{success}</div>}

        {showForm && (
          <form className="question-form-panel" onSubmit={handleSave}>
            <div className="question-form-header">
              <div>
                <h3>{editingId ? "Edit Question" : "Create Question"}</h3>
                <p>Fill in the question and its correct answer.</p>
              </div>

              <button
                type="button"
                className="question-icon-button"
                onClick={resetForm}
                aria-label="Close form"
              >
                <X size={19} />
              </button>
            </div>

            <div className="question-form-body">
              <label className="question-field">
                <span>Question Type</span>
                <select
                  value={questionType}
                  onChange={(e) =>
                    changeQuestionType(e.target.value as QuestionType)
                  }
                >
                  <option value="multiple_choice">Multiple Choice</option>
                  <option value="true_false">True / False</option>
                </select>
              </label>

              <label className="question-field">
                <span>Question</span>
                <textarea
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="Write your question here..."
                  rows={3}
                  required
                />
              </label>

              <div className="question-options-header">
                <span>Answer Options</span>
                <small>
                  {questionType === "multiple_choice"
                    ? "Four answer options"
                    : "Choose between True and False"}
                </small>
              </div>

              <div className="question-option-list">
                {options.map((option, index) => (
                  <div className="question-option-row" key={index}>
                    <input
                      type="radio"
                      name="correctAnswer"
                      checked={correctAnswer === index}
                      onChange={() => setCorrectAnswer(index)}
                      aria-label={`Mark option ${index + 1} as correct`}
                    />

                    <span className="question-option-letter">
                      {String.fromCharCode(65 + index)}
                    </span>

                    <input
                      type="text"
                      value={option}
                      onChange={(e) => updateOption(index, e.target.value)}
                      disabled={questionType === "true_false"}
                      placeholder={`Option ${index + 1}`}
                    />

                    {correctAnswer === index && (
                      <span className="question-correct-label">
                        <CircleCheck size={14} />
                        Correct
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <label className="question-field">
                <span>Points</span>
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={points}
                  onChange={(e) => setPoints(e.target.value)}
                  required
                />
              </label>

              <label className="question-field">
                <span>Explanation (optional)</span>
                <textarea
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder="Explain why this answer is correct..."
                  rows={2}
                />
              </label>
            </div>

            {error && <div className="question-alert error">{error}</div>}

            <div className="question-form-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={resetForm}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving ? (
                  <Loader2 className="spin" size={16} />
                ) : (
                  <Save size={16} />
                )}
                {saving ? "Saving..." : "Save Question"}
              </button>
            </div>
          </form>
        )}

        <div className="question-list-panel">
          <div className="question-list-header">
            <div>
              <h3>Questions</h3>
              <p>{questions.length} questions in this quiz</p>
            </div>
          </div>

          {questions.length === 0 ? (
            <div className="question-empty">
              <div className="question-empty-icon">
                <ListChecks size={26} />
              </div>
              <h3>No questions yet</h3>
              <p>Start building your quiz by adding the first question.</p>
              <button
                className="btn btn-primary"
                onClick={openCreateForm}
                type="button"
              >
                <Plus size={16} />
                Add First Question
              </button>
            </div>
          ) : (
            <div className="question-list">
              {questions.map((question, index) => {
                const key = answerKeys[question.id];

                return (
                  <div className="question-item" key={question.id}>
                    <div className="question-item-number">
                      {String(index + 1).padStart(2, "0")}
                    </div>

                    <div className="question-item-content">
                      <div className="question-item-meta">
                        <span>
                          {question.question_type === "true_false"
                            ? "True / False"
                            : "Multiple Choice"}
                        </span>
                        <span>{question.points} points</span>
                      </div>

                      <h4>{question.question_text}</h4>

                      <div className="question-item-options">
                        {question.options.map((option, optionIndex) => (
                          <span
                            key={optionIndex}
                            className={
                              key?.correct_option_index === optionIndex
                                ? "correct"
                                : ""
                            }
                          >
                            {String.fromCharCode(65 + optionIndex)}. {option}
                            {key?.correct_option_index === optionIndex && (
                              <CircleCheck size={13} />
                            )}
                          </span>
                        ))}
                      </div>

                      {!key && (
                        <small className="question-missing-key">
                          Answer key not found
                        </small>
                      )}

                      {key?.explanation && (
                        <p className="question-explanation">
                          Explanation: {key.explanation}
                        </p>
                      )}
                    </div>

                    <div className="question-item-actions">
                      <button
                        type="button"
                        className="question-icon-button"
                        onClick={() => openEditForm(question)}
                        title="Edit question"
                      >
                        <Pencil size={16} />
                      </button>

                      <button
                        type="button"
                        className="question-icon-button danger"
                        onClick={() => handleDelete(question)}
                        title="Delete question"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
