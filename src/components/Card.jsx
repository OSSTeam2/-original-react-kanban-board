import { ArrowUpRight, Pencil, Trash2 } from "lucide-react";
import {
  LABEL_COLORS,
  PRIORITY_COLORS,
  PRIORITY_LABELS,
  getCourseColor,
  getDueStatus,
} from "../utils/data";

const DEADLINE_TONES = {
  overdue: "font-semibold text-[#ff7b72]",
  upcoming: "font-bold text-[#ffba74]",
  submitted: "text-[#7ee787]",
  normal: "text-[#a8b4c2]",
};

const ACTION_BUTTON =
  "inline-flex size-8 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-[#a8b4c2] hover:bg-[#30363d] hover:text-[#e6edf3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 pointer-coarse:size-11";

function isSafeHttpUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export default function Card({ card, onDragStart, onDragEnd, onEdit, onDelete, isDragging }) {
  const course = card.course || "기타 과목";
  const courseColor = getCourseColor(course);
  const isImported = card.source === "lms" || card.source === "demo" || Boolean(card.lmsId);
  const isDemo = card.source === "demo" || card.lmsId?.startsWith("demo-");
  const hasLink = !isDemo && isSafeHttpUrl(card.lmsUrl);
  const showSource = !isImported || !hasLink;
  const dueStatus = getDueStatus(card.dueDate, card.submitted || card.column === "제출 완료");
  const isDueSoon = dueStatus.diffHours >= 0 && dueStatus.diffHours <= 48;
  const deadlineTone = DEADLINE_TONES[isDueSoon ? "upcoming" : dueStatus.urgency] ?? DEADLINE_TONES.normal;
  const showStatus = isDueSoon || dueStatus.urgency === "overdue" || dueStatus.urgency === "submitted";

  return (
    <article
      className={`card group ${isDragging ? "dragging" : ""}`}
      draggable
      onDragStart={(e) => onDragStart(e, card.id)}
      onDragEnd={onDragEnd}
      tabIndex={0}
      role="listitem"
      aria-label={`${course} ${card.title}, 마감 상태 ${dueStatus.label}`}
    >
      <div className="card-top">
        <div className="card-top-left">
          <span
            className="min-w-0 truncate rounded-full border border-solid px-[0.48rem] py-[0.12rem] text-[0.68rem] font-semibold"
            title={course}
            style={{
              background: `${courseColor}22`,
              color: courseColor,
              borderColor: `${courseColor}55`,
            }}
          >
            {course}
          </span>
          <span
            className="card-priority"
            style={{ background: PRIORITY_COLORS[card.priority] }}
            title={`우선순위: ${PRIORITY_LABELS[card.priority] || card.priority}`}
          />
        </div>

        {!isImported && (
          <div className="flex shrink-0 gap-1 transition-opacity pointer-fine:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
            <button
              type="button"
              className={ACTION_BUTTON}
              onClick={() => onEdit(card)}
              title="과제 수정"
              aria-label="과제 수정"
            >
              <Pencil size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={ACTION_BUTTON}
              onClick={() => onDelete(card)}
              title="과제 삭제"
              aria-label="과제 삭제"
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <h3 className="card-title">{card.title}</h3>

      {card.description && <p className="card-desc">{card.description}</p>}

      {(card.labels?.length > 0 || showSource) && (
        <div className="card-footer">
          <div className="card-labels">
            {card.labels?.map((label) => (
              <span
                key={label}
                className="card-label"
                style={{
                  background: `${LABEL_COLORS[label] || "#64748b"}28`,
                  color: LABEL_COLORS[label] || "#cbd5e1",
                }}
              >
                {label}
              </span>
            ))}
          </div>
          {showSource && (
            <div className="card-badges-right">
              <span className={`source-tag source-tag--${isImported ? "lms" : "manual"}`}>
                {isImported ? "LMS" : "직접 추가"}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
        <span className={`text-xs ${deadlineTone}`} title={card.dueDate || "마감일 미정"}>
          {showStatus && `${dueStatus.label} · `}
          {dueStatus.formattedDate}
        </span>
        {hasLink && (
          <a
            href={card.lmsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-7 items-center gap-1 justify-self-end rounded-sm text-xs font-semibold whitespace-nowrap text-[#79b8ff] no-underline hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 pointer-coarse:min-h-11"
            onClick={(e) => e.stopPropagation()}
            title="새 탭에서 열기"
          >
            {isImported ? "LMS 열기" : "과제 링크 열기"}
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        )}
      </div>
    </article>
  );
}
