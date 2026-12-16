import { isUrgentCard } from "./data.js";

export const INITIAL_FILTERS = { course: "all", query: "", onlyUrgent: false };

export function matchesTitle(card, query) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  const title = typeof card.title === "string" ? card.title.toLowerCase() : "";
  const course = typeof card.course === "string" ? card.course.toLowerCase() : "";
  return title.includes(normalized) || course.includes(normalized);
}

function dueTime(card) {
  const timestamp = Date.parse(card.dueDate);
  return Number.isNaN(timestamp) ? Infinity : timestamp;
}

// 마감 필터를 켜기 전의 검색 범위로 건수를 계산한다. 알림 센터는 항상 전체 기준이다.
export function filterTasks(cards, filters, thresholdHours, nowMs) {
  const matching = cards.filter((card) =>
    (filters.course === "all" || card.course === filters.course) &&
    matchesTitle(card, filters.query)
  );
  const urgent = matching.filter((card) => isUrgentCard(card, thresholdHours, nowMs));
  return {
    filteredCards: (filters.onlyUrgent ? urgent : matching).sort((a, b) => dueTime(a) - dueTime(b)),
    urgentCount: urgent.length,
  };
}
