import { useState, useEffect, useRef } from "react";
import { Lock } from "lucide-react";
import { toDateTimeLocalValue, fromDateTimeLocalValue } from "../utils/data";
import { isLmsCard, isLmsSubmittedCard } from "../utils/cardRules";

const FIELD_LABEL = "block text-sm font-medium text-[var(--text-secondary)]";
const FIELD_INPUT =
  "mt-1.5 w-full min-w-0 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]";

export default function CardModal({ card, column, courses, onSave, onClose }) {
  const isEditing = Boolean(card?.id);
  const isLms = isLmsCard(card);
  const isLmsSubmitted = isLmsSubmittedCard(card);
  const titleRef = useRef(null);

  const initialColumn = card?.column || column || "시작 전";
  const initialDueDate = toDateTimeLocalValue(card?.dueDate || "");
  const initialSubmitted =
    typeof card?.submitted === "boolean" ? card.submitted : initialColumn === "제출 완료";
  const [titleError, setTitleError] = useState(false);
  const [form, setForm] = useState({
    title: card?.title || "",
    course: card?.course || "",
    dueDateLocal: initialDueDate,
    submitted: initialSubmitted,
  });

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const showTitleError = () => {
    setTitleError(true);
    titleRef.current?.focus();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const title = form.title.trim();
    if (!title) {
      showTitleError();
      return;
    }

    const changes = {
      title,
      course: form.course.trim() || "기타 과목",
      dueDate:
        isEditing && form.dueDateLocal === initialDueDate
          ? card.dueDate
          : fromDateTimeLocalValue(form.dueDateLocal),
    };

    if (isEditing && !isLms && form.submitted !== initialSubmitted) {
      changes.submitted = form.submitted;
      changes.column = form.submitted
        ? "제출 완료"
        : initialColumn === "제출 완료"
          ? "진행 중"
          : initialColumn;
    }

    onSave({ ...(card ?? { column: initialColumn }), ...changes });
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? "과제 수정" : "새 과제 추가"}
      >
        <div className="modal-header">
          <h2>{isEditing ? "과제 수정" : "새 과제 추가"}</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="닫기">
            ×
          </button>
        </div>

        <form className="grid gap-4" onSubmit={handleSubmit}>
          <div>
            <label className={FIELD_LABEL} htmlFor="card-title">과제명 *</label>
            <input
              ref={titleRef}
              id="card-title"
              className={FIELD_INPUT}
              type="text"
              value={form.title}
              onChange={(e) => {
                setForm({ ...form, title: e.target.value });
                setTitleError(false);
              }}
              onInvalid={(e) => {
                e.preventDefault();
                showTitleError();
              }}
              aria-invalid={titleError || undefined}
              aria-describedby={titleError ? "card-title-error" : undefined}
              required
            />
            {titleError && (
              <p id="card-title-error" className="mt-1.5 text-sm text-[var(--danger-text)]" role="alert">
                과제명을 입력해 주세요.
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label className={FIELD_LABEL} htmlFor="card-course">과목명 (선택)</label>
              <input
                id="card-course"
                className={FIELD_INPUT}
                type="text"
                list="lms-course-list"
                value={form.course}
                onChange={(e) => setForm({ ...form, course: e.target.value })}
                placeholder="과목 선택 또는 직접 입력"
              />
              <datalist id="lms-course-list">
                {courses.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div className="min-w-0">
              <label className={FIELD_LABEL} htmlFor="card-due">마감 일시 (선택)</label>
              <input
                id="card-due"
                className={FIELD_INPUT}
                type="datetime-local"
                value={form.dueDateLocal}
                onChange={(e) => setForm({ ...form, dueDateLocal: e.target.value })}
              />
            </div>
          </div>

          {isEditing && (
            <div>
              <label
                className={`flex min-h-10 items-center gap-2 text-sm ${
                  isLms ? "cursor-not-allowed text-[var(--text-muted)]" : "cursor-pointer text-[var(--text-secondary)]"
                }`}
              >
                <input
                  className="size-4 accent-[var(--focus-ring)] disabled:cursor-not-allowed"
                  type="checkbox"
                  checked={isLms ? isLmsSubmitted : form.submitted}
                  disabled={isLms}
                  onChange={(e) => {
                    if (isLms) return;
                    setForm({ ...form, submitted: e.target.checked });
                  }}
                />
                <span>
                  {isLms ? "제출 완료 (LMS 동기화로만 자동 반영)" : "제출 완료"}
                </span>
              </label>
              {isLms && (
                <p className="mt-1 flex items-start gap-1.5 text-xs leading-relaxed text-[var(--urgent-text)]">
                  <Lock size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>
                    {isLmsSubmitted
                      ? "LMS에서 제출이 확인된 과제입니다. 수동으로 미제출 상태로 되돌릴 수 없습니다."
                      : "LMS 연동 미제출 과제는 수동 완료 처리할 수 없습니다. LMS 제출 후 동기화 시 자동 이동합니다."}
                  </span>
                </p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>
              취소
            </button>
            <button type="submit" className="btn-primary">
              {isEditing ? "저장" : "과제 추가"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
