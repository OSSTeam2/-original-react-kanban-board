import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createCard, getDueStatus, getDemoLmsItems, isUrgentCard, resolveDemoBaseTime } from "../src/utils/data.js";
import {
  buildBrowserNotificationPayload,
  getAlertNotificationKey,
  getThresholdHours,
  getUpcomingAlertCards,
  getUrgentBannerSummary,
  getUrgentFilterLabel,
  mergeNotifiedKeys,
  selectUnnotifiedAlerts,
} from "../src/utils/deadlineAlerts.js";
import {
  getCalendarCardTone,
  getInitialCalendarDate,
  mapCardsToFullCalendarEvents,
} from "../src/utils/calendarView.js";

const HOUR_MS = 60 * 60 * 1000;
const BASE_NOW = new Date(2026, 11, 10, 15, 0, 0).getTime();

const dueIn = (hours) => new Date(BASE_NOW + hours * HOUR_MS).toISOString();

describe("D-Day 설정 및 마감 알림 (deadlineAlerts)", () => {
  it("D-Day 기준(D-1/D-3/D-7)에 따라 임박 필터와 알림 대상이 동적으로 연동된다", () => {
    const cards = [
      createCard({ id: "c12", title: "12시간 뒤", dueDate: dueIn(12), submitted: false }),
      createCard({ id: "c60", title: "60시간 뒤", dueDate: dueIn(60), submitted: false }),
      createCard({ id: "c120", title: "5일 뒤", dueDate: dueIn(120), submitted: false }),
      createCard({ id: "done", title: "완료", dueDate: dueIn(5), submitted: true, column: "제출 완료" }),
      createCard({ id: "over", title: "초과", dueDate: dueIn(-10), submitted: false }),
    ];

    assert.equal(getUrgentFilterLabel(7), "7일 내 마감");
    assert.equal(isUrgentCard(cards[1], 48, BASE_NOW), false);
    assert.equal(isUrgentCard(cards[1], 72, BASE_NOW), true);

    assert.deepEqual(
      getUpcomingAlertCards(cards, getThresholdHours(1), BASE_NOW).map((c) => c.id),
      ["c12"]
    );
    assert.deepEqual(
      getUpcomingAlertCards(cards, getThresholdHours(3), BASE_NOW).map((c) => c.id),
      ["c12", "c60"]
    );
    assert.deepEqual(
      getUpcomingAlertCards(cards, getThresholdHours(7), BASE_NOW).map((c) => c.id),
      ["c12", "c60", "c120"]
    );
  });

  it("이미 알린 카드는 중복 발송에서 제외되고, 마감일 변경 시 다시 알림 대상이 된다", () => {
    const cardA = createCard({ id: "a", lmsId: "canvas-1", title: "과제 A", dueDate: dueIn(10), submitted: false });
    const cardB = createCard({ id: "b", lmsId: "canvas-2", title: "과제 B", dueDate: dueIn(20), submitted: false });

    const notified = mergeNotifiedKeys({}, [cardA], 2, "2026-12-10T06:00:00.000Z");
    assert.ok(notified[getAlertNotificationKey(cardA, 2)]);
    assert.deepEqual(selectUnnotifiedAlerts([cardA, cardB], notified, 2).map((c) => c.id), ["b"]);

    const rescheduled = { ...cardA, dueDate: dueIn(15) };
    assert.equal(selectUnnotifiedAlerts([rescheduled], notified, 2).length, 1);

    const payload = buildBrowserNotificationPayload([cardA, cardB], 2, BASE_NOW);
    assert.match(payload.title, /과제 2건/);
    assert.match(payload.body, /외 1건/);
  });

  it("상단 자동 마감 배너는 D-1(24h) 긴급과 D-3(72h) 임박만 2단계로 선별하고 3일 초과는 숨긴다", () => {
    const d1 = createCard({ id: "d1", title: "오늘 마감 과제", dueDate: dueIn(10), submitted: false });
    const d3 = createCard({ id: "d3", title: "3일 내 과제", dueDate: dueIn(60), submitted: false });
    const d5 = createCard({ id: "d5", title: "5일 뒤 과제", dueDate: dueIn(120), submitted: false });
    const done = createCard({ id: "done", title: "제출 완료", dueDate: dueIn(4), submitted: true, column: "제출 완료" });
    const over = createCard({ id: "over", title: "마감 초과", dueDate: dueIn(-5), submitted: false });

    const critical = getUrgentBannerSummary([d5, d3, d1, done, over], BASE_NOW);
    assert.equal(critical.tier, "critical");
    assert.equal(critical.topCard.id, "d1");
    assert.equal(critical.within24hCount, 1);
    assert.equal(critical.within72hCount, 2);

    const warning = getUrgentBannerSummary([d5, d3, done, over], BASE_NOW);
    assert.equal(warning.tier, "warning");
    assert.equal(warning.topCard.id, "d3");
    assert.equal(warning.within24hCount, 0);
    assert.equal(warning.within72hCount, 1);

    assert.equal(getUrgentBannerSummary([d5, done, over], BASE_NOW), null);
  });
});

