import { useMemo, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import listPlugin from "@fullcalendar/list";
import koLocale from "@fullcalendar/core/locales/ko";
import { ArrowUpRight, Check, Columns3, X } from "lucide-react";
import { getCourseColor, getDueStatus } from "../utils/data";
import { isLmsCard, isSafeHttpUrl } from "../utils/cardRules";
import {
  getCalendarCardTone,
  getInitialCalendarDate,
  mapCardsToFullCalendarEvents,
} from "../utils/calendarView";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const MOBILE_QUERY = "(max-width: 640px)";

// 좁은 화면에서는 월간·주간 칸에 과제 이름이 들어가지 않으므로 목록 보기를 기본으로 쓴다.
function isMobileViewport() {
  return typeof window !== "undefined" && window.matchMedia(MOBILE_QUERY).matches;
}

// 주간 열 제목은 좁은 칸에서도 겹치지 않도록 "10(목)" 형식으로 줄인다. (월은 상단 기간 제목에 표시됨)
function renderDayHeader(arg) {
  if (arg.view.type !== "dayGridWeek") return undefined;
  const { date } = arg;
  return `${date.getDate()}(${WEEKDAYS[date.getDay()]})`;
}

const TONE_ACCENT = {
  urgent: "#f59e0b",
  overdue: "#f85149",
  submitted: "#3fb950",
};

export default function CalendarView({
  cards,
  thresholdDays = 2,
  urgentThresholdHours = 48,
  nowMs,
  onOpenCardInBoard,
}) {
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [initialView] = useState(() => (isMobileViewport() ? "listMonth" : "dayGridMonth"));
  const initialDate = useMemo(() => getInitialCalendarDate(cards, nowMs), []); // eslint-disable-line react-hooks/exhaustive-deps

  const { events, undated, counts } = useMemo(
    () => mapCardsToFullCalendarEvents(cards, urgentThresholdHours, nowMs),
    [cards, urgentThresholdHours, nowMs]
  );

  const selectedCard = selectedCardId ? cards.find((c) => c.id === selectedCardId) || null : null;

  function renderEventContent(eventInfo) {
    const { tone, dueTime, course } = eventInfo.event.extendedProps || {};
    const isSubmitted = tone === "submitted";

    if (eventInfo.view.type.startsWith("list")) {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[#e6edf3]">{eventInfo.event.title}</span>
          {course && (
            <span className="rounded-full bg-[#21262d] px-2 py-0.5 text-[0.7rem] text-[#a8b4c2]">
              {course}
            </span>
          )}
        </div>
      );
    }

    return (
      <div
        className="flex items-center gap-1 overflow-hidden px-1 py-0.5 text-[0.73rem] leading-tight"
        title={`[${course || "기타 과목"}] ${eventInfo.event.title}${dueTime ? ` (${dueTime} 마감)` : ""}`}
      >
        {isSubmitted && <Check size={11} className="shrink-0" aria-hidden="true" />}
        {dueTime && <span className="shrink-0 font-mono text-[0.66rem] opacity-85">{dueTime}</span>}
        <span className={`min-w-0 flex-1 truncate font-medium ${isSubmitted ? "line-through" : ""}`}>
          {eventInfo.event.title}
        </span>
      </div>
    );
  }

  return (
    <main className="grid content-start gap-3" aria-label="마감 일정 캘린더">
      <section className="overflow-hidden rounded-xl border border-[#30363d] bg-[#161b22] p-3 sm:p-4">
        {/* 상태 범례 */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#21262d] pb-2.5 text-xs text-[#c9d1d9]">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-1.5 rounded-sm bg-[#f59e0b]" />
              D-{thresholdDays} 임박 <strong className="text-[#ffba74]">{counts.urgent}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-1.5 rounded-sm bg-[#f85149]" />
              마감 초과 <strong className="text-[#ffa198]">{counts.overdue}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-1.5 rounded-sm bg-[#58a6ff]" />
              예정 <strong className="text-[#79c0ff]">{counts.normal}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-1.5 rounded-sm bg-[#3fb950]" />
              제출 완료 <strong className="text-[#7ee787]">{counts.submitted}</strong>
            </span>
          </div>
          {undated.length > 0 && (
            <span className="text-[0.72rem] text-[#8b949e]">
              마감일 미정 {undated.length}건 (보드에서 확인)
            </span>
          )}
        </div>

        {/* FullCalendar v6 (MIT) */}
        <div className="lms-fullcalendar">
          <FullCalendar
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
            displayEventEnd={false}
            eventContent={renderEventContent}
            eventClick={(info) => {
              info.jsEvent?.preventDefault?.();
              setSelectedCardId(info.event?.extendedProps?.card?.id || null);
            }}
            dayMaxEvents={3}
            fixedWeekCount={false}
            height="auto"
            noEventsContent="표시할 마감 일정이 없습니다."
          />
        </div>
      </section>

      {/* 과제 클릭 시 상세 카드 */}
      {selectedCard && (() => {
        const isSubmitted = Boolean(selectedCard.submitted || selectedCard.column === "제출 완료");
        const tone = getCalendarCardTone(selectedCard, urgentThresholdHours, nowMs);
        const due = getDueStatus(selectedCard.dueDate, isSubmitted, nowMs);
        const course = selectedCard.course || "기타 과목";
        const courseColor = getCourseColor(course);
        const isDemo = selectedCard.source === "demo" || selectedCard.lmsId?.startsWith("demo-");
        const hasLink = !isDemo && isSafeHttpUrl(selectedCard.lmsUrl);

        return (
          <section
            aria-label="선택한 과제 상세"
            style={{ borderLeftColor: TONE_ACCENT[tone] || courseColor }}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#30363d] border-l-4 bg-[#161b22] px-4 py-3"
          >
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[0.7rem]">
                <span
                  className="rounded-full border px-2 py-0.5 font-semibold"
                  style={{ background: `${courseColor}22`, color: courseColor, borderColor: `${courseColor}55` }}
                >
                  {course}
                </span>
                <span className="rounded-full bg-[#21262d] px-2 py-0.5 font-semibold text-[#e6edf3]">
                  {due.label}
                </span>
                <span className="text-[#8b949e]">{selectedCard.column}</span>
              </div>
              <h3 className="text-sm font-bold text-[#e6edf3]">{selectedCard.title}</h3>
              <p className="mt-0.5 text-xs text-[#a8b4c2]">마감: {due.formattedDate}</p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {hasLink && (
                <a
                  href={selectedCard.lmsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-8 items-center gap-1 rounded-md border border-[#30363d] bg-[#0d1117] px-2.5 text-xs font-semibold text-[#79b8ff] no-underline hover:border-[#58a6ff]"
                >
                  {isLmsCard(selectedCard) ? "LMS 열기" : "링크 열기"}
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              )}
              <button
                type="button"
                onClick={() => onOpenCardInBoard?.(selectedCard)}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md border border-[#388bfd] bg-[#1f6feb] px-2.5 text-xs font-semibold text-white hover:bg-[#2a78e4]"
              >
                <Columns3 size={13} aria-hidden="true" />
                보드에서 보기
              </button>
              <button
                type="button"
                onClick={() => setSelectedCardId(null)}
                aria-label="상세 닫기"
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md border border-[#30363d] bg-[#0d1117] text-[#8b949e] hover:text-[#e6edf3]"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          </section>
        );
      })()}
    </main>
  );
}
