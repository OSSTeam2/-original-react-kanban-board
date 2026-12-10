import { useMemo, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import listPlugin from "@fullcalendar/list";
import koLocale from "@fullcalendar/core/locales/ko";
import { ArrowUpRight, Check, Clock, Columns3, X } from "lucide-react";
import { getCourseColor, getDueStatus } from "../utils/data";
import { isLmsCard, isSafeHttpUrl } from "../utils/cardRules";
import {
  getCalendarCardTone,
  getInitialCalendarDate,
  mapCardsToFullCalendarEvents,
} from "../utils/calendarView";

const DETAIL_TONE_BADGES = {
  urgent: "border-[#d29922]/60 bg-[#382815] text-[#ffba74]",
  overdue: "border-[#f85149]/50 bg-[#3d1719] text-[#ffa198]",
  submitted: "border-[#238636]/60 bg-[#12261e] text-[#7ee787]",
  normal: "border-[#30363d] bg-[#21262d] text-[#c9d1d9]",
};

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

  const initialDate = useMemo(() => getInitialCalendarDate(cards, nowMs), []); // eslint-disable-line react-hooks/exhaustive-deps

  const { events, undated, counts } = useMemo(
    () => mapCardsToFullCalendarEvents(cards, urgentThresholdHours, nowMs),
    [cards, urgentThresholdHours, nowMs]
  );

  const selectedCard = useMemo(() => {
    if (!selectedCardId) return null;
    return cards.find((c) => c.id === selectedCardId) || null;
  }, [cards, selectedCardId]);

  function handleEventClick(clickInfo) {
    clickInfo.jsEvent?.preventDefault?.();
    const clickedCard = clickInfo.event?.extendedProps?.card;
    if (clickedCard?.id) {
      setSelectedCardId(clickedCard.id);
    }
  }

  function renderEventContent(eventInfo) {
    const { tone, dueTime, course } = eventInfo.event.extendedProps || {};
    const isSubmitted = tone === "submitted";

    // 목록(list) 뷰에서는 과목 배지와 제목을 읽기 좋게 표시
    if (eventInfo.view.type.startsWith("list")) {
      return (
        <div className="flex min-w-0 flex-wrap items-center gap-2 py-0.5">
          <span className="truncate font-semibold text-[#e6edf3]">
            {eventInfo.event.title}
          </span>
          {course && (
            <span className="rounded-full bg-[#21262d] px-2 py-0.5 text-[0.7rem] font-medium text-[#a8b4c2]">
              {course}
            </span>
          )}
        </div>
      );
    }

    // 월간·주간 뷰: 마감 시각 + 제목 가로 줄표시 바
    return (
      <div
        className="flex min-w-0 items-center gap-1 overflow-hidden px-1 py-0.5 text-[0.73rem] leading-tight"
        title={`[${course || "기타 과목"}] ${eventInfo.event.title}${dueTime ? ` (${dueTime} 마감)` : ""}`}
      >
        {isSubmitted && <Check size={11} className="shrink-0" aria-hidden="true" />}
        {dueTime && (
          <span className="shrink-0 font-mono text-[0.67rem] opacity-85">{dueTime}</span>
        )}
        <span className={`min-w-0 flex-1 truncate font-medium ${isSubmitted ? "line-through" : ""}`}>
          {eventInfo.event.title}
        </span>
      </div>
    );
  }

  const selectedMeta = useMemo(() => {
    if (!selectedCard) return null;
    const isSubmitted = Boolean(
      selectedCard.submitted || selectedCard.column === "제출 완료"
    );
    const tone = getCalendarCardTone(selectedCard, urgentThresholdHours, nowMs);
    const due = getDueStatus(selectedCard.dueDate, isSubmitted, nowMs);
    const course = selectedCard.course || "기타 과목";
    const courseColor = getCourseColor(course);
    const isImported = isLmsCard(selectedCard);
    const isDemo =
      selectedCard.source === "demo" || selectedCard.lmsId?.startsWith("demo-");
    const hasLink = !isDemo && isSafeHttpUrl(selectedCard.lmsUrl);

    return {
      isSubmitted,
      tone,
      due,
      course,
      courseColor,
      isImported,
      hasLink,
      accentColor: TONE_ACCENT[tone] || courseColor,
    };
  }, [selectedCard, urgentThresholdHours, nowMs]);

  return (
    <main className="grid content-start gap-4" aria-label="마감 일정 캘린더">
      <section className="overflow-hidden rounded-xl border border-[#30363d] bg-[#161b22] p-3 sm:p-4">
        {/* ── 상태 범례 및 전체 건수 요약 ── */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#21262d] pb-2.5 text-xs text-[#c9d1d9]">
          <div
            className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5"
            aria-label="캘린더 마감 상태 범례"
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-1.5 rounded-sm bg-[#f59e0b]" aria-hidden="true" />
              <span>D-{thresholdDays} 임박</span>
              <strong className="text-[#ffba74]">{counts.urgent}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-1.5 rounded-sm bg-[#f85149]" aria-hidden="true" />
              <span>마감 초과</span>
              <strong className="text-[#ffa198]">{counts.overdue}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-1.5 rounded-sm bg-[#58a6ff]" aria-hidden="true" />
              <span>예정</span>
              <strong className="text-[#79c0ff]">{counts.normal}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-1.5 rounded-sm bg-[#3fb950]" aria-hidden="true" />
              <span>제출 완료</span>
              <strong className="text-[#7ee787]">{counts.submitted}</strong>
            </span>
          </div>
          <span className="text-[0.72rem] text-[#8b949e]">
            과제 줄을 클릭하면 아래에서 상세 정보와 보드 이동을 볼 수 있습니다.
          </span>
        </div>

        {/* ── FullCalendar (MIT Open Source) ── */}
        <div className="lms-fullcalendar">
          <FullCalendar
            plugins={[dayGridPlugin, listPlugin]}
            locale={koLocale}
            initialView="dayGridMonth"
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
            eventContent={renderEventContent}
            eventClick={handleEventClick}
            dayMaxEvents={3}
            fixedWeekCount={false}
            height="auto"
            navLinks={false}
            noEventsContent="표시할 마감 일정이 없습니다."
          />
        </div>
      </section>

      {/* ── 클릭한 과제 상세 카드 ── */}
      {selectedCard && selectedMeta && (
        <section
          aria-label="선택한 과제 상세"
          style={{ borderLeftColor: selectedMeta.accentColor }}
          className="rounded-xl border border-[#30363d] border-l-4 bg-[#161b22] p-4 shadow-lg"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                <span
                  className="rounded-full border px-2 py-0.5 text-[0.7rem] font-semibold"
                  style={{
                    background: `${selectedMeta.courseColor}22`,
                    color: selectedMeta.courseColor,
                    borderColor: `${selectedMeta.courseColor}55`,
                  }}
                >
                  {selectedMeta.course}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.7rem] font-semibold ${DETAIL_TONE_BADGES[selectedMeta.tone]}`}
                >
                  {selectedMeta.tone === "urgent" && <Clock size={10} aria-hidden="true" />}
                  {selectedMeta.tone === "submitted" && <Check size={10} aria-hidden="true" />}
                  {selectedMeta.due.label}
                </span>
                <span className="rounded-full border border-[#30363d] bg-[#0d1117] px-2 py-0.5 text-[0.7rem] font-medium text-[#a8b4c2]">
                  {selectedCard.column}
                </span>
              </div>

              <h3
                className={`text-base font-bold text-[#e6edf3] ${
                  selectedMeta.isSubmitted ? "line-through opacity-80" : ""
                }`}
              >
                {selectedCard.title}
              </h3>

              {selectedCard.description && (
                <p className="mt-1 text-xs leading-relaxed text-[#a8b4c2]">
                  {selectedCard.description}
                </p>
              )}

              <p className="mt-1.5 text-xs font-medium text-[#c9d1d9]">
                마감 시각: {selectedMeta.due.formattedDate}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {selectedMeta.hasLink && (
                <a
                  href={selectedCard.lmsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1 rounded-md border border-[#30363d] bg-[#0d1117] px-3 text-xs font-semibold text-[#79b8ff] no-underline hover:border-[#58a6ff] hover:bg-[#1f3f62]/40 focus-visible:outline-2 focus-visible:outline-[#79c0ff]"
                >
                  {selectedMeta.isImported ? "LMS 열기" : "링크 열기"}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              )}
              {onOpenCardInBoard && (
                <button
                  type="button"
                  onClick={() => onOpenCardInBoard(selectedCard)}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[#388bfd] bg-[#1f6feb] px-3 text-xs font-semibold text-white hover:bg-[#2a78e4] focus-visible:outline-2 focus-visible:outline-[#79c0ff]"
                >
                  <Columns3 size={14} aria-hidden="true" />
                  보드에서 보기
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedCardId(null)}
                aria-label="선택한 과제 상세 닫기"
                className="inline-flex size-9 cursor-pointer items-center justify-center rounded-md border border-[#30363d] bg-[#0d1117] text-[#8b949e] hover:bg-[#21262d] hover:text-[#e6edf3] focus-visible:outline-2 focus-visible:outline-[#79c0ff]"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ── 마감일 미정 과제 안내 ── */}
      {undated.length > 0 && (
        <section className="rounded-xl border border-[#30363d] bg-[#161b22]/80 px-4 py-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#c9d1d9]">
              마감일 미정 과제 ({undated.length}건)
            </h3>
            <span className="text-[0.7rem] text-[#8b949e]">
              마감일이 없어 캘린더에 표시되지 않습니다
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {undated.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => onOpenCardInBoard?.(card)}
                className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md border border-[#30363d] bg-[#0d1117] px-2.5 py-1 text-xs text-[#c9d1d9] hover:border-[#58a6ff] hover:text-white focus-visible:outline-2 focus-visible:outline-[#79c0ff]"
              >
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: getCourseColor(card.course) }}
                  aria-hidden="true"
                />
                <span className="truncate">{card.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
