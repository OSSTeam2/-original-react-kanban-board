import { isLmsCard } from "./cardRules.js";

export function formatScoreNumber(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  return String(Number(value.toFixed(2)));
}

/**
 * 카드별 점수/배점 표시 정보 계산
 * - pass_fail: 통과 / 미통과
 * - 채점 완료(숫자 점수): "18 / 20점" (만점 없으면 "18점")
 * - 제출 완료 + 미채점(LMS): "채점 대기 · 20점" 또는 "채점 대기"
 * - 미제출 + 배점 존재: "배점 20점"
 */
export function getCardScoreInfo(card) {
  if (!card) return null;

  const hasPoints = typeof card.pointsPossible === "number" && card.pointsPossible > 0;
  const hasScore = typeof card.score === "number" && Number.isFinite(card.score);
  const isSubmitted = Boolean(card.submitted || card.column === "제출 완료");
  const normalizedGrade = typeof card.grade === "string" ? card.grade.trim().toLowerCase() : "";

  if (card.gradingType === "pass_fail" && (normalizedGrade === "complete" || normalizedGrade === "incomplete")) {
    const passed = normalizedGrade === "complete";
    return {
      status: "graded",
      label: passed ? "통과 (Pass)" : "미통과",
      tone: passed ? "high" : "low",
    };
  }

  if (hasScore) {
    const scoreText = formatScoreNumber(card.score);
    if (hasPoints) {
      const possibleText = formatScoreNumber(card.pointsPossible);
      const ratio = card.score / card.pointsPossible;
      return {
        status: "graded",
        label: `${scoreText} / ${possibleText}점`,
        scoreText,
        possibleText,
        percent: Math.round(ratio * 100),
        tone: ratio >= 0.8 ? "high" : ratio >= 0.6 ? "mid" : "low",
      };
    }
    return { status: "graded", label: `${scoreText}점`, scoreText, possibleText: "", percent: null, tone: "high" };
  }

  if (isSubmitted && isLmsCard(card)) {
    if (card.gradingType === "not_graded" || card.pointsPossible === 0) {
      return null;
    }
    return {
      status: "pending",
      label: hasPoints ? `채점 대기 · ${formatScoreNumber(card.pointsPossible)}점` : "채점 대기",
      tone: "pending",
    };
  }

  if (hasPoints) {
    return {
      status: "possible",
      label: `배점 ${formatScoreNumber(card.pointsPossible)}점`,
      tone: "possible",
    };
  }

  return null;
}

/**
 * 현재 필터링된 카드 목록 기준 누적 획득 점수 요약
 * - Canvas 최종 성적에 미반영(omitFromFinalGrade === true)되는 연습/비반영 과제는 합산에서 제외한다.
 */
export function summarizeCardScores(cards) {
  let gradedCount = 0;
  let pendingCount = 0;
  let omittedCount = 0;
  let earnedPoints = 0;
  let possiblePoints = 0;

  for (const card of cards || []) {
    if (!card) continue;
    const hasScore = typeof card.score === "number" && Number.isFinite(card.score);
    const hasPoints = typeof card.pointsPossible === "number" && card.pointsPossible > 0;
    const isSubmitted = Boolean(card.submitted || card.column === "제출 완료");

    if (card.omitFromFinalGrade) {
      if (hasScore) omittedCount += 1;
      continue;
    }

    if (hasScore && hasPoints) {
      gradedCount += 1;
      earnedPoints += card.score;
      possiblePoints += card.pointsPossible;
    } else if (
      isSubmitted &&
      isLmsCard(card) &&
      !hasScore &&
      card.gradingType !== "not_graded" &&
      card.pointsPossible !== 0
    ) {
      pendingCount += 1;
    }
  }

  const roundedEarned = Number(earnedPoints.toFixed(2));
  const roundedPossible = Number(possiblePoints.toFixed(2));
  const percentage =
    roundedPossible > 0 ? Math.round((roundedEarned / roundedPossible) * 1000) / 10 : null;

  return {
    gradedCount,
    pendingCount,
    omittedCount,
    earnedPoints: roundedEarned,
    possiblePoints: roundedPossible,
    percentage,
  };
}