describe("FullCalendar 이벤트 매핑 (calendarView)", () => {
  it("카드 상태별 가로 막대 이벤트 변환과 D-Day 연동, 미정 카드 분리가 정확하다", () => {
    const future = createCard({ id: "f", title: "5일 뒤", dueDate: dueIn(120), submitted: false });
    const cards = [
      createCard({ id: "u", title: "임박", dueDate: dueIn(20), submitted: false }),
      future,
      createCard({ id: "o", title: "초과", dueDate: dueIn(-24), submitted: false }),
      createCard({ id: "d", title: "완료", dueDate: dueIn(30), submitted: true, column: "제출 완료" }),
      createCard({ id: "n", title: "미정", dueDate: "", submitted: false }),
    ];

    const { events, undated, counts } = mapCardsToFullCalendarEvents(cards, 48, BASE_NOW);
    assert.equal(events.length, 4);
    assert.deepEqual(undated.map((c) => c.id), ["n"]);
    assert.deepEqual(counts, { total: 4, urgent: 1, overdue: 1, normal: 1, submitted: 1 });
    assert.equal(events[0].display, "block");
    assert.equal(events[0].end, events[0].start);
    assert.equal(getCalendarCardTone(future, 48, BASE_NOW), "normal");
    assert.equal(getCalendarCardTone(future, 168, BASE_NOW), "urgent");
  });

  it("예시 과제는 오늘·며칠 뒤·다음 주 마감을 포함하고, 지난 날짜의 demoStartedAt은 오늘 기준으로 갱신된다", () => {
    const items = getDemoLmsItems(BASE_NOW);
    const unsubmittedOffsets = items
      .filter((item) => !item.submitted)
      .map((item) => Math.floor((Date.parse(item.dueDate) - BASE_NOW) / (24 * HOUR_MS)));

    assert.ok(unsubmittedOffsets.some((d) => d === 0)); // 오늘 마감(임박 알림)
    assert.ok(unsubmittedOffsets.some((d) => d >= 1 && d <= 5)); // 며칠 뒤 마감
    assert.ok(unsubmittedOffsets.some((d) => d >= 7)); // 다음 주 마감

    const sameDayMorning = new Date(2026, 11, 10, 9, 0, 0).toISOString();
    assert.equal(resolveDemoBaseTime(sameDayMorning, BASE_NOW), sameDayMorning);

    const lastWeek = new Date(2026, 11, 4, 10, 0, 0).toISOString();
    assert.equal(resolveDemoBaseTime(lastWeek, BASE_NOW), new Date(BASE_NOW).toISOString());
  });

  it("현재 달에 일정이 없으면 가장 가까운 예정 과제의 날짜를 초기 달로 선택한다", () => {
    const janCard = createCard({
      id: "jan",
      title: "1월 과제",
      dueDate: new Date(2027, 0, 5, 23, 59, 0).toISOString(),
      submitted: false,
    });
    assert.equal(getInitialCalendarDate([janCard], BASE_NOW), "2027-01-05");
    assert.equal(getInitialCalendarDate([], BASE_NOW), "2026-12-10");
  });
});

it("1시간 미만의 남은 시간은 분 단위로 표시하고 경계의 마감 판정을 보존한다", () => {
  for (const [seconds, label] of [
    [3600, "D-Day (1h)"],
    [3599, "마감까지 59분"],
    [3540, "마감까지 59분"],
    [900, "마감까지 15분"],
    [60, "마감까지 1분"],
    [59, "마감까지 1분 미만"],
    [-1, "마감 초과"],
  ]) {
    const dueDate = new Date(BASE_NOW + seconds * 1000).toISOString();
    assert.equal(getDueStatus(dueDate, false, BASE_NOW).label, label);
    assert.equal(isUrgentCard({ dueDate }, 48, BASE_NOW), seconds >= 0);
    assert.equal(getDueStatus(dueDate, true, BASE_NOW).label, "제출 완료");
  }
});
