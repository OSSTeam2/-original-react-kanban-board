import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createCard, getDemoLmsItems } from "../src/utils/data.js";
import { mapCanvasAssignmentToLmsItem, syncLmsCards } from "../src/utils/lmsSync.js";
import { getCardScoreInfo, summarizeCardScores } from "../src/utils/scoreUtils.js";

describe("Canvas API 점수 매핑 및 재동기화 갱신 (lmsSync)", () => {
  it("mapCanvasAssignmentToLmsItem은 점수·배점·등급·지각 여부를 정확히 매핑하고 재동기화 시 최신화한다", () => {
    const course = { id: 101, name: "오픈소스 스튜디오" };
    const graded = mapCanvasAssignmentToLmsItem(course, {
      id: 10,
      name: "1차 보고서",
      points_possible: 20,
      grading_type: "points",
      submission: {
        workflow_state: "graded",
        score: 18.5,
        grade: "18.5",
        submitted_at: "2026-10-25T12:15:00Z",
        late: false,
      },
    });

    assert.equal(graded.pointsPossible, 20);
    assert.equal(graded.score, 18.5);
    assert.equal(graded.grade, "18.5");
    assert.equal(graded.submittedAt, "2026-10-25T12:15:00Z");
    assert.equal(graded.late, false);

    const existing = createCard({
      id: "c1",
      lmsId: graded.lmsId,
      title: "1차 보고서",
      source: "lms",
      submitted: true,
      column: "제출 완료",
      pointsPossible: 20,
      score: null,
    });

    const { cards } = syncLmsCards([existing], [graded]);
    assert.equal(cards[0].score, 18.5);
    assert.equal(cards[0].pointsPossible, 20);
  });
});

describe("카드별 점수 표시 및 누적 점수 요약 (scoreUtils)", () => {
  it("points·pass_fail·채점 대기·배점·수동 카드의 표시 라벨과 톤을 정확히 판별한다", () => {
    const high = createCard({ title: "A", source: "lms", submitted: true, pointsPossible: 20, score: 19 });
    const mid = createCard({ title: "B", source: "lms", submitted: true, pointsPossible: 20, score: 14 });
    const low = createCard({ title: "C", source: "lms", submitted: true, pointsPossible: 20, score: 8 });
    const pass = createCard({
      title: "P",
      source: "lms",
      submitted: true,
      gradingType: "pass_fail",
      grade: "complete",
    });
    const pending = createCard({ title: "W", source: "lms", submitted: true, pointsPossible: 15, score: null });
    const zeroPointSubmitted = createCard({ title: "Z", source: "lms", submitted: true, pointsPossible: 0, score: null });
    const notGraded = createCard({ title: "N", source: "lms", submitted: true, gradingType: "not_graded", score: null });
    const possible = createCard({ title: "U", source: "lms", submitted: false, pointsPossible: 25, score: null });
    const manual = createCard({ title: "M", source: "manual", submitted: false });

    assert.deepEqual(getCardScoreInfo(high), {
      status: "graded",
      label: "19 / 20점",
      scoreText: "19",
      possibleText: "20",
      percent: 95,
      tone: "high",
    });
    assert.deepEqual(getCardScoreInfo(mid), {
      status: "graded",
      label: "14 / 20점",
      scoreText: "14",
      possibleText: "20",
      percent: 70,
      tone: "mid",
    });
    assert.deepEqual(getCardScoreInfo(low), {
      status: "graded",
      label: "8 / 20점",
      scoreText: "8",
      possibleText: "20",
      percent: 40,
      tone: "low",
    });
    assert.deepEqual(getCardScoreInfo(pass), { status: "graded", label: "통과 (Pass)", tone: "high" });
    assert.deepEqual(getCardScoreInfo(pending), { status: "pending", label: "채점 대기 · 15점", tone: "pending" });
    assert.equal(getCardScoreInfo(zeroPointSubmitted), null);
    assert.equal(getCardScoreInfo(notGraded), null);
    assert.deepEqual(getCardScoreInfo(possible), { status: "possible", label: "배점 25점", tone: "possible" });
    assert.equal(getCardScoreInfo(manual), null);
  });

  it("summarizeCardScores는 최종 성적 미반영(omitFromFinalGrade) 과제를 제외하고 누적 점수와 백분율을 정확히 집계한다", () => {
    const cards = [
      createCard({ title: "1", source: "lms", submitted: true, pointsPossible: 20, score: 18.5 }),
      createCard({ title: "2", source: "lms", submitted: true, pointsPossible: 30, score: 27 }),
      createCard({
        title: "미반영 연습과제",
        source: "lms",
        submitted: true,
        pointsPossible: 100,
        score: 0,
        omitFromFinalGrade: true,
      }),
      createCard({ title: "3", source: "lms", submitted: true, pointsPossible: 10, score: null }),
      createCard({ title: "무배점 제출", source: "lms", submitted: true, pointsPossible: 0, score: null }),
      createCard({ title: "4", source: "lms", submitted: false, pointsPossible: 20, score: null }),
    ];

    assert.deepEqual(summarizeCardScores(cards), {
      gradedCount: 2,
      pendingCount: 1,
      omittedCount: 1,
      earnedPoints: 45.5,
      possiblePoints: 50,
      percentage: 91,
    });

    // 공개 데모 예시 과제에도 채점 완료 샘플이 포함된다
    const demoSummary = summarizeCardScores(getDemoLmsItems().map((item) => createCard(item)));
    assert.equal(demoSummary.gradedCount, 1);
    assert.equal(demoSummary.earnedPoints, 19);
    assert.equal(demoSummary.possiblePoints, 20);
  });
});
