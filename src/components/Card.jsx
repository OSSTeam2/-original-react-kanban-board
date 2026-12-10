import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock,
  Lock,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  LABEL_COLORS,
  PRIORITY_COLORS,
  PRIORITY_LABELS,
  getCourseColor,
  getDueStatus,
} from "../utils/data";
import {
  isSafeHttpUrl,
  isLmsCard,
  isLmsSubmittedCard,
  getQuickMoveActions,
} from "../utils/cardRules";

const DEADLINE_TONES = {
  overdue: "font-semibold text-[#ff7b72]",
  upcoming: "font-bold text-[#ffba74]",
  submitted: "text-[#7ee787]",
  normal: "text-[#a8b4c2]",
};

const ACTION_BUTTON =
  "inline-flex size-8 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-[#a8b4c2] hover:bg-[#30363d] hover:text-[#e6edf3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 pointer-coarse:size-11";

export default function Card({
  card,
  urgentThresholdHours = 48,
  nowMs,
  onDragStart,
  onDragEnd,
  onQuickMove,
  onEdit,
  onDelete,
  isDragging,
}) {
  const course = card.course || "기타 과목";
  const courseColor = getCourseColor(course);
  const isImported = isLmsCard(card);
  const isLmsSubmitted = isLmsSubmittedCard(card);
  const isSubmitted = Boolean(card.submitted || card.column === "제출 완료");
  const quickMoveActions = getQuickMoveActions(card);
  const isDemo = card.source === "demo" || card.lmsId?.startsWith("demo-");
  const hasLink = !isDemo && isSafeHttpUrl(card.lmsUrl);
  const showSource = !isImported || !hasLink;
  const dueStatus = getDueStatus(card.dueDate, isSubmitted, nowMs);
  const isDueSoon =
    dueStatus.diffHours >= 0 && dueStatus.diffHours <= urgentThresholdHours;
  const deadlineTone =
    DEADLINE_TONES[isDueSoon ? "upcoming" : dueStatus.urgency] ?? DEADLINE_TONES.normal;
  const showStatus =
    !isDueSoon && (dueStatus.urgency === "overdue" || dueStatus.urgency === "submitted");

  return (
    <article
      className={`card group focus:outline-2 focus:outline-offset-2 focus:outline-[#58a6ff] ${
        isDueSoon ? "!border-[#d29922]/65" : ""
      } ${isDragging ? "dragging" : ""}`}
      data-card-id={card.id}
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

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5" title={card.dueDate || "마감일 미정"}>
          {isDueSoon && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#d29922]/60 bg-[#382815] px-1.5 py-0.5 text-[0.68rem] leading-none font-bold text-[#ffba74]">
              <Clock size={10} aria-hidden="true" />
              {dueStatus.label}
            </span>
          )}
          <span className={`text-xs ${deadlineTone}`}>
            {showStatus && `${dueStatus.label} · `}
            {dueStatus.formattedDate}
          </span>
        </div>

        {hasLink && (
          <a
            href={card.lmsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-7 items-center gap-1 rounded-sm text-xs font-semibold whitespace-nowrap text-[#79b8ff] no-underline hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 pointer-coarse:min-h-10"
            onClick={(e) => e.stopPropagation()}
            title="새 탭에서 열기"
          >
            {isImported ? "LMS 열기" : "과제 링크 열기"}
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        )}
      </div>

      {isLmsSubmitted ? (
        <div
          className="mt-2.5 flex items-center gap-1.5 border-t border-[#21262d] pt-2 text-[0.72rem] font-medium text-[#7ee787]"
          title="LMS 동기화로 제출이 확인되어 수동 변경이 잠겨 있습니다"
        >
          <Lock size={12} className="shrink-0" aria-hidden="true" />
          <span>LMS 제출 확인됨 · 수동 변경 잠금</span>
        </div>
      ) : (
        onQuickMove &&
        quickMoveActions.length > 0 && (
          <div
            className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#21262d] pt-2"
            aria-label="빠른 상태 이동"
          >
            {quickMoveActions.map((action) => (
              <button
                key={action.targetColumn}
                type="button"
                className={
                  action.blocked
                    ? "inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-md border border-dashed border-[#d29922]/50 bg-[#382815]/50 px-2 py-1 text-[0.72rem] font-medium text-[#f2cc60] transition-colors hover:border-[#f2cc60] hover:bg-[#382815] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f2cc60] pointer-coarse:min-h-10 pointer-coarse:px-2.5"
                    : "inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-md border border-[#30363d] bg-[#161b22] px-2 py-1 text-[0.72rem] font-medium text-[#c9d1d9] transition-colors hover:border-[#58a6ff] hover:bg-[#1f3f62]/40 hover:text-[#79c0ff] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#58a6ff] pointer-coarse:min-h-10 pointer-coarse:px-2.5"
                }
                onClick={() => onQuickMove(card.id, action.targetColumn)}
                title={
                  action.blocked
                    ? "LMS 미제출 과제는 LMS에서 제출 후 동기화 시 자동으로 이동합니다"
                    : `${action.targetColumn} 컬럼으로 이동`
                }
              >
                {action.direction === "back" && <ArrowLeft size={12} aria-hidden="true" />}
                {action.direction === "locked" && <Lock size={11} aria-hidden="true" />}
                <span>{action.label}</span>
                {action.direction === "forward" && <ArrowRight size={12} aria-hidden="true" />}
                {action.direction === "done" && <Check size={12} aria-hidden="true" />}
              </button>
            ))}
          </div>
        )
      )}
    </article>
  );
}
