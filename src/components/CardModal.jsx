import { useState, useEffect, useRef } from "react";
import { toDateTimeLocalValue, fromDateTimeLocalValue } from "../utils/data";

const FIELD_LABEL = "block text-sm font-medium text-[#c9d1d9]";
const FIELD_INPUT =
  "mt-1.5 w-full min-w-0 rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 text-sm text-[#e1e4e8] focus-visible:outline-2 focus-visible:outline-[#58a6ff]";

export default function CardModal({ card, column, courses, onSave, onClose }) {
  const isEditing = Boolean(card?.id);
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

    if (isEditing && form.submitted !== initialSubmitted) {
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
              <p id="card-title-error" className="mt-1.5 text-sm text-[#ffa198]" role="alert">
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
                className={`${FIELD_INPUT} [color-scheme:dark]`}
                type="datetime-local"
                value={form.dueDateLocal}
                onChange={(e) => setForm({ ...form, dueDateLocal: e.target.value })}
              />
            </div>
          </div>

          {isEditing && (
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-[#c9d1d9]">
              <input
                className="size-4 accent-[#58a6ff]"
                type="checkbox"
                checked={form.submitted}
                onChange={(e) => setForm({ ...form, submitted: e.target.checked })}
              />
              <span>제출 완료</span>
            </label>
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
