import { useState, useMemo, useCallback } from "react";
import Board from "./components/Board";
import FilterBar from "./components/FilterBar";
import CardModal from "./components/CardModal";
import LmsSummaryBar from "./components/LmsSummaryBar";
import ConfirmDialog from "./components/ConfirmDialog";
import { useLocalStorage } from "./hooks/useLocalStorage";
import {
  getDefaultBoard,
  getDemoLmsItems,
  createCard,
  generateId,
  COURSES,
  PRIORITY_ORDER,
  isUrgentCard,
} from "./utils/data";
import { syncLmsCards } from "./utils/lmsSync";
import { fetchMyLmsAssignments } from "./canvasApi";

const INITIAL_FILTERS = {
  search: "",
  course: "all",
  labels: [],
  priority: [],
  onlyUnsubmitted: false,
  onlyUrgent: false,
  sortBy: "dueDate",
};

export default function App() {
  const [board, setBoard, resetBoard] = useLocalStorage("lms-kanban-board-v1", getDefaultBoard);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [modal, setModal] = useState(null); // { mode: "add" | "edit", column?, card? }
  const [confirmState, setConfirmState] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState(null);

  const hasLiveCanvasCards = useMemo(
    () => board.cards.some((card) => card.lmsId?.startsWith("canvas-")),
    [board.cards]
  );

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
      if (filters.search) {
        const q = filters.search.toLowerCase();
        const inTitle = card.title.toLowerCase().includes(q);
        const inDesc = (card.description || "").toLowerCase().includes(q);
        const inCourse = (card.course || "").toLowerCase().includes(q);
        if (!inTitle && !inDesc && !inCourse) {
          return false;
        }
      }
      if (filters.course && filters.course !== "all") {
        if (card.course !== filters.course) {
          return false;
        }
      }
      if (filters.onlyUnsubmitted && (card.submitted || card.column === "제출 완료")) {
        return false;
      }
      if (filters.onlyUrgent && !isUrgentCard(card)) {
        return false;
      }
      if (filters.labels?.length > 0) {
        if (!card.labels.some((l) => filters.labels.includes(l))) {
          return false;
        }
      }
      if (filters.priority?.length > 0) {
        if (!filters.priority.includes(card.priority)) {
          return false;
        }
      }
      return true;
    });

    return [...matched].sort((a, b) => {
      if (filters.sortBy === "priority") {
        const diff = (PRIORITY_ORDER[a.priority] ?? 99) - (PRIORITY_ORDER[b.priority] ?? 99);
        if (diff !== 0) return diff;
      }
      if (filters.sortBy === "createdAt") {
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      }
      // 기본 정렬: 마감 임박순 (마감일 없는 항목은 뒤로 배치)
      const timeA = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const timeB = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      return timeA - timeB;
    });
  }, [board.cards, filters]);

  // ── Card operations ────────────────────────────────────────
  const handleCardMove = useCallback(
    (cardId, targetColumn) => {
      setBoard((prev) => ({
        ...prev,
        cards: prev.cards.map((c) =>
          c.id === cardId
            ? {
                ...c,
                column: targetColumn,
                submitted: targetColumn === "제출 완료",
              }
            : c
        ),
      }));
    },
    [setBoard]
  );

  const handleAddCard = useCallback((column) => {
    setModal({ mode: "add", column });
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
            cards: prev.cards.map((c) => (c.id === cardData.id ? { ...c, ...cardData } : c)),
          };
        }
        return {
          ...prev,
          cards: [...prev.cards, createCard(cardData)],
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
      const { items, courseCount, failedCourseCount } = await fetchMyLmsAssignments();
      const syncedAt = new Date().toISOString();
      const incoming = items.map((item) => ({ ...item, id: generateId(), createdAt: syncedAt }));

      setBoard((prev) => {
        const { cards, stats } = syncLmsCards(prev.cards, incoming);
        return {
          ...prev,
          cards,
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
        setConfirmState(null);
      },
    });
  }, [resetBoard]);

  const handleToggleUrgentFilter = useCallback(() => {
    setFilters((prev) => ({ ...prev, onlyUrgent: !prev.onlyUrgent }));
  }, []);

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-title-group">
          <h1>📚 LMS 과제 칸반 보드</h1>
          <span
            className="demo-badge"
            title={
              hasLiveCanvasCards
                ? "로컬 Vite 프록시를 통해 실제 Canvas LMS 데이터가 반영되었습니다"
                : "공개 배포용 가상 예시 데이터 모드"
            }
          >
            {hasLiveCanvasCards ? "Local Live · Canvas LMS" : "Demo Mode · 예시 데이터"}
          </span>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn-canvas-sync"
            onClick={handleCanvasSync}
            disabled={isSyncing}
            title="로컬 개발 서버(.env.local)를 통해 실제 Canvas LMS 과제를 불러옵니다"
          >
            {isSyncing ? "LMS 불러오는 중..." : "실제 LMS 동기화"}
          </button>
          <button
            type="button"
            className="btn-sync"
            onClick={handleDemoSync}
            disabled={isSyncing}
            title="예시 LMS 과제를 동기화하며 기존 시작 전/진행 중 위치를 보존합니다"
          >
            LMS 예시 동기화
          </button>
          <button
            type="button"
            className="btn-reset"
            onClick={handleRequestReset}
            disabled={isSyncing}
            title="보드를 빈 상태로 되돌립니다"
          >
            보드 초기화
          </button>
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

      <LmsSummaryBar
        cards={board.cards}
        lastSyncedAt={board.lastSyncedAt}
        isUrgentFilterActive={filters.onlyUrgent}
        onToggleUrgentFilter={handleToggleUrgentFilter}
      />

      <FilterBar
        filters={filters}
        courses={availableCourses}
        onFilterChange={setFilters}
        totalCount={board.cards.length}
        filteredCount={filteredCards.length}
      />

      <Board
        columns={board.columns}
        cards={filteredCards}
        onCardMove={handleCardMove}
        onAddCard={handleAddCard}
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
