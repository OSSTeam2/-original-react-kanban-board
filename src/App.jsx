import { useState, useMemo, useCallback, useRef } from "react";
import { ArrowUpRight, Award, Lock, X } from "lucide-react";
import Board from "./components/Board";
import FilterBar from "./components/FilterBar";
import CardModal from "./components/CardModal";
import ConfirmDialog from "./components/ConfirmDialog";
import { useLocalStorage } from "./hooks/useLocalStorage";
import {
  getDefaultBoard,
  getDemoLmsItems,
  createCard,
  generateId,
  COURSES,
  isUrgentCard,
} from "./utils/data";
import { syncLmsCards } from "./utils/lmsSync";
import {
  evaluateCardMove,
  applyCardMove,
  sanitizeCardEdit,
  isSafeHttpUrl,
} from "./utils/cardRules";
import { fetchMyLmsAssignments } from "./canvasApi";
import { summarizeCardScores } from "./utils/scoreUtils";

const INITIAL_FILTERS = {
  course: "all",
  onlyUrgent: false,
};

const LOCAL_SYNC = import.meta.env.DEV;
const MENU_ITEM_CLASS =
  "block w-full cursor-pointer rounded px-3 py-2 text-left text-sm hover:bg-[#30363d] focus-visible:outline-2 focus-visible:outline-[#79c0ff] disabled:cursor-not-allowed disabled:opacity-50";

