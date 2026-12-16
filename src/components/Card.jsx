import { useId, useState } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, GripVertical, Pencil, Trash2,
} from "lucide-react";
import { PRIORITY_LABELS, formatDueDate, getDueStatus } from "../utils/data";
import { toLocalDateKey } from "../utils/calendarView";
import {
  isSafeHttpUrl,
  isLmsCard,
  isLmsSubmittedCard,
  getQuickMoveActions,
} from "../utils/cardRules";
import { getCardScoreInfo } from "../utils/scoreUtils";

function Deadline({ due, dueDate, nowMs, tone }) {
  if (due.urgency === "none") return <span>마감일 미정</span>;
  const today = toLocalDateKey(dueDate) === toLocalDateKey(nowMs);
  const date = today ? `오늘 ${due.formattedDate.slice(-5)}` : due.formattedDate;
  const label = tone === "urgent" ? "마감 임박" : tone === "overdue" ? "마감 초과" : "마감 예정";
  return (
    <>
      <strong>{label}</strong> · <time dateTime={dueDate}>{date}</time>
      {tone === "urgent" && due.diffHours < 1 && <span> · {due.label}</span>}
    </>
  );
}

function Completion({ card, score, imported }) {
  const completedAt = card.submittedAt && Number.isFinite(Date.parse(card.submittedAt))
    ? formatDueDate(card.submittedAt) : "";
  const action = imported ? (card.late ? "지각 제출" : "제출") : "완료";
  const scoreLabel = score?.status === "pending"
    ? "채점 대기"
    : score?.label.replace(" / ", "/");
  return (
    <>
      {completedAt ? (
        <time dateTime={card.submittedAt}>
          {completedAt.replace(/\(.\)/, "")} {action}
        </time>
      ) : `${action} 시각 미기록`}
      {scoreLabel && <span> · {scoreLabel}</span>}
    </>
  );
}

function QuickMoves({ card, onMove }) {
  const actions = getQuickMoveActions(card).filter((action) => !action.blocked);
  if (!actions.length) return null;
  return (
    <div className="quick-moves" role="group" aria-label="빠른 상태 이동">
      {actions.map(({ targetColumn, direction }) => (
        <button
          key={targetColumn}
          type="button"
          onClick={() => onMove(card.id, targetColumn)}
          className="quick-move"
        >
          {direction === "back" && <ArrowLeft size={15} aria-hidden="true" />}
          {direction === "done" && <Check size={15} aria-hidden="true" />}
          <span>{direction === "done" ? "완료 처리" : `${targetColumn}으로`}</span>
          {direction === "forward" && <ArrowRight size={15} aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}

export default function Card({
  card,
  mobile,
  urgentThresholdHours = 48,
  nowMs,
  onDragStart,
  onDragEnd,
  onQuickMove,
  onEdit,
  onDelete,
  isDragging,
}) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const course = card.course || "기타 과목";
  const imported = isLmsCard(card);
  const locked = isLmsSubmittedCard(card);
  const complete = Boolean(card.submitted || card.column === "제출 완료");
  const demo = card.source === "demo" || card.lmsId?.startsWith("demo-");
  const hasLink = !demo && isSafeHttpUrl(card.lmsUrl);
  const due = getDueStatus(card.dueDate, complete, nowMs);
  const tone = due.diffHours < 0
    ? "overdue"
    : due.diffHours <= urgentThresholdHours ? "urgent" : "normal";
  const score = getCardScoreInfo(card);
  const description = typeof card.description === "string" ? card.description.trim() : "";
  const detailScore = !complete && (!imported || score?.status === "graded")
    ? score?.label : null;
  const hasDetails = !imported || Boolean(description || detailScore || card.omitFromFinalGrade);
  const canQuickMove = mobile && !locked;
  const draggable = !mobile && !locked;

  return (
    <article
      className={`card card--${tone}${isDragging ? " dragging" : ""}`}
      data-card-id={card.id}
      draggable={draggable}
      onDragStart={draggable ? (event) => onDragStart(event, card.id) : undefined}
      onDragEnd={draggable ? onDragEnd : undefined}
      tabIndex={-1}
      role="listitem"
      aria-label={`${course} ${card.title}, ${card.column}`}
    >
      <div className="card-meta flex items-start justify-between gap-2 text-xs text-[#b7c5d8]">
        <span className="min-w-0">{course}</span>
        {complete ? (
          <span className={`inline-flex shrink-0 items-center gap-1 font-semibold ${locked ? "text-[#93eeb2]" : ""}`}>
            {locked && <Check size={14} aria-hidden="true" />}
            {locked ? "LMS 제출 확인" : "직접 완료"}
          </span>
        ) : draggable && <GripVertical className="shrink-0" size={15} aria-hidden="true" />}
      </div>

      <h3 className="my-1.5 text-base leading-snug font-semibold text-[#f4f7fc]">{card.title}</h3>
      <p className={`card-deadline text-sm leading-5 tabular-nums ${complete ? "is-complete" : ""}`}>
        {complete
          ? <Completion card={card} score={score} imported={imported} />
          : <Deadline due={due} dueDate={card.dueDate} nowMs={nowMs} tone={tone} />}
      </p>

      {(canQuickMove || hasLink || hasDetails) && (
        <div className="card-actions">
          {canQuickMove && <QuickMoves card={card} onMove={onQuickMove} />}
          {hasLink && (
            <a
              href={card.lmsUrl}
              target="_blank"
              rel="noopener noreferrer"
              draggable={false}
              className="inline-flex items-center gap-1 font-semibold text-[#a5ceff] no-underline hover:underline"
            >
              {!imported ? "과제 링크 열기" : locked ? "LMS에서 확인" : "LMS에서 열기"}
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          )}
          {hasDetails && (
            <button
              type="button"
              className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded border-0 text-[#bcc9db] hover:text-white"
              aria-expanded={expanded}
              aria-controls={detailsId}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "접기" : "자세히"}
              <ChevronDown size={15} className={expanded ? "rotate-180" : ""} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {hasDetails && (
        <div id={detailsId} hidden={!expanded} className="mt-2 border-t border-[#303c4c] pt-2 text-xs leading-5 text-[#bcc9db]">
          {description && (
            <p className={!imported || detailScore || card.omitFromFinalGrade ? "mb-1" : undefined}>
              {description}
            </p>
          )}
          {!imported && (
            <>
              <p>직접 추가 · 우선순위 {PRIORITY_LABELS[card.priority] || "보통"}</p>
              {card.labels?.length > 0 && <p>태그: {card.labels.join(", ")}</p>}
              {complete && <p>마감: {due.formattedDate}</p>}
            </>
          )}
          {detailScore && <p>{detailScore}</p>}
          {card.omitFromFinalGrade && <p>최종 성적 미반영</p>}
          {!imported && (
            <div className="mt-2 flex gap-2">
              <button type="button" className="card-edit" onClick={() => onEdit(card)}>
                <Pencil size={14} aria-hidden="true" /> 과제 수정
              </button>
              <button type="button" className="card-edit text-[#ffaaa2]" onClick={() => onDelete(card)}>
                <Trash2 size={14} aria-hidden="true" /> 과제 삭제
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
