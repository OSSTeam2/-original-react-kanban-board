import { useLayoutEffect, useMemo, useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import listPlugin from "@fullcalendar/list";
import koLocale from "@fullcalendar/core/locales/ko";
import { ArrowUpRight, X } from "lucide-react";
import { getDueStatus } from "../utils/data";
import { isLmsCard, isSafeHttpUrl } from "../utils/cardRules";
import {
  getCalendarCardTone,
  getInitialCalendarDate,
  mapCardsToFullCalendarEvents,
} from "../utils/calendarView";
import "./CalendarView.css";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const TONES = {
  urgent: { label: "마감 임박", color: "var(--cal-urgent)" },
  overdue: { label: "마감 초과", color: "var(--cal-overdue)" },
  submitted: { label: "제출 완료", color: "var(--cal-submitted)" },
  normal: { label: "마감 예정", color: "var(--cal-normal)" },
};

function renderDayHeader({ view, date, textId }) {
  const weekday = WEEKDAYS[date.getDay()];
  if (view.type === "dayGridWeek") return `${date.getDate()}(${weekday})`;
  if (view.type === "listMonth") {
    return <span id={textId}>{date.getMonth() + 1}월 {date.getDate()}일 ({weekday})</span>;
  }
  return weekday;
}

function renderEvent({ event, view }) {
  const { tone, dueTime, course } = event.extendedProps;
  const { color, label } = TONES[tone];

  if (view.type === "listMonth") {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 text-left [overflow-wrap:anywhere]">
        <strong className="text-sm">{event.title}</strong>
        <strong className="text-right text-sm tabular-nums" style={{ color }}>{dueTime}</strong>
        <span className="text-xs text-[var(--text-muted)]">{course}</span>
        <span className="text-right text-xs font-semibold" style={{ color }}>{label}</span>
      </div>
    );
  }

  return (
    <div
      className="truncate px-1 py-1 text-xs font-medium"
      title={`[${course}] ${event.title} · ${dueTime} · ${label}`}
    >
      {event.title}
    </div>
  );
}

function SelectedTask({ card, tone, nowMs, onOpen, onClose }) {
  const due = getDueStatus(card.dueDate, tone === "submitted", nowMs);
  const isDemo = card.source === "demo" || card.lmsId?.startsWith("demo-");
  const { label, color } = TONES[tone];
  return (
    <aside
      className="calendar-task grid gap-3 rounded-xl border border-[var(--border)] border-l-[3px] bg-[var(--surface)] p-4 text-sm text-[var(--text-primary)] [overflow-wrap:anywhere]"
      style={{ borderLeftColor: color }}
      aria-label="선택한 과제 상세"
    >
      <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
        <span className="text-xs font-semibold text-[var(--link)]">선택한 과제</span>
        <button
          type="button"
          aria-label="상세 닫기"
          className="grid size-9 cursor-pointer place-items-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="grid gap-2" aria-live="polite">
        <span className="text-xs text-[var(--text-muted)]">{card.course || "기타 과목"} · {card.column}</span>
        <h3 className="text-base leading-snug font-semibold">{card.title}</h3>
        <p className="text-[var(--text-secondary)]">{due.formattedDate} 마감</p>
        <strong style={{ color }}>{due.diffHours < 1 ? due.label : label}</strong>
      </div>
      <button
        type="button"
        className="min-h-10 cursor-pointer rounded-lg border border-[var(--cta-border)] bg-[var(--cta-bg)] font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-hover)]"
        onClick={() => onOpen(card)}
      >
        보드에서 보기
      </button>
      {!isDemo && isSafeHttpUrl(card.lmsUrl) && (
        <a href={card.lmsUrl} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--link)] no-underline hover:underline">
          {isLmsCard(card) ? "LMS에서 열기" : "링크 열기"}
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      )}
    </aside>
  );
}

export default function CalendarView({
  cards,
  urgentThresholdHours = 48,
  nowMs,
  onOpenCardInBoard,
}) {
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [initialView] = useState(() =>
    window.matchMedia("(max-width: 640px)").matches ? "listMonth" : "dayGridMonth"
  );
  const [initialDate] = useState(() => getInitialCalendarDate(cards, nowMs));
  const calendarRef = useRef(null);
  const { events, undated, counts } = useMemo(
    () => mapCardsToFullCalendarEvents(cards, urgentThresholdHours, nowMs),
    [cards, urgentThresholdHours, nowMs]
  );
  const selectedCard = cards.find((card) => card.id === selectedCardId);
  const hasSelection = Boolean(selectedCard);

  // 상세 패널의 표시 여부에 따라 달력 가로 폭도 달라진다.
  useLayoutEffect(() => {
    calendarRef.current?.getApi().updateSize();
  }, [hasSelection]);

  return (
    <main className="calendar-layout" aria-label="마감 일정 캘린더">
      <section className="min-w-0">
        <div className="lms-fullcalendar">
          <FullCalendar
            ref={calendarRef}
            plugins={[dayGridPlugin, listPlugin]}
            locale={koLocale}
            initialView={initialView}
            dayHeaderContent={renderDayHeader}
            initialDate={initialDate}
            headerToolbar={{
              left: "prev,next today",
              center: "title",
              right: "dayGridMonth,dayGridWeek,listMonth",
            }}
            buttonText={{
              today: "오늘",
              dayGridMonth: "월간",
              dayGridWeek: "주간",
              listMonth: "목록",
            }}
            events={events}
            eventDisplay="block"
            defaultTimedEventDuration="00:00:00"
            displayEventTime={false}
            eventContent={renderEvent}
            eventClassNames={({ event }) => event.id === selectedCardId ? ["is-selected"] : []}
            eventClick={({ event }) => setSelectedCardId(event.id)}
            datesSet={() => setSelectedCardId(null)}
            dayMaxEvents={3}
            fixedWeekCount={false}
            height="auto"
            noEventsContent="표시할 마감 일정이 없습니다."
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-[var(--text-secondary)]">
          {Object.entries(TONES).map(([tone, { color, label }]) => (
            <span key={tone} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: color }} />
              {label} <strong className="font-bold tabular-nums">{counts[tone]}</strong>
            </span>
          ))}
          {undated.length > 0 && <span>마감일 미정 {undated.length}건 (보드에서 확인)</span>}
        </div>
      </section>
      {selectedCard && (
        <SelectedTask
          key={selectedCard.id}
          card={selectedCard}
          tone={getCalendarCardTone(selectedCard, urgentThresholdHours, nowMs)}
          nowMs={nowMs}
          onOpen={onOpenCardInBoard}
          onClose={() => setSelectedCardId(null)}
        />
      )}
    </main>
  );
}
