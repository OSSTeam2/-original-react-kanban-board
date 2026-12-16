import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SUBMITTED_COLUMN,
  isSafeHttpUrl,
  isLmsCard,
  evaluateCardMove,
  applyCardMove,
  sanitizeCardEdit,
  getQuickMoveActions,
} from "../src/utils/cardRules.js";
import { syncLmsCards, mapCanvasAssignmentToLmsItem } from "../src/utils/lmsSync.js";
import { createCard, getDueStatus, isUrgentCard } from "../src/utils/data.js";

const HOUR_MS = 60 * 60 * 1000;

describe("F3-2 카드 이동 제어 규칙 (cardRules)", () => {
  it("미제출 LMS 카드는 '시작 전' ↔ '진행 중' 자유 이동이 허용된다", () => {
    const lmsCard = createCard({
      id: "lms-1",
      lmsId: "canvas-10-1",
      title: "오픈소스 과제 1",
      source: "lms",
      submitted: false,
      column: "시작 전",
    });

    const toInProgress = applyCardMove([lmsCard], "lms-1", "진행 중");
    assert.equal(toInProgress.moved, true);
    assert.equal(toInProgress.evaluation.code, "OK");
    assert.equal(toInProgress.cards[0].column, "진행 중");
    assert.equal(toInProgress.cards[0].submitted, false);

    const backToTodo = applyCardMove(toInProgress.cards, "lms-1", "시작 전");
    assert.equal(backToTodo.moved, true);
    assert.equal(backToTodo.cards[0].column, "시작 전");
    assert.equal(backToTodo.cards[0].submitted, false);
  });

  it("미제출 LMS 카드를 '제출 완료'로 수동 이동하면 차단되고 안전한 LMS URL만 반환한다", () => {
    const validCard = createCard({
      id: "lms-2",
      lmsId: "canvas-10-2",
      title: "미제출 과제",
      source: "lms",
      submitted: false,
      column: "진행 중",
      lmsUrl: "https://lms.handong.edu/courses/10/assignments/2",
    });

    const blocked = applyCardMove([validCard], "lms-2", SUBMITTED_COLUMN);
    assert.equal(blocked.moved, false);
    assert.equal(blocked.evaluation.allowed, false);
    assert.equal(blocked.evaluation.code, "LMS_UNSUBMITTED_TO_DONE");
    assert.equal(blocked.evaluation.lmsUrl, validCard.lmsUrl);
    assert.equal(blocked.cards[0].column, "진행 중");
    assert.equal(blocked.cards[0].submitted, false);

    const unsafeUrlCard = { ...validCard, lmsUrl: "javascript:alert(1)" };
    const unsafeEval = evaluateCardMove(unsafeUrlCard, SUBMITTED_COLUMN);
    assert.equal(isSafeHttpUrl(unsafeUrlCard.lmsUrl), false);
    assert.equal(unsafeEval.lmsUrl, "");
  });

  it("제출 완료 LMS 카드는 '진행 중'·'시작 전' 등 미제출 컬럼으로 되돌릴 수 없다", () => {
    const submittedLmsCard = createCard({
      id: "lms-3",
      lmsId: "canvas-10-3",
      title: "제출 완료 과제",
      source: "lms",
      submitted: true,
      column: SUBMITTED_COLUMN,
    });

    const toInProgress = applyCardMove([submittedLmsCard], "lms-3", "진행 중");
    assert.equal(toInProgress.moved, false);
    assert.equal(toInProgress.evaluation.code, "LMS_SUBMITTED_LOCKED");
    assert.equal(toInProgress.cards[0].column, SUBMITTED_COLUMN);

    const toTodo = evaluateCardMove(submittedLmsCard, "시작 전");
    assert.equal(toTodo.allowed, false);
    assert.equal(toTodo.code, "LMS_SUBMITTED_LOCKED");
  });

  it("직접 추가(manual) 카드는 '제출 완료' 이동 및 미제출 컬럼 역이동이 모두 허용된다", () => {
    const manualCard = createCard({
      id: "manual-1",
      title: "개인 학습 정리",
      source: "manual",
      submitted: false,
      column: "진행 중",
    });

    const toDone = applyCardMove([manualCard], "manual-1", SUBMITTED_COLUMN);
    assert.equal(toDone.moved, true);
    assert.equal(toDone.cards[0].column, SUBMITTED_COLUMN);
    assert.equal(toDone.cards[0].submitted, true);

    const backToInProgress = applyCardMove(toDone.cards, "manual-1", "진행 중");
    assert.equal(backToInProgress.moved, true);
    assert.equal(backToInProgress.cards[0].column, "진행 중");
    assert.equal(backToInProgress.cards[0].submitted, false);
  });

  it("동일 컬럼으로 이동 요청 시 변화 없이 SAME_COLUMN을 반환한다", () => {
    const card = createCard({
      id: "lms-4",
      lmsId: "canvas-10-4",
      title: "동일 컬럼 이동 테스트",
      source: "lms",
      submitted: false,
      column: "시작 전",
    });

    const result = applyCardMove([card], "lms-4", "시작 전");
    assert.equal(result.moved, false);
    assert.equal(result.evaluation.allowed, false);
    assert.equal(result.evaluation.code, "SAME_COLUMN");
    assert.equal(result.evaluation.reason, "");
  });

  it("sanitizeCardEdit는 미제출·제출 완료 LMS 카드의 source·submitted·column 변조를 차단한다", () => {
    const unsubmittedLms = createCard({
      id: "lms-5",
      lmsId: "canvas-10-5",
      title: "원본 제목",
      source: "lms",
      submitted: false,
      column: "진행 중",
    });

    const tamperedUnsubmitted = sanitizeCardEdit(unsubmittedLms, {
      title: "수정된 제목",
      source: "manual",
      lmsId: null,
      submitted: true,
      column: SUBMITTED_COLUMN,
    });
    assert.equal(tamperedUnsubmitted.title, "수정된 제목");
    assert.equal(tamperedUnsubmitted.source, "lms");
    assert.equal(tamperedUnsubmitted.lmsId, "canvas-10-5");
    assert.equal(tamperedUnsubmitted.submitted, false);
    assert.equal(tamperedUnsubmitted.column, "진행 중");

    const submittedLms = createCard({
      id: "lms-6",
      lmsId: "canvas-10-6",
      title: "완료 과제",
      source: "lms",
      submitted: true,
      column: SUBMITTED_COLUMN,
    });

    const tamperedSubmitted = sanitizeCardEdit(submittedLms, {
      description: "추가 메모",
      source: "manual",
      submitted: false,
      column: "시작 전",
    });
    assert.equal(tamperedSubmitted.description, "추가 메모");
    assert.equal(tamperedSubmitted.source, "lms");
    assert.equal(tamperedSubmitted.submitted, true);
    assert.equal(tamperedSubmitted.column, SUBMITTED_COLUMN);
  });

  it("sanitizeCardEdit는 직접 추가(manual) 카드의 완료 체크 토글과 컬럼 전환을 허용한다", () => {
    const manualCard = createCard({
      id: "manual-2",
      title: "수동 과제",
      source: "manual",
      submitted: false,
      column: "시작 전",
    });

    const markedDone = sanitizeCardEdit(manualCard, { submitted: true });
    assert.equal(markedDone.source, "manual");
    assert.equal(markedDone.lmsId, null);
    assert.equal(markedDone.submitted, true);
    assert.equal(markedDone.column, SUBMITTED_COLUMN);

    const unmarked = sanitizeCardEdit(markedDone, { submitted: false });
    assert.equal(unmarked.submitted, false);
    assert.equal(unmarked.column, "진행 중");
  });

  it("source가 'demo'인 예시 과제도 LMS 카드와 동일한 이동 제한·잠금 규칙을 따른다", () => {
    const demoUnsubmitted = createCard({
      id: "demo-1",
      title: "[예시] 미제출 과제",
      source: "demo",
      submitted: false,
      column: "시작 전",
    });
    const demoSubmitted = createCard({
      id: "demo-2",
      title: "[예시] 제출 완료 과제",
      source: "demo",
      submitted: true,
      column: SUBMITTED_COLUMN,
    });

    assert.equal(isLmsCard(demoUnsubmitted), true);
    assert.equal(evaluateCardMove(demoUnsubmitted, SUBMITTED_COLUMN).code, "LMS_UNSUBMITTED_TO_DONE");
    assert.equal(evaluateCardMove(demoSubmitted, "진행 중").code, "LMS_SUBMITTED_LOCKED");

    const sanitized = sanitizeCardEdit(demoUnsubmitted, {
      source: "manual",
      submitted: true,
      column: SUBMITTED_COLUMN,
    });
    assert.equal(sanitized.source, "demo");
    assert.equal(sanitized.submitted, false);
    assert.equal(sanitized.column, "시작 전");
  });

  it("getQuickMoveActions는 카드 유형과 컬럼에 맞는 모바일 빠른 이동 액션을 반환한다", () => {
    const lmsTodo = createCard({
      lmsId: "canvas-10-7",
      title: "시작 전 LMS",
      source: "lms",
      submitted: false,
      column: "시작 전",
    });
    const lmsInProgress = createCard({
      lmsId: "canvas-10-8",
      title: "진행 중 LMS",
      source: "lms",
      submitted: false,
      column: "진행 중",
    });
    const lmsSubmitted = createCard({
      lmsId: "canvas-10-9",
      title: "제출 완료 LMS",
      source: "lms",
      submitted: true,
      column: SUBMITTED_COLUMN,
    });
    const manualTodo = createCard({
      title: "수동 시작 전",
      source: "manual",
      submitted: false,
      column: "시작 전",
    });
    const manualDone = createCard({
      title: "수동 완료",
      source: "manual",
      submitted: true,
      column: SUBMITTED_COLUMN,
    });

    const todoActions = getQuickMoveActions(lmsTodo);
    assert.equal(todoActions.length, 2);
    assert.deepEqual(
      todoActions.map((a) => [a.targetColumn, a.blocked]),
      [
        ["진행 중", false],
        [SUBMITTED_COLUMN, true],
      ]
    );

    const inProgressActions = getQuickMoveActions(lmsInProgress);
    assert.deepEqual(
      inProgressActions.map((a) => [a.targetColumn, a.blocked]),
      [
        ["시작 전", false],
        [SUBMITTED_COLUMN, true],
      ]
    );

    assert.deepEqual(getQuickMoveActions(lmsSubmitted), []);

    assert.deepEqual(
      getQuickMoveActions(manualTodo).map((a) => [a.targetColumn, a.blocked]),
      [
        ["진행 중", false],
        [SUBMITTED_COLUMN, false],
      ]
    );

    assert.deepEqual(
      getQuickMoveActions(manualDone).map((a) => [a.targetColumn, a.blocked]),
      [["진행 중", false]]
    );
  });
});