export default function App() {
  const [board, setBoard, resetBoard] = useLocalStorage("lms-kanban-board-v1", getDefaultBoard);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [modal, setModal] = useState(null); // { mode: "add" | "edit", column?, card? }
  const [confirmState, setConfirmState] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState(null);
  const [moveNotice, setMoveNotice] = useState(null);
  const actionMenuRef = useRef(null);

  // ── Available courses (default + user-added) ───────────────
  const availableCourses = useMemo(() => {
    const set = new Set(COURSES);
    board.cards.forEach((card) => {
      if (card.course) set.add(card.course);
    });
    return Array.from(set);
  }, [board.cards]);

  // ── Filtering & Sorting (F1 + F3) ──────────────────────────
  const filteredCards = useMemo(() => {
    const matched = board.cards.filter((card) => {
      if (filters.course !== "all" && card.course !== filters.course) {
        return false;
      }
      return !filters.onlyUrgent || isUrgentCard(card);
    });

    return matched.sort((a, b) => {
      const timeA = Date.parse(a.dueDate);
      const timeB = Date.parse(b.dueDate);
      return (Number.isNaN(timeA) ? Number.MAX_SAFE_INTEGER : timeA) -
        (Number.isNaN(timeB) ? Number.MAX_SAFE_INTEGER : timeB);
    });
  }, [board.cards, filters]);

  const scoreSummary = useMemo(
    () => summarizeCardScores(filteredCards),
    [filteredCards]
  );

  // ── Card operations (F1 + F3-2) ────────────────────────────
  const handleCardMove = useCallback(
    (cardId, targetColumn) => {
      const targetCard = board.cards.find((c) => c.id === cardId);
      if (!targetCard) return;

      const evaluation = evaluateCardMove(targetCard, targetColumn);
      if (!evaluation.allowed) {
        if (evaluation.reason) {
          setMoveNotice({
            cardTitle: evaluation.cardTitle || targetCard.title,
            message: evaluation.reason,
            lmsUrl: evaluation.lmsUrl || "",
          });
        }
        return;
      }

      setMoveNotice(null);
      setBoard((prev) => {
        const result = applyCardMove(prev.cards, cardId, targetColumn);
        if (!result.moved) return prev;
        return {
          ...prev,
          cards: result.cards,
        };
      });
    },
    [board.cards, setBoard]
  );

  const handleAddCard = useCallback(() => {
    setModal({ mode: "add", column: "시작 전" });
  }, []);

  const handleEditCard = useCallback((card) => {
    setModal({ mode: "edit", card });
  }, []);

  const handleDeleteCard = useCallback(
    (cardId) => {
      setBoard((prev) => ({
        ...prev,
        cards: prev.cards.filter((c) => c.id !== cardId),
      }));
    },
    [setBoard]
  );

  const handleRequestDelete = useCallback(
    (card) => {
      setConfirmState({
        title: "과제 카드 삭제",
        message: `"${card.title}" 과제를 보드에서 삭제하시겠습니까?`,
        confirmText: "삭제",
        onConfirm: () => {
          handleDeleteCard(card.id);
          setConfirmState(null);
        },
      });
    },
    [handleDeleteCard]
  );

  const handleSaveCard = useCallback(
    (cardData) => {
      setBoard((prev) => {
        if (cardData.id) {
          return {
            ...prev,
            cards: prev.cards.map((c) =>
              c.id === cardData.id ? sanitizeCardEdit(c, cardData) : c
            ),
          };
        }
        return {
          ...prev,
          cards: [...prev.cards, createCard(sanitizeCardEdit(null, cardData))],
        };
      });
    },
    [setBoard]
  );

  // ── F3 기능 1: LMS 과제 예시 동기화 (사용자 배치 위치 보존) ───
  const handleDemoSync = useCallback(() => {
    const syncedAt = new Date().toISOString();
    const savedDemoCard = board.cards.find((card) => card.lmsId?.startsWith("demo-"));
    const demoStartedAt = board.demoStartedAt || savedDemoCard?.createdAt || syncedAt;
    const incomingItems = getDemoLmsItems(demoStartedAt);
    const { cards, stats } = syncLmsCards(board.cards, incomingItems);

    setBoard((prev) => ({
      ...prev,
      cards,
      demoStartedAt,
      lastSyncedAt: syncedAt,
    }));
    setSyncStatus({
      type: "success",
      message: `예시 LMS 동기화 완료 (신규 +${stats.added} · 갱신 ${stats.updated} · 위치 보존 ${stats.preserved}${
        stats.autoCompleted > 0 ? ` · 제출 완료 자동 반영 ${stats.autoCompleted}` : ""
      })`,
    });
  }, [board.cards, board.demoStartedAt, setBoard]);

  // ── F2: 실제 Canvas LMS API 로컬 동기화 ─────────────────────
  const handleCanvasSync = useCallback(async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncStatus(null);

    try {
      const { items, courseScores, courseCount, failedCourseCount } =
        await fetchMyLmsAssignments();
      const syncedAt = new Date().toISOString();
      const incoming = items.map((item) => ({ ...item, id: generateId(), createdAt: syncedAt }));

      setBoard((prev) => {
        const { cards, stats } = syncLmsCards(prev.cards, incoming);
        return {
          ...prev,
          cards,
          courseScores,
          lastSyncedAt: syncedAt,
          lastCanvasSync: { ...stats, courseCount, failedCourseCount },
        };
      });
      setSyncStatus({ type: "success", canvas: true });
    } catch (error) {
      setSyncStatus({
        type: "error",
        message: error?.message || "Canvas LMS 동기화 중 오류가 발생했습니다. 기존 보드는 유지됩니다.",
      });
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, setBoard]);

  let syncMessage = syncStatus?.message;
  if (syncStatus?.canvas && board.lastCanvasSync) {
    const { courseCount, failedCourseCount, totalIncoming, added, updated, preserved, autoCompleted } =
      board.lastCanvasSync;
    const result = failedCourseCount > 0
      ? `실제 LMS 일부 동기화 완료 (${courseCount}개 과목 성공 · ${failedCourseCount}개 과목 조회 실패`
      : `실제 LMS 동기화 완료 (${courseCount}개 과목`;
    syncMessage = `${result} · ${totalIncoming}건 조회 | 신규 +${added} · 갱신 ${updated} · 위치 보존 ${preserved}${
      autoCompleted > 0 ? ` · 제출 완료 자동 반영 ${autoCompleted}` : ""
    })`;
  }

  const handleRequestReset = useCallback(() => {
    setConfirmState({
      title: "보드 초기화",
      message: "보드의 모든 과제를 지우고 처음 상태로 돌아갈까요?",
      confirmText: "초기화",
      onConfirm: () => {
        resetBoard();
        setFilters(INITIAL_FILTERS);
        setSyncStatus(null);
        setMoveNotice(null);
        setConfirmState(null);
      },
    });
  }, [resetBoard]);

  const closeActionMenu = () => {
    const menu = actionMenuRef.current;
    menu.querySelector("summary")?.focus();
    menu.open = false;
  };

  return (
    <div className="app">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-xl leading-tight font-semibold tracking-tight sm:text-2xl">
          LMS 과제 칸반 보드
        </h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="min-h-9 cursor-pointer rounded-md border border-[#388bfd] bg-[#1f6feb] px-3 text-sm font-semibold text-white hover:bg-[#2a78e4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#79c0ff] disabled:cursor-not-allowed disabled:opacity-60"
            onClick={LOCAL_SYNC ? handleCanvasSync : handleDemoSync}
            disabled={isSyncing}
          >
            {LOCAL_SYNC ? (isSyncing ? "LMS 불러오는 중…" : "LMS 동기화") : "예시 과제 불러오기"}
          </button>
          <details
            ref={actionMenuRef}
            className="relative"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                event.currentTarget.open = false;
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && event.currentTarget.open) {
                closeActionMenu();
              }
            }}
          >
            <summary
              aria-label="보드 메뉴"
              className="grid size-9 cursor-pointer list-none place-items-center rounded-md border border-[#30363d] bg-[#161b22] text-lg hover:bg-[#21262d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#79c0ff] [&::-webkit-details-marker]:hidden"
            >
              <span aria-hidden="true">⋯</span>
            </summary>
            <div className="absolute top-full right-0 z-10 mt-1 w-44 rounded-md border border-[#30363d] bg-[#161b22] p-1 shadow-lg">
              <button
                type="button"
                className={MENU_ITEM_CLASS}
                onClick={() => {
                  closeActionMenu();
                  handleAddCard();
                }}
              >
                직접 추가
              </button>
              {LOCAL_SYNC && (
                <button
                  type="button"
                  className={MENU_ITEM_CLASS}
                  disabled={isSyncing}
                  onClick={() => {
                    closeActionMenu();
                    handleDemoSync();
                  }}
                >
                  예시 과제 불러오기
                </button>
              )}
              <button
                type="button"
                className={`${MENU_ITEM_CLASS} text-[#ff9492]`}
                disabled={isSyncing}
                onClick={() => {
                  closeActionMenu();
                  handleRequestReset();
                }}
              >
                보드 초기화
              </button>
            </div>
          </details>
        </div>
      </header>

      {isSyncing && (
        <div className="sync-status-banner sync-status-banner--loading" role="status">
          <span>Canvas LMS에서 수강 과목과 과제 목록을 불러오는 중입니다...</span>
        </div>
      )}

      {!isSyncing && syncStatus && (
        <div
          className={`sync-status-banner sync-status-banner--${syncStatus.type}`}
          role={syncStatus.type === "error" ? "alert" : "status"}
        >
          <span>{syncMessage}</span>
          <button
            type="button"
            className="sync-status-close"
            onClick={() => setSyncStatus(null)}
            aria-label="동기화 안내 닫기"
          >
            ×
          </button>
        </div>
      )}

      {moveNotice && (
        <div
          className="mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[#d29922]/60 bg-[#382815]/90 px-3.5 py-2.5 text-sm text-[#fde68a]"
          role="alert"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <Lock size={15} className="mt-0.5 shrink-0 text-[#f2cc60]" aria-hidden="true" />
            <p className="min-w-0 leading-snug">
              <strong className="mr-1.5 font-semibold text-[#f2cc60]">이동 제한</strong>
              {moveNotice.cardTitle && <span className="mr-1 font-medium">[{moveNotice.cardTitle}]</span>}
              {moveNotice.message}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {isSafeHttpUrl(moveNotice.lmsUrl) && (
              <a
                href={moveNotice.lmsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-8 items-center gap-1 rounded-md border border-[#f2cc60]/50 bg-[#d29922]/25 px-2.5 py-1 text-xs font-semibold text-[#fef3c7] no-underline hover:bg-[#d29922]/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2cc60]"
              >
                LMS에서 제출하기
                <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[#fde68a] hover:bg-[#d29922]/25 focus-visible:outline-2 focus-visible:outline-[#f2cc60]"
              onClick={() => setMoveNotice(null)}
              aria-label="이동 제한 안내 닫기"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <FilterBar
        filters={filters}
        courses={availableCourses}
        onFilterChange={setFilters}
      />

      {(scoreSummary.gradedCount > 0 || scoreSummary.pendingCount > 0) && (() => {
        const officialCourseScore =
          filters.course !== "all" ? board.courseScores?.[filters.course] : null;
        const displayPct =
          typeof officialCourseScore?.currentScore === "number"
            ? Math.round(officialCourseScore.currentScore * 10) / 10
            : scoreSummary.percentage;

        return (
          <div
            className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[#30363d] bg-[#161b22] px-3 py-2 text-xs text-[#c9d1d9]"
            aria-label="과제 점수 요약"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#e6edf3]">
              <Award size={14} className="text-[#7ee787]" aria-hidden="true" />
              {filters.course === "all" ? "전체 과목 성적" : `${filters.course} 성적`}
            </span>
            {scoreSummary.gradedCount > 0 && (
              <span>
                채점 완료 <strong>{scoreSummary.gradedCount}건</strong> · 누적 획득{" "}
                <strong className="text-[#7ee787]">
                  {scoreSummary.earnedPoints} / {scoreSummary.possiblePoints}점
                </strong>
                {displayPct !== null && (
                  <span className="ml-1 font-semibold text-[#e6edf3]">
                    ({displayPct}%{officialCourseScore ? " · LMS 공식" : ""})
                  </span>
                )}
              </span>
            )}
            {scoreSummary.omittedCount > 0 && (
              <span className="text-[#8b949e]">성적 미반영 {scoreSummary.omittedCount}건 제외</span>
            )}
            {scoreSummary.pendingCount > 0 && (
              <span className="text-[#a5d6ff]">채점 대기 {scoreSummary.pendingCount}건</span>
            )}
          </div>
        );
      })()}

      <Board
        columns={board.columns}
        cards={filteredCards}
        onCardMove={handleCardMove}
        onEditCard={handleEditCard}
        onDeleteCard={handleRequestDelete}
      />

      {modal && (
        <CardModal
          card={modal.mode === "edit" ? modal.card : null}
          column={modal.column}
          courses={availableCourses}
          onSave={handleSaveCard}
          onClose={() => setModal(null)}
        />
      )}

      {confirmState && (
        <ConfirmDialog
          title={confirmState.title}
          message={confirmState.message}
          confirmText={confirmState.confirmText}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}
