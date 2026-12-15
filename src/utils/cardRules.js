import { DEFAULT_COLUMNS } from "./data.js";

export const SUBMITTED_COLUMN = "제출 완료";

export function isSafeHttpUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isLmsCard(card) {
  return Boolean(
    card && (card.source === "lms" || card.source === "demo" || card.lmsId)
  );
}

export function isLmsSubmittedCard(card) {
  return isLmsCard(card) && (Boolean(card.submitted) || card.column === SUBMITTED_COLUMN);
}

export function isLmsUnsubmittedCard(card) {
  return isLmsCard(card) && !isLmsSubmittedCard(card);
}

/**
 * F3-2 카드 이동 규칙 평가
 * 1) 미제출 LMS/예시 카드: "시작 전" ↔ "진행 중" 이동 허용, "제출 완료" 수동 이동 차단
 * 2) 제출 완료 LMS/예시 카드: 미제출 컬럼("시작 전"/"진행 중")으로 수동 역이동 차단
 * 3) 직접 추가(manual) 카드: 모든 컬럼 간 자유 이동 허용
 */
export function evaluateCardMove(card, targetColumn) {
  if (!card || !DEFAULT_COLUMNS.includes(targetColumn)) {
    return {
      allowed: false,
      code: "INVALID_TARGET",
      reason: "유효하지 않은 이동 대상입니다.",
    };
  }

  if (card.column === targetColumn) {
    return {
      allowed: false,
      code: "SAME_COLUMN",
      reason: "",
    };
  }

  if (isLmsUnsubmittedCard(card) && targetColumn === SUBMITTED_COLUMN) {
    return {
      allowed: false,
      code: "LMS_UNSUBMITTED_TO_DONE",
      reason:
        "LMS 연동 미제출 과제는 '제출 완료'로 직접 옮길 수 없습니다. LMS에서 제출한 뒤 동기화하면 자동으로 완료 처리됩니다.",
      lmsUrl: isSafeHttpUrl(card.lmsUrl) ? card.lmsUrl : "",
      cardTitle: card.title || "",
    };
  }

  if (isLmsSubmittedCard(card) && targetColumn !== SUBMITTED_COLUMN) {
    return {
      allowed: false,
      code: "LMS_SUBMITTED_LOCKED",
      reason: "LMS에서 제출이 확인된 과제는 미제출 상태로 되돌릴 수 없습니다.",
      lmsUrl: isSafeHttpUrl(card.lmsUrl) ? card.lmsUrl : "",
      cardTitle: card.title || "",
    };
  }

  return {
    allowed: true,
    code: "OK",
    reason: "",
  };
}

/**
 * 이동 규칙을 검증한 뒤 안전하게 카드 배열을 갱신한다.
 */
export function applyCardMove(cards, cardId, targetColumn) {
  const targetCard = cards.find((c) => c.id === cardId);
  if (!targetCard) {
    return {
      cards,
      moved: false,
      evaluation: {
        allowed: false,
        code: "NOT_FOUND",
        reason: "이동할 과제를 찾을 수 없습니다.",
      },
    };
  }

  const evaluation = evaluateCardMove(targetCard, targetColumn);
  if (!evaluation.allowed) {
    return {
      cards,
      moved: false,
      evaluation,
    };
  }

  const lms = isLmsCard(targetCard);
  const nextCards = cards.map((card) => {
    if (card.id !== cardId) return card;
    if (lms) return { ...card, column: targetColumn };
    const done = targetColumn === SUBMITTED_COLUMN;
    return {
      ...card,
      column: targetColumn,
      submitted: done,
      submittedAt: done ? new Date().toISOString() : "",
    };
  });

  return {
    cards: nextCards,
    moved: true,
    evaluation,
  };
}

/**
 * 카드 수정 저장 시 상태 레벨 2중 방어 (F3-2)
 * - LMS 카드는 UI 우회 여부와 무관하게 source/lmsId/submitted/제출 완료 컬럼 변조를 차단한다.
 * - 직접 추가 카드는 submitted 체크박스 및 컬럼 전환을 자유롭게 허용한다.
 */
export function sanitizeCardEdit(existingCard, incomingCardData) {
  if (!existingCard) {
    return {
      ...incomingCardData,
      source: "manual",
      lmsId: null,
    };
  }

  if (isLmsCard(existingCard)) {
    const lockedSubmitted = isLmsSubmittedCard(existingCard);
    const safeColumn = lockedSubmitted
      ? SUBMITTED_COLUMN
      : existingCard.column === "진행 중"
        ? "진행 중"
        : "시작 전";

    return {
      ...existingCard,
      ...incomingCardData,
      id: existingCard.id,
      source: existingCard.source === "demo" ? "demo" : "lms",
      lmsId: existingCard.lmsId,
      submitted: lockedSubmitted,
      column: safeColumn,
    };
  }

  const nextSubmitted =
    typeof incomingCardData.submitted === "boolean"
      ? incomingCardData.submitted
      : Boolean(existingCard.submitted);

  let nextColumn = existingCard.column;
  if (nextSubmitted) {
    nextColumn = SUBMITTED_COLUMN;
  } else if (existingCard.column === SUBMITTED_COLUMN) {
    nextColumn = "진행 중";
  } else if (
    incomingCardData.column &&
    DEFAULT_COLUMNS.includes(incomingCardData.column) &&
    incomingCardData.column !== SUBMITTED_COLUMN
  ) {
    nextColumn = incomingCardData.column;
  }

  return {
    ...existingCard,
    ...incomingCardData,
    id: existingCard.id,
    source: "manual",
    lmsId: null,
    submitted: nextSubmitted,
    submittedAt: nextSubmitted === Boolean(existingCard.submitted)
      ? existingCard.submittedAt
      : nextSubmitted ? new Date().toISOString() : "",
    column: nextColumn,
  };
}

/**
 * 모바일 탭·터치·키보드 환경에서도 카드를 이동할 수 있는 빠른 이동 액션 목록
 */
export function getQuickMoveActions(card) {
  if (!card) return [];

  if (isLmsSubmittedCard(card)) {
    return [];
  }

  if (isLmsUnsubmittedCard(card)) {
    const isTodo = card.column === "시작 전";
    return [
      {
        targetColumn: isTodo ? "진행 중" : "시작 전",
        label: isTodo ? "진행 중" : "시작 전",
        direction: isTodo ? "forward" : "back",
        blocked: false,
      },
      {
        targetColumn: SUBMITTED_COLUMN,
        label: SUBMITTED_COLUMN,
        direction: "locked",
        blocked: true,
      },
    ];
  }

  // 직접 추가한 수동 카드
  if (card.column === "시작 전") {
    return [
      { targetColumn: "진행 중", label: "진행 중", direction: "forward", blocked: false },
      { targetColumn: SUBMITTED_COLUMN, label: SUBMITTED_COLUMN, direction: "done", blocked: false },
    ];
  }
  if (card.column === "진행 중") {
    return [
      { targetColumn: "시작 전", label: "시작 전", direction: "back", blocked: false },
      { targetColumn: SUBMITTED_COLUMN, label: SUBMITTED_COLUMN, direction: "done", blocked: false },
    ];
  }
  return [{ targetColumn: "진행 중", label: "진행 중", direction: "back", blocked: false }];
}