describe("F3-1 & F3-2 LMS 동기화 및 제출 자동 반영 (lmsSync)", () => {
  it("재동기화 시 사용자가 옮겨 둔 미제출 LMS 카드 위치와 수동 추가 카드가 보존된다", () => {
    const existingLms = createCard({
      id: "c-lms",
      lmsId: "canvas-20-1",
      title: "초기 제목",
      source: "lms",
      submitted: false,
      column: "진행 중",
    });
    const existingManual = createCard({
      id: "c-manual",
      title: "직접 추가한 발표 준비",
      source: "manual",
      submitted: false,
      column: "시작 전",
    });

    const { cards, stats } = syncLmsCards(
      [existingLms, existingManual],
      [
        {
          lmsId: "canvas-20-1",
          title: "갱신된 과제 제목",
          course: "오픈소스 스튜디오",
          submitted: false,
          column: "시작 전",
        },
      ]
    );

    assert.equal(stats.updated, 1);
    assert.equal(stats.preserved, 1);
    assert.equal(stats.autoCompleted, 0);
    assert.equal(cards.length, 2);

    const syncedLms = cards.find((c) => c.lmsId === "canvas-20-1");
    const keptManual = cards.find((c) => c.id === "c-manual");
    assert.equal(syncedLms.title, "갱신된 과제 제목");
    assert.equal(syncedLms.column, "진행 중");
    assert.equal(keptManual.title, "직접 추가한 발표 준비");
  });

  it("LMS에서 제출 상태가 true로 바뀌어 동기화되면 '제출 완료' 컬럼으로 자동 이동한다", () => {
    const existingLms = createCard({
      id: "c-lms-2",
      lmsId: "canvas-20-2",
      title: "최종 보고서",
      source: "lms",
      submitted: false,
      column: "진행 중",
    });

    const { cards, stats } = syncLmsCards(
      [existingLms],
      [
        {
          lmsId: "canvas-20-2",
          title: "최종 보고서",
          submitted: true,
        },
      ]
    );

    assert.equal(stats.autoCompleted, 1);
    assert.equal(cards[0].column, SUBMITTED_COLUMN);
    assert.equal(cards[0].submitted, true);
  });

  it("mapCanvasAssignmentToLmsItem은 graded·pending_review·unsubmitted 상태를 정확히 매핑한다", () => {
    const course = { id: 501, name: "오픈소스 스튜디오" };

    const graded = mapCanvasAssignmentToLmsItem(course, {
      id: 1,
      name: "1차 과제",
      description: "<p>HTML <strong>태그</strong> 제거 테스트</p>",
      due_at: "2026-12-10T14:59:00Z",
      html_url: "https://lms.handong.edu/courses/501/assignments/1",
      submission: { workflow_state: "graded" },
    });
    assert.equal(graded.lmsId, "canvas-501-1");
    assert.equal(graded.submitted, true);
    assert.equal(graded.priority, "low");
    assert.equal(graded.description, "HTML 태그 제거 테스트");

    const pendingReview = mapCanvasAssignmentToLmsItem(course, {
      id: 2,
      name: "2차 과제",
      submission: { workflow_state: "pending_review" },
    });
    assert.equal(pendingReview.submitted, true);

    const unsubmitted = mapCanvasAssignmentToLmsItem(course, {
      id: 3,
      name: "3차 과제",
      submission: { workflow_state: "unsubmitted" },
    });
    assert.equal(unsubmitted.submitted, false);
    assert.equal(unsubmitted.priority, "medium");
  });
});

