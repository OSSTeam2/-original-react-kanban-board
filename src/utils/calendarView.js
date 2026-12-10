import { getCourseColor, getDueStatus } from "./data.js";

export function toLocalDateKey(input) {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatTimeHHMM(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

/**
 * 캘린더 마감 줄표시 상태 분류
 * - submitted: 제출 완료 (초록)
 * - overdue: 마감 초과 미제출 (빨강)
 * - urgent: 사용자 설정 D-Day 이내 마감 임박 (주황)
 * - normal: 예정된 미제출 과제 (과목 색상)
 */
export function getCalendarCardTone(card, urgentThresholdHours = 48, nowMs = Date.now()) {
  const isSubmitted = Boolean(card?.submitted || card?.column === "제출 완료");
  const status = getDueStatus(card?.dueDate, isSubmitted, nowMs);
  if (isSubmitted) return "submitted";
  if (status.urgency === "overdue") return "overdue";
  if (status.diffHours >= 0 && status.diffHours <= urgentThresholdHours) return "urgent";
  return "normal";
}

const TONE_COLORS = {
  urgent: {
    backgroundColor: "#382815",
    borderColor: "#f59e0b",
    textColor: "#ffba74",
  },
  overdue: {
    backgroundColor: "#3d1719",
    borderColor: "#f85149",
    textColor: "#ffa198",
  },
  submitted: {
    backgroundColor: "#12261e",
    borderColor: "#3fb950",
    textColor: "#7ee787",
  },
};

/**
 * 칸반 카드 목록을 FullCalendar EventInput 배열과 마감일 미정 목록·상태 집계로 변환한다.
 */
export function mapCardsToFullCalendarEvents(
  cards,
  urgentThresholdHours = 48,
  nowMs = Date.now()
) {
  const events = [];
  const undated = [];
  const counts = {
    total: 0,
    urgent: 0,
    overdue: 0,
    normal: 0,
    submitted: 0,
  };

  if (!Array.isArray(cards)) {
    return { events, undated, counts };
  }

  for (const card of cards) {
    if (!card) continue;
    const dueMs = card.dueDate ? Date.parse(card.dueDate) : NaN;
    if (Number.isNaN(dueMs)) {
      undated.push(card);
      continue;
    }

    const tone = getCalendarCardTone(card, urgentThresholdHours, nowMs);
    const course = card.course || "기타 과목";
    const courseColor = getCourseColor(course);
    const palette =
      tone === "normal"
        ? {
            backgroundColor: "#1b2432",
            borderColor: courseColor,
            textColor: "#e6edf3",
          }
        : TONE_COLORS[tone];

    counts.total += 1;
    counts[tone] += 1;

    events.push({
      id: card.id,
      title: card.title,
      start: card.dueDate,
      allDay: false,
      display: "block",
      backgroundColor: palette.backgroundColor,
      borderColor: palette.borderColor,
      textColor: palette.textColor,
      classNames: ["lms-fc-event", `lms-fc-event--${tone}`],
      extendedProps: {
        card,
        tone,
        course,
        courseColor,
        dueTime: formatTimeHHMM(card.dueDate),
      },
    });
  }

  return { events, undated, counts };
}

/**
 * FullCalendar 초기 표시 날짜(YYYY-MM-DD)를 결정한다.
 * - 이번 달에 마감 과제가 있거나 카드가 없으면 오늘 날짜 반환
 * - 이번 달에는 없고 다른 달에 예정된 미제출 과제가 있으면 가장 가까운 과제의 날짜 반환
 */
export function getInitialCalendarDate(cards, nowMs = Date.now()) {
  const today = new Date(nowMs);
  const todayKey = toLocalDateKey(today);
  const currentMonthPrefix = todayKey.slice(0, 7);

  if (!Array.isArray(cards) || cards.length === 0) {
    return todayKey;
  }

  const hasInCurrentMonth = cards.some((card) => {
    const key = card?.dueDate ? toLocalDateKey(card.dueDate) : "";
    return key.startsWith(currentMonthPrefix);
  });
  if (hasInCurrentMonth) {
    return todayKey;
  }

  const upcoming = cards
    .filter((card) => {
      if (!card?.dueDate || card.submitted || card.column === "제출 완료") return false;
      const dueMs = Date.parse(card.dueDate);
      return !Number.isNaN(dueMs) && dueMs >= nowMs;
    })
    .sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate));

  if (upcoming.length > 0) {
    return toLocalDateKey(upcoming[0].dueDate);
  }

  return todayKey;
}
