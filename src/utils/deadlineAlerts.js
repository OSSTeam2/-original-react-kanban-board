import { getDueStatus, isUrgentCard } from "./data.js";

export const DDAY_OPTIONS = [
  { days: 1, shortLabel: "D-1", label: "D-1 (24시간)", filterLabel: "24시간 내 마감" },
  { days: 2, shortLabel: "D-2", label: "D-2 (48시간)", filterLabel: "48시간 내 마감" },
  { days: 3, shortLabel: "D-3", label: "D-3 (72시간)", filterLabel: "3일 내 마감" },
  { days: 7, shortLabel: "D-7", label: "D-7 (7일)", filterLabel: "7일 내 마감" },
];

export const DEFAULT_ALERT_DAYS = 2;
export const DEFAULT_ALERT_SETTINGS = { thresholdDays: DEFAULT_ALERT_DAYS, browserEnabled: true };

export function sanitizeAlertDays(days) {
  const num = Number(days);
  if (!Number.isFinite(num)) return DEFAULT_ALERT_DAYS;
  return Math.min(30, Math.max(1, Math.round(num)));
}

export function getThresholdHours(thresholdDays = DEFAULT_ALERT_DAYS) {
  return sanitizeAlertDays(thresholdDays) * 24;
}

export function getUrgentFilterLabel(thresholdDays = DEFAULT_ALERT_DAYS) {
  const safeDays = sanitizeAlertDays(thresholdDays);
  return DDAY_OPTIONS.find((opt) => opt.days === safeDays)?.filterLabel || `${safeDays}일 내 마감`;
}

export function getAlertNotificationKey(card, thresholdDays = DEFAULT_ALERT_DAYS) {
  const baseId = card?.lmsId || card?.id || "unknown";
  return `${baseId}::${card?.dueDate || ""}::D-${sanitizeAlertDays(thresholdDays)}`;
}

export function getUpcomingAlertCards(cards, thresholdHours = 48, nowMs = Date.now()) {
  if (!Array.isArray(cards)) return [];
  const safeHours = Number.isFinite(thresholdHours) && thresholdHours > 0 ? thresholdHours : 48;
  return cards
    .filter((card) => isUrgentCard(card, safeHours, nowMs))
    .sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate));
}

// 상단 자동 마감 배너는 실제 긴박도가 높은 D-1(24h)·D-3(72h) 미제출 과제만 선별한다.
export function getUrgentBannerSummary(cards, nowMs = Date.now()) {
  const within72h = getUpcomingAlertCards(cards, 72, nowMs);
  if (within72h.length === 0) return null;

  const within24h = within72h.filter((card) => isUrgentCard(card, 24, nowMs));
  const tier = within24h.length > 0 ? "critical" : "warning";
  const topCard = within72h[0];
  const signature = `${tier}:${within72h.map((card) => `${card.id}@${card.dueDate}`).join(",")}`;

  return {
    tier,
    topCard,
    within24hCount: within24h.length,
    within72hCount: within72h.length,
    signature,
  };
}

export function selectUnnotifiedAlerts(alertCards, notifiedMap = {}, thresholdDays = DEFAULT_ALERT_DAYS) {
  if (!Array.isArray(alertCards)) return [];
  const map = notifiedMap && typeof notifiedMap === "object" ? notifiedMap : {};
  return alertCards.filter((card) => !map[getAlertNotificationKey(card, thresholdDays)]);
}

export function buildBrowserNotificationPayload(newAlertCards, thresholdDays = DEFAULT_ALERT_DAYS, nowMs = Date.now()) {
  if (!Array.isArray(newAlertCards) || newAlertCards.length === 0) return null;
  const safeDays = sanitizeAlertDays(thresholdDays);
  const first = newAlertCards[0];
  const due = getDueStatus(first.dueDate, false, nowMs);

  if (newAlertCards.length === 1) {
    return {
      title: `[마감 임박] ${first.title}`,
      body: `${first.course || "과목 미지정"} · ${due.label} (${due.formattedDate})`,
      tag: `lms-kanban-${getAlertNotificationKey(first, safeDays)}`,
    };
  }

  return {
    title: `[마감 임박] 과제 ${newAlertCards.length}건 (D-${safeDays} 이내)`,
    body: `가장 급한 과제: ${first.title} (${due.label}) 외 ${newAlertCards.length - 1}건`,
    tag: `lms-kanban-batch-D-${safeDays}-${newAlertCards.length}`,
  };
}

export function mergeNotifiedKeys(existingMap = {}, newCards = [], thresholdDays = DEFAULT_ALERT_DAYS, nowIso = new Date().toISOString()) {
  const next = { ...(existingMap && typeof existingMap === "object" ? existingMap : {}) };
  for (const card of newCards) {
    next[getAlertNotificationKey(card, thresholdDays)] = nowIso;
  }
  return next;
}