describe("마감일 상태 및 48시간 마감 임박 경계값 (data)", () => {
  it("마감 1시간 경과(-1h) 미제출 카드는 overdue이며 48시간 임박 필터에서 제외된다", () => {
    const dueDate = new Date(Date.now() - 1 * HOUR_MS).toISOString();
    const status = getDueStatus(dueDate, false);

    assert.equal(status.urgency, "overdue");
    assert.equal(status.label, "마감 초과");
    assert.equal(isUrgentCard({ dueDate, submitted: false, column: "진행 중" }), false);
  });

  it("마감 1시간 전(+1h) 미제출 카드는 urgent(D-Day)이며 48시간 임박 필터에 포함된다", () => {
    const dueDate = new Date(Date.now() + 1 * HOUR_MS).toISOString();
    const status = getDueStatus(dueDate, false);

    assert.equal(status.urgency, "urgent");
    assert.ok(status.label.startsWith("D-Day"));
    assert.equal(isUrgentCard({ dueDate, submitted: false, column: "시작 전" }), true);
  });

  it("마감 47시간 전(+47h) 미제출 카드는 soon(D-1)이며 48시간 임박 필터에 포함된다", () => {
    const dueDate = new Date(Date.now() + 47 * HOUR_MS).toISOString();
    const status = getDueStatus(dueDate, false);

    assert.equal(status.urgency, "soon");
    assert.ok(status.label.startsWith("D-1"));
    assert.equal(isUrgentCard({ dueDate, submitted: false, column: "시작 전" }), true);
  });

  it("마감 49시간 전(+49h) 미제출 카드는 48시간 경계를 초과해 임박 필터에서 제외된다", () => {
    const dueDate = new Date(Date.now() + 49 * HOUR_MS).toISOString();
    const status = getDueStatus(dueDate, false);

    assert.ok(status.diffHours > 48);
    assert.ok(status.label.startsWith("D-"));
    assert.equal(isUrgentCard({ dueDate, submitted: false, column: "시작 전" }), false);
  });

  it("마감 1시간 전(+1h)이라도 제출 완료 카드는 submitted 상태이며 48시간 임박 필터에서 제외된다", () => {
    const dueDate = new Date(Date.now() + 1 * HOUR_MS).toISOString();
    const status = getDueStatus(dueDate, true);

    assert.equal(status.urgency, "submitted");
    assert.equal(status.label, "제출 완료");
    assert.equal(isUrgentCard({ dueDate, submitted: true, column: SUBMITTED_COLUMN }), false);
  });
});

it("직접 추가한 카드는 완료 시각을 기록하고 다시 진행하면 지운다", () => {
  const manual = createCard({ id: "m", title: "직접 추가" });
  const [done] = applyCardMove([manual], "m", SUBMITTED_COLUMN).cards;
  assert.equal(Number.isFinite(Date.parse(done.submittedAt)), true);
  assert.equal(sanitizeCardEdit(done, { title: "제목 변경" }).submittedAt, done.submittedAt);
  assert.equal(applyCardMove([done], "m", "진행 중").cards[0].submittedAt, "");
  assert.equal(sanitizeCardEdit(done, { submitted: false }).submittedAt, "");
});
