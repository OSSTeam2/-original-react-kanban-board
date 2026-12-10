import { getCourseColor, getDueStatus } from "./data.js";

export function toLocalDateKey(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatTimeHHMM(isoString) {
  const d = new Date(isoString);
  if (!isoString || Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function getCalendarCardTone(card, urgentThresholdHours = 48, nowMs = Date.now()) {
  const isSubmitted = Boolean(card?.submitted || card?.column === "제출 완료");
  const status = getDueStatus(card?.dueDate, isSubmitted, nowMs);
  if (isSubmitted) return "submitted";
  if (status.urgency === "overdue") return "overdue";
  if (status.diffHours >= 0 && status.diffHours <= urgentThresholdHours) return "urgent";
  return "normal";
}

const TONE_PALETTE = {
  urgent: { backgroundColor: "#382815", borderColor: "#f59e0b", textColor: "#ffba74" },
  overdue: { backgroundColor: "#3d1719", borderColor: "#f85149", textColor: "#ffa198" },
  submitted: { backgroundColor: "#12261e", borderColor: "#3fb950", textColor: "#7ee787" },
};

export function mapCardsToFullCalendarEvents(cards, urgentThresholdHours = 48, nowMs = Date.now()) {
  const events = [];
  const undated = [];
  const counts = { total: 0, urgent: 0, overdue: 0, normal: 0, submitted: 0 };

  for (const card of cards || []) {
    if (!card || !card.dueDate || Number.isNaN(Date.parse(card.dueDate))) {
      if (card) undated.push(card);
      continue;
    }

    const tone = getCalendarCardTone(card, urgentThresholdHours, nowMs);
    const course = card.course || "기타 과목";
    const courseColor = getCourseColor(course);
    const colors =
      TONE_PALETTE[tone] || {
        backgroundColor: "#1b2432",
        borderColor: courseColor,
        textColor: "#e6edf3",
      };

    counts.total += 1;
    counts[tone] += 1;

    events.push({
      id: card.id,
      title: card.title,
      start: card.dueDate,
      end: card.dueDate,
      allDay: false,
      display: "block",
      ...colors,
      classNames: ["lms-fc-event", `lms-fc-event--${tone}`],
      extendedProps: { card, tone, course, dueTime: formatTimeHHMM(card.dueDate) },
    });
  }

  return { events, undated, counts };
}

export function getInitialCalendarDate(cards, nowMs = Date.now()) {
  const todayKey = toLocalDateKey(nowMs);
  if (!Array.isArray(cards) || cards.length === 0) return todayKey;

  const monthPrefix = todayKey.slice(0, 7);
  if (cards.some((c) => c?.dueDate && toLocalDateKey(c.dueDate).startsWith(monthPrefix))) {
    return todayKey;
  }

  const nextUpcoming = cards
    .filter((c) => !c?.submitted && c?.column !== "제출 완료" && Date.parse(c?.dueDate) >= nowMs)
    .sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate))[0];

  return nextUpcoming ? toLocalDateKey(nextUpcoming.dueDate) : todayKey;
}
