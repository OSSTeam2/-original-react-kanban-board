import { getDueStatus, isUrgentCard } from "./data.js";

export const DDAY_OPTIONS = [
  { days: 1, hours: 24, shortLabel: "D-1", label: "D-1 (24시간)", filterLabel: "24시간 내 마감" },
  { days: 2, hours: 48, shortLabel: "D-2", label: "D-2 (48시간)", filterLabel: "48시간 내 마감" },
  { days: 3, hours: 72, shortLabel: "D-3", label: "D-3 (72시간)", filterLabel: "3일 내 마감" },
  { days: 7, hours: 168, shortLabel: "D-7", label: "D-7 (7일)", filterLabel: "7일 내 마감" },
];

export const DEFAULT_ALERT_DAYS = 2;

export const DEFAULT_ALERT_SETTINGS = {
  thresholdDays: DEFAULT_ALERT_DAYS,
  browserEnabled: true,
};

export function sanitizeAlertDays(days) {
  const parsed = Number(days);
  if (!Number.isFinite(parsed)) return DEFAULT_ALERT_DAYS;
  const rounded = Math.round(parsed);
  if (rounded < 1) return 1;
  if (rounded > 30) return 30;
  return rounded;
}

export function getThresholdHours(thresholdDays = DEFAULT_ALERT_DAYS) {
  return sanitizeAlertDays(thresholdDays) * 24;
}

export function getUrgentFilterLabel(thresholdDays = DEFAULT_ALERT_DAYS) {
  const safeDays = sanitizeAlertDays(thresholdDays);
  const preset = DDAY_OPTIONS.find((opt) => opt.days === safeDays);
  if (preset) return preset.filterLabel;
  return `${safeDays}일 내 마감`;
}

/**
 * 카드별 중복 브라우저 알림 방지 키
 * - 같은 카드·같은 마감일·같은 D-Day 기준에서는 새로고침 시 중복 팝업을 막는다.
 * - 마감일이 변경되거나 D-Day 기준이 바뀌면 새 알림 대상으로 인식한다.
 */
export function getAlertNotificationKey(card, thresholdDays = DEFAULT_ALERT_DAYS) {
  const baseId = card?.lmsId || card?.id || "unknown";
  const safeDays = sanitizeAlertDays(thresholdDays);
  return `${baseId}::${card?.dueDate || ""}::D-${safeDays}`;
}

/**
 * 설정한 D-Day 기준(시간) 이내의 미제출·미경과 마감 임박 과제를
 * 가장 급한 순(마감 임박순)으로 반환한다.
 */
export function getUpcomingAlertCards(
  cards,
  thresholdHours = 48,
  nowMs = Date.now()
) {
  if (!Array.isArray(cards)) return [];
  const safeHours =
    Number.isFinite(thresholdHours) && thresholdHours > 0 ? thresholdHours : 48;

  return cards
    .filter((card) => isUrgentCard(card, safeHours, nowMs))
    .sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate));
}

/**
 * 이미 알림을 보낸 키(notifiedMap)를 제외하고 새로 알림을 띄워야 할 카드만 추출한다.
 */
export function selectUnnotifiedAlerts(
  alertCards,
  notifiedMap = {},
  thresholdDays = DEFAULT_ALERT_DAYS
) {
  if (!Array.isArray(alertCards) || alertCards.length === 0) return [];
  const safeMap = notifiedMap && typeof notifiedMap === "object" ? notifiedMap : {};
  return alertCards.filter((card) => !safeMap[getAlertNotificationKey(card, thresholdDays)]);
}

/**
 * 여러 임박 과제가 동시에 발견되어도 OS 팝업 폭탄이 되지 않도록
 * 단일/요약 Notification 페이로드를 생성한다.
 */
export function buildBrowserNotificationPayload(
  newAlertCards,
  thresholdDays = DEFAULT_ALERT_DAYS,
  nowMs = Date.now()
) {
  if (!Array.isArray(newAlertCards) || newAlertCards.length === 0) return null;
  const safeDays = sanitizeAlertDays(thresholdDays);
  const first = newAlertCards[0];
  const firstDue = getDueStatus(first.dueDate, false, nowMs);

  if (newAlertCards.length === 1) {
    return {
      title: `[마감 임박] ${first.title}`,
      body: `${first.course || "과목 미지정"} · ${firstDue.label} (${firstDue.formattedDate})`,
      tag: `lms-kanban-alert-${getAlertNotificationKey(first, safeDays)}`,
    };
  }

  return {
    title: `[마감 임박] 과제 ${newAlertCards.length}건 (D-${safeDays} 이내)`,
    body: `가장 급한 과제: ${first.title} (${firstDue.label}) 외 ${newAlertCards.length - 1}건`,
    tag: `lms-kanban-alert-batch-D-${safeDays}-${newAlertCards.length}`,
  };
}

/**
 * localStorage 알림 기록이 무한히 커지지 않도록 최근 키만 유지한다.
 */
export function mergeNotifiedKeys(existingMap = {}, newCards = [], thresholdDays = DEFAULT_ALERT_DAYS, nowIso = new Date().toISOString()) {
  const next = { ...(existingMap && typeof existingMap === "object" ? existingMap : {}) };
  for (const card of newCards) {
    next[getAlertNotificationKey(card, thresholdDays)] = nowIso;
  }

  const entries = Object.entries(next);
  if (entries.length <= 200) return next;

  entries.sort((a, b) => String(b[1]).localeCompare(String(a[1])));
  return Object.fromEntries(entries.slice(0, 200));
}
