import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { ArrowUpRight, Award, Bell, BellRing, CalendarDays, Columns3, Lock, X } from "lucide-react";
import Board from "./components/Board";
import CalendarView from "./components/CalendarView";
import FilterBar from "./components/FilterBar";
import CardModal from "./components/CardModal";
import ConfirmDialog from "./components/ConfirmDialog";
import DeadlineAlertPanel from "./components/DeadlineAlertPanel";
import { useLocalStorage } from "./hooks/useLocalStorage";
import { useDeadlineAlerts } from "./hooks/useDeadlineAlerts";
import {
  getDefaultBoard,
  getDemoLmsItems,
  resolveDemoBaseTime,
  createCard,
  generateId,
  COURSES,
  getDueStatus,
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

import { INITIAL_FILTERS, filterTasks, matchesTitle } from "./utils/taskFilters";

const LOCAL_SYNC = import.meta.env.DEV;
const MENU_ITEM_CLASS =
  "block w-full cursor-pointer rounded px-3 py-2 text-left text-sm hover:bg-[#30363d] focus-visible:outline-2 focus-visible:outline-[#79c0ff] disabled:cursor-not-allowed disabled:opacity-50";

export default function App() {
  const [board, setBoard, resetBoard] = useLocalStorage("lms-kanban-board-v1", getDefaultBoard);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [viewMode, setViewMode] = useState("board"); // "board" | "calendar"
  const [modal, setModal] = useState(null); // { mode: "add" | "edit", column?, card? }
  const [confirmState, setConfirmState] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState(null);
  const [moveNotice, setMoveNotice] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isAlertOpen, setIsAlertOpen] = useState(false);
  const [dismissedBannerSig, setDismissedBannerSig] = useState("");
  const [focusRequest, setFocusRequest] = useState(null);

  const actionMenuRef = useRef(null);
  const headerRef = useRef(null);

  // 1분 주기로 현재 시각 갱신 (탭을 열어 둔 상태에서도 D-Day 알림 자동 감지)
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  // 알림 팝오버 외부 클릭 / Escape 닫기
  useEffect(() => {
    if (!isAlertOpen) return undefined;
    const onPointerDown = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) setIsAlertOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setIsAlertOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isAlertOpen]);

  const handleOpenCardInBoard = useCallback((card) => {
    if (!card) return;
    setIsAlertOpen(false);
    setViewMode("board");
    setFilters((prev) => ({
      ...prev,
      query: matchesTitle(card, prev.query) ? prev.query : "",
      course: prev.course !== "all" && prev.course !== card.course ? "all" : prev.course,
    }));
    setFocusRequest({ cardId: card.id, column: card.column, nonce: Date.now() });
  }, []);

  const alerts = useDeadlineAlerts(board.cards, nowMs, handleOpenCardInBoard);

  // ── Available courses (default + user-added) ───────────────
  const availableCourses = useMemo(() => {
    const set = new Set(COURSES);
    board.cards.forEach((card) => {
      if (card.course) set.add(card.course);
    });
    return Array.from(set);
  }, [board.cards]);

  // ── Filtering & Sorting (F1 + F3 + 사용자 D-Day 기준) ────────
  const { filteredCards, urgentCount } = useMemo(
    () => filterTasks(board.cards, filters, alerts.urgentThresholdHours, nowMs),
    [board.cards, filters, alerts.urgentThresholdHours, nowMs]
  );
  const noResults = board.cards.length > 0 && filteredCards.length === 0;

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
        return result.moved ? { ...prev, cards: result.cards } : prev;
      });
    },
    [board.cards, setBoard]
  );

  const handleAddCard = useCallback(() => setModal({ mode: "add", column: "시작 전" }), []);
  const handleEditCard = useCallback((card) => setModal({ mode: "edit", card }), []);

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
    const now = Date.now();
    const syncedAt = new Date(now).toISOString();
    const savedDemoCard = board.cards.find((card) => card.lmsId?.startsWith("demo-"));
    const demoStartedAt = resolveDemoBaseTime(
      board.demoStartedAt || savedDemoCard?.createdAt,
      now
    );
    const incomingItems = getDemoLmsItems(demoStartedAt);
    const { cards, stats } = syncLmsCards(board.cards, incomingItems);

    setBoard((prev) => ({ ...prev, cards, demoStartedAt, lastSyncedAt: syncedAt }));
    setNowMs(now);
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
      setNowMs(Date.now());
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
        alerts.resetNotified();
        setConfirmState(null);
      },
    });
  }, [resetBoard, alerts]);

  const closeActionMenu = () => {
    const menu = actionMenuRef.current;
    if (!menu) return;
    menu.querySelector("summary")?.focus();
    menu.open = false;
  };

  const isCalendarMode = viewMode === "calendar";
  const topUrgentCard = alerts.alertCards[0] || null;
  const topUrgentDue = topUrgentCard ? getDueStatus(topUrgentCard.dueDate, false, nowMs) : null;
  const bannerSig = topUrgentCard
    ? `${alerts.thresholdDays}:${alerts.alertCards.map((c) => c.id).join(",")}`
    : "";
  const showAlertBanner = Boolean(topUrgentCard && bannerSig !== dismissedBannerSig);

  return (
    <div className="app">
      <header
        ref={headerRef}
        className="relative mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
      >
        <h1 className="text-xl leading-tight font-semibold tracking-tight sm:text-2xl">
          LMS 과제 칸반 보드
        </h1>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            aria-label={`마감 알림 (${alerts.alertCards.length}건)`}
            aria-expanded={isAlertOpen}
            aria-haspopup="dialog"
            title={`마감 알림 (D-${alerts.thresholdDays} 이내 ${alerts.alertCards.length}건)`}
            onClick={() => {
              if (actionMenuRef.current?.open) actionMenuRef.current.open = false;
              setIsAlertOpen((prev) => !prev);
            }}
            className={`relative inline-flex size-9 cursor-pointer items-center justify-center rounded-md border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#79c0ff] ${
              isAlertOpen
                ? "border-[#d29922] bg-[#382815] text-[#f2cc60]"
                : "border-[#30363d] bg-[#161b22] text-[#c9d1d9] hover:bg-[#21262d]"
            }`}
          >
            <Bell size={16} aria-hidden="true" />
            {alerts.alertCards.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 inline-flex min-w-4.5 items-center justify-center rounded-full bg-[#da3633] px-1 py-0.5 text-[0.65rem] leading-none font-bold text-white">
                {alerts.alertCards.length > 99 ? "99+" : alerts.alertCards.length}
              </span>
            )}
          </button>

          <button
            type="button"
            aria-pressed={isCalendarMode}
            onClick={() => {
              setIsAlertOpen(false);
              setViewMode((prev) => (prev === "calendar" ? "board" : "calendar"));
            }}
            className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#79c0ff] ${
              isCalendarMode
                ? "border-[#58a6ff] bg-[#1f3f62] text-white"
                : "border-[#30363d] bg-[#161b22] text-[#e6edf3] hover:border-[#58a6ff] hover:bg-[#21262d]"
            }`}
          >
            {isCalendarMode ? <Columns3 size={16} aria-hidden="true" /> : <CalendarDays size={16} aria-hidden="true" />}
            <span>{isCalendarMode ? "보드로 보기" : "캘린더로 보기"}</span>
          </button>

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
            onToggle={(e) => {
              if (e.currentTarget.open) setIsAlertOpen(false);
            }}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && e.currentTarget.open) closeActionMenu();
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

        {isAlertOpen && (
          <DeadlineAlertPanel
            thresholdDays={alerts.thresholdDays}
            browserEnabled={alerts.browserEnabled}
            permission={alerts.permission}
            isSupported={alerts.isSupported}
            alertCards={alerts.alertCards}
            nowMs={nowMs}
            onChangeThresholdDays={alerts.setThresholdDays}
            onToggleBrowserAlerts={alerts.toggleBrowserAlerts}
            onSelectCard={handleOpenCardInBoard}
            onClose={() => setIsAlertOpen(false)}
          />
        )}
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

      {showAlertBanner && topUrgentCard && topUrgentDue && (
        <div
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d29922]/55 bg-[#382815]/85 px-3.5 py-2 text-sm text-[#fde68a]"
          role="status"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <BellRing size={15} className="shrink-0 text-[#ffba74]" aria-hidden="true" />
            <p className="min-w-0 truncate">
              <strong className="mr-1.5 text-[#ffba74]">
                D-{alerts.thresholdDays} 마감 알림 ({alerts.alertCards.length}건)
              </strong>
              <span>[{topUrgentCard.title}]</span>{" "}
              <span className="text-xs opacity-90">
                {topUrgentDue.label}
                {alerts.alertCards.length > 1 && ` 외 ${alerts.alertCards.length - 1}건`}
              </span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleOpenCardInBoard(topUrgentCard)}
              className="min-h-7 cursor-pointer rounded-md border border-[#f2cc60]/50 bg-[#d29922]/25 px-2.5 text-xs font-semibold text-[#fef3c7] hover:bg-[#d29922]/40"
            >
              바로 보기
            </button>
            <button
              type="button"
              onClick={() => setDismissedBannerSig(bannerSig)}
              aria-label="마감 알림 배너 닫기"
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded text-[#fde68a] hover:bg-[#d29922]/25"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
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
                className="inline-flex min-h-8 items-center gap-1 rounded-md border border-[#f2cc60]/50 bg-[#d29922]/25 px-2.5 py-1 text-xs font-semibold text-[#fef3c7] no-underline hover:bg-[#d29922]/40"
              >
                LMS에서 제출하기
                <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded text-[#fde68a] hover:bg-[#d29922]/25"
              onClick={() => setMoveNotice(null)}
              aria-label="이동 제한 안내 닫기"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="mb-3">
        <FilterBar
          filters={filters}
          courses={availableCourses}
          alertDays={alerts.thresholdDays}
          urgentCount={urgentCount}
          onFilterChange={setFilters}
          onAlertDaysChange={alerts.setThresholdDays}
        />
      </div>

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

      {noResults ? (
        <main className="rounded-lg border border-[#30363d] px-4 py-10 text-center">
          <h2 role="status" className="text-base font-semibold">현재 조건에 맞는 과제가 없어요</h2>
          <p className="my-2 text-sm text-[#b1bfd0]">검색어와 과목, 마감 조건을 모두 만족하는 과제가 없습니다.</p>
          <button
            type="button"
            className="mt-2 min-h-10 cursor-pointer rounded-md border border-[#42526a] bg-[#171d26] px-4 text-sm hover:bg-[#203953]"
            onClick={() => setFilters(INITIAL_FILTERS)}
          >
            필터 초기화
          </button>
        </main>
      ) : isCalendarMode ? (
        <CalendarView
          cards={filteredCards}
          thresholdDays={alerts.thresholdDays}
          urgentThresholdHours={alerts.urgentThresholdHours}
          nowMs={nowMs}
          onOpenCardInBoard={handleOpenCardInBoard}
        />
      ) : (
        <Board
          columns={board.columns}
          cards={filteredCards}
          urgentThresholdHours={alerts.urgentThresholdHours}
          nowMs={nowMs}
          focusRequest={focusRequest}
          onCardMove={handleCardMove}
          onEditCard={handleEditCard}
          onDeleteCard={handleRequestDelete}
        />
      )}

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
