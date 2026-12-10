import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createCard, isUrgentCard } from "../src/utils/data.js";
import {
  getAlertNotificationKey,
  getThresholdHours,
  getUpcomingAlertCards,
  getUrgentFilterLabel,
  selectUnnotifiedAlerts,
  buildBrowserNotificationPayload,
  mergeNotifiedKeys,
  sanitizeAlertDays,
} from "../src/utils/deadlineAlerts.js";
import {
  getCalendarCardTone,
  getInitialCalendarDate,
  mapCardsToFullCalendarEvents,
} from "../src/utils/calendarView.js";

const HOUR_MS = 60 * 60 * 1000;
const BASE_NOW = new Date(2026, 11, 10, 15, 0, 0).getTime(); // 2026-12-10 15:00 local

describe("사용자 D-Day 설정 및 2단계 마감 알림 (deadlineAlerts)", () => {
  it("D-Day 설정값(D-1/D-2/D-3/D-7)에 따라 임박 필터와 알림 대상이 동적으로 연동된다", () => {
    const due12h = createCard({
      id: "c-12h",
      lmsId: "canvas-1-1",
      title: "12시간 뒤 과제",
      dueDate: new Date(BASE_NOW + 12 * HOUR_MS).toISOString(),
      submitted: false,
      column: "진행 중",
    });
    const due60h = createCard({
      id: "c-60h",
      lmsId: "canvas-1-2",
      title: "60시간 뒤 과제",
      dueDate: new Date(BASE_NOW + 60 * HOUR_MS).toISOString(),
      submitted: false,
      column: "시작 전",
    });
    const due120h = createCard({
      id: "c-120h",
      lmsId: "canvas-1-3",
      title: "5일 뒤 과제",
      dueDate: new Date(BASE_NOW + 120 * HOUR_MS).toISOString(),
      submitted: false,
      column: "시작 전",
    });
    const submittedSoon = createCard({
      id: "c-done",
      lmsId: "canvas-1-4",
      title: "제출 완료 과제",
      dueDate: new Date(BASE_NOW + 5 * HOUR_MS).toISOString(),
      submitted: true,
      column: "제출 완료",
    });
    const overdue = createCard({
      id: "c-over",
      lmsId: "canvas-1-5",
      title: "마감 초과 과제",
      dueDate: new Date(BASE_NOW - 10 * HOUR_MS).toISOString(),
      submitted: false,
      column: "시작 전",
    });

    const allCards = [due120h, overdue, due60h, submittedSoon, due12h];

    assert.equal(getThresholdHours(1), 24);
    assert.equal(getThresholdHours(3), 72);
    assert.equal(getThresholdHours(7), 168);
    assert.equal(getUrgentFilterLabel(7), "7일 내 마감");
    assert.equal(sanitizeAlertDays("invalid"), 2);

    assert.equal(isUrgentCard(due60h, 48, BASE_NOW), false);
    assert.equal(isUrgentCard(due60h, 72, BASE_NOW), true);

    const d1Alerts = getUpcomingAlertCards(allCards, getThresholdHours(1), BASE_NOW);
    assert.deepEqual(
      d1Alerts.map((c) => c.id),
      ["c-12h"]
    );

    const d3Alerts = getUpcomingAlertCards(allCards, getThresholdHours(3), BASE_NOW);
    assert.deepEqual(
      d3Alerts.map((c) => c.id),
      ["c-12h", "c-60h"]
    );

    const d7Alerts = getUpcomingAlertCards(allCards, getThresholdHours(7), BASE_NOW);
    assert.deepEqual(
      d7Alerts.map((c) => c.id),
      ["c-12h", "c-60h", "c-120h"]
    );
  });

  it("이미 알림을 보낸 카드는 중복 발송에서 제외되고, 마감일 변경 시 다시 알림 대상이 된다", () => {
    const cardA = createCard({
      id: "a",
      lmsId: "canvas-9-1",
      title: "과제 A",
      dueDate: new Date(BASE_NOW + 10 * HOUR_MS).toISOString(),
      submitted: false,
    });
    const cardB = createCard({
      id: "b",
      lmsId: "canvas-9-2",
      title: "과제 B",
      dueDate: new Date(BASE_NOW + 20 * HOUR_MS).toISOString(),
      submitted: false,
    });

    const notified = mergeNotifiedKeys({}, [cardA], 2, "2026-12-10T06:00:00.000Z");
    assert.ok(notified[getAlertNotificationKey(cardA, 2)]);

    const unnotified = selectUnnotifiedAlerts([cardA, cardB], notified, 2);
    assert.deepEqual(
      unnotified.map((c) => c.id),
      ["b"]
    );

    const rescheduledA = {
      ...cardA,
      dueDate: new Date(BASE_NOW + 15 * HOUR_MS).toISOString(),
    };
    const afterReschedule = selectUnnotifiedAlerts([rescheduledA], notified, 2);
    assert.equal(afterReschedule.length, 1);

    const batchPayload = buildBrowserNotificationPayload([cardA, cardB], 2, BASE_NOW);
    assert.match(batchPayload.title, /과제 2건/);
    assert.match(batchPayload.body, /과제 A/);
    assert.match(batchPayload.body, /외 1건/);
  });
});

describe("FullCalendar 이벤트 매핑 유틸리티 (calendarView)", () => {
  it("mapCardsToFullCalendarEvents는 상태별 색상·가로 막대(block) 이벤트와 미정 카드를 정확히 변환한다", () => {
    const urgentCard = createCard({
      id: "u",
      title: "내일 마감 과제",
      course: "오픈소스 스튜디오",
      dueDate: new Date(BASE_NOW + 20 * HOUR_MS).toISOString(),
      submitted: false,
    });
    const futureCard = createCard({
      id: "f",
      title: "5일 뒤 과제",
      course: "알고리즘",
      dueDate: new Date(BASE_NOW + 120 * HOUR_MS).toISOString(),
      submitted: false,
    });
    const overdueCard = createCard({
      id: "o",
      title: "마감 초과 과제",
      course: "운영체제",
      dueDate: new Date(BASE_NOW - 24 * HOUR_MS).toISOString(),
      submitted: false,
    });
    const doneCard = createCard({
      id: "d",
      title: "제출 완료 과제",
      course: "데이터구조",
      dueDate: new Date(BASE_NOW + 30 * HOUR_MS).toISOString(),
      submitted: true,
      column: "제출 완료",
    });
    const undatedCard = createCard({
      id: "n",
      title: "마감일 미정 과제",
      dueDate: "",
      submitted: false,
    });

    const { events, undated, counts } = mapCardsToFullCalendarEvents(
      [urgentCard, futureCard, overdueCard, doneCard, undatedCard],
      48,
      BASE_NOW
    );

    assert.equal(events.length, 4);
    assert.deepEqual(
      undated.map((c) => c.id),
      ["n"]
    );
    assert.deepEqual(counts, {
      total: 4,
      urgent: 1,
      overdue: 1,
      normal: 1,
      submitted: 1,
    });

    const urgentEvt = events.find((e) => e.id === "u");
    assert.equal(urgentEvt.display, "block");
    assert.equal(urgentEvt.borderColor, "#f59e0b");
    assert.equal(urgentEvt.extendedProps.tone, "urgent");

    // D-7(168h) 기준에서는 5일 뒤 과제도 urgent로 전환된다
    assert.equal(getCalendarCardTone(futureCard, 48, BASE_NOW), "normal");
    assert.equal(getCalendarCardTone(futureCard, 168, BASE_NOW), "urgent");
  });

  it("getInitialCalendarDate는 현재 달에 일정이 없으면 가장 가까운 예정 과제의 날짜를 선택한다", () => {
    const nextMonthCard = createCard({
      id: "jan-1",
      title: "1월 과제",
      dueDate: new Date(2027, 0, 5, 23, 59, 0).toISOString(),
      submitted: false,
    });

    assert.equal(getInitialCalendarDate([nextMonthCard], BASE_NOW), "2027-01-05");
    assert.equal(getInitialCalendarDate([], BASE_NOW), "2026-12-10");
  });
});
