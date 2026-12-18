import { useState, useMemo, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { ArrowUpRight, Bell, BellRing, Lock, Moon, Sun, X } from "lucide-react";
import Board from "./components/Board";
import ScoreSummary from "./components/ScoreSummary";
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
import { getUrgentBannerSummary } from "./utils/deadlineAlerts";
import { INITIAL_FILTERS, filterTasks, relaxFiltersForCard } from "./utils/taskFilters";

const LOCAL_SYNC = import.meta.env.DEV;
const MENU_ITEM_CLASS =
  "block w-full cursor-pointer rounded-md px-3 py-2 text-left text-sm text-[var(--text-primary)] hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-50";

export default function App() {
  const [board, setBoard, resetBoard] = useLocalStorage("lms-kanban-board-v1", getDefaultBoard);
  const [theme, setTheme] = useLocalStorage("lms-kanban-theme-v1", "light");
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
  const activeTheme = theme === "dark" ? "dark" : "light";

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = activeTheme;
  }, [activeTheme]);

  // 1분 주기로 현재 시각 갱신 (탭을 열어 둔 상태에서도 D-Day 알림 자동 감지)
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const transientSync = syncStatus?.type === "success" &&
    !(syncStatus.canvas && board.lastCanvasSync?.failedCourseCount > 0);

  useEffect(() => {
    if (!transientSync) return;
    const timer = window.setTimeout(() => setSyncStatus(null), 3500);
    return () => window.clearTimeout(timer);
  }, [syncStatus, transientSync]);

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

  const urgentThresholdHoursRef = useRef(48);
  const nowMsRef = useRef(nowMs);
  nowMsRef.current = nowMs;

  const handleOpenCardInBoard = useCallback((card) => {
    if (!card) return;
    setIsAlertOpen(false);
    setViewMode("board");
    setFilters((prev) =>
      relaxFiltersForCard(prev, card, urgentThresholdHoursRef.current, nowMsRef.current)
    );
    setFocusRequest({ cardId: card.id, column: card.column, nonce: Date.now() });
  }, []);

  const alerts = useDeadlineAlerts(board.cards, nowMs, handleOpenCardInBoard);
  urgentThresholdHoursRef.current = alerts.urgentThresholdHours;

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

  const urgentBanner = useMemo(
    () => getUrgentBannerSummary(board.cards, nowMs),
    [board.cards, nowMs]
  );
  const showUrgentBanner = Boolean(
    urgentBanner && urgentBanner.signature !== dismissedBannerSig
  );
  const bannerTopDue = urgentBanner
    ? getDueStatus(urgentBanner.topCard.dueDate, false, nowMs)
    : null;

  const isCalendarMode = viewMode === "calendar";
  return (
    <div className="app">
      <header
        ref={headerRef}
        className="app-header"
      >
        <h1 className="text-xl leading-tight font-semibold tracking-tight sm:text-2xl">
          LMS 과제 칸반 보드
        </h1>
        <div className="view-switch" role="group" aria-label="보기 방식">
          {["board", "calendar"].map((view) => (
            <button
              key={view}
              type="button"
              aria-pressed={viewMode === view}
              onClick={() => {
                setIsAlertOpen(false);
                setViewMode(view);
              }}
            >
              {view === "board" ? "보드" : "캘린더"}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label={activeTheme === "dark" ? "라이트 모드로 전환" : "다크 모드로 전환"}
          title={activeTheme === "dark" ? "라이트 모드로 전환" : "다크 모드로 전환"}
          onClick={() => setTheme(activeTheme === "dark" ? "light" : "dark")}
          className="theme-button icon-control"
        >
          {activeTheme === "dark" ? (
            <Sun size={16} aria-hidden="true" />
          ) : (
            <Moon size={16} aria-hidden="true" />
          )}
        </button>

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
          className={`alert-button icon-control relative ${isAlertOpen ? "icon-control--active" : ""}`}
        >
          <Bell size={16} aria-hidden="true" />
          {alerts.alertCards.length > 0 && (
            <span className="absolute -top-1.5 -right-1.5 inline-flex min-w-4.5 items-center justify-center rounded-full border border-[var(--urgent-border)] bg-[var(--urgent-bg)] px-1 py-0.5 text-[0.65rem] leading-none font-bold text-[var(--urgent-text)]">
              {alerts.alertCards.length > 99 ? "99+" : alerts.alertCards.length}
            </span>
          )}
        </button>

        <button
          type="button"
          className="sync-button"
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
            className="icon-control list-none text-lg [&::-webkit-details-marker]:hidden"
          >
            <span aria-hidden="true">⋯</span>
          </summary>
          <div className="absolute top-full right-0 z-10 mt-1.5 w-44 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[var(--shadow-popover)]">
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
              className={`${MENU_ITEM_CLASS} !text-[var(--danger-text)]`}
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
          className={`sync-status-banner sync-status-banner--${syncStatus.type}${transientSync ? " sync-toast" : ""}`}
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

      {showUrgentBanner && urgentBanner && bannerTopDue && (
        <div
          className={`urgent-banner urgent-banner--${urgentBanner.tier}`}
          role="status"
          aria-label="임박 마감 알림"
        >
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="urgent-banner-badge">
              <BellRing size={13} aria-hidden="true" />
              {urgentBanner.tier === "critical"
                ? `D-1 긴급 ${urgentBanner.within24hCount}건`
                : `D-3 임박 ${urgentBanner.within72hCount}건`}
            </span>
            <p className="min-w-0 truncate text-sm text-[var(--text-primary)]">
              <strong className="font-semibold">{urgentBanner.topCard.title}</strong>
              <span className="ml-1.5 text-xs font-medium text-[var(--text-secondary)]">
                {bannerTopDue.label}
                {urgentBanner.tier === "critical" && urgentBanner.within72hCount > urgentBanner.within24hCount
                  ? ` · 3일 내 총 ${urgentBanner.within72hCount}건`
                  : urgentBanner.within72hCount > 1
                    ? ` 외 ${urgentBanner.within72hCount - 1}건`
                    : ""}
              </span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              className="urgent-banner-action"
              onClick={() => handleOpenCardInBoard(urgentBanner.topCard)}
            >
              바로 보기
            </button>
            <button
              type="button"
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              onClick={() => setDismissedBannerSig(urgentBanner.signature)}
              aria-label="마감 알림 배너 닫기"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {moveNotice && (
        <div
          className="mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--urgent-border)] bg-[var(--urgent-bg)] px-3.5 py-2.5 text-sm text-[var(--urgent-text)]"
          role="alert"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <Lock size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="min-w-0 leading-snug">
              <strong className="mr-1.5 font-semibold">이동 제한</strong>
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
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--urgent-border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--urgent-text)] no-underline hover:bg-[var(--surface-hover)]"
              >
                LMS에서 제출하기
                <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-[var(--urgent-text)] hover:opacity-75"
              onClick={() => setMoveNotice(null)}
              aria-label="이동 제한 안내 닫기"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="task-workspace">
        <div className="task-filters">
          <FilterBar
            filters={filters}
            courses={availableCourses}
            alertDays={alerts.thresholdDays}
            urgentCount={urgentCount}
            onFilterChange={(next) => {
              setFocusRequest(null);
              setFilters(next);
            }}
            onAlertDaysChange={alerts.setThresholdDays}
          />
          {!isCalendarMode && (
            <p className="mt-2 hidden text-xs text-[var(--text-muted)] min-[769px]:block" role="status">
              과제 {filteredCards.length}개
            </p>
          )}
        </div>
        {!isCalendarMode && (
          <ScoreSummary
            summary={scoreSummary}
            course={filters.course}
            officialScore={filters.course === "all" ? null : board.courseScores?.[filters.course]}
          />
        )}

        {noResults ? (
          <main className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-10 text-center shadow-[var(--shadow-card)]">
            <h2 role="status" className="text-base font-semibold text-[var(--text-primary)]">현재 조건에 맞는 과제가 없어요</h2>
            <p className="my-2 text-sm text-[var(--text-muted)]">검색어와 과목, 마감 조건을 모두 만족하는 과제가 없습니다.</p>
            <button
              type="button"
              className="mt-2 min-h-10 cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              onClick={() => setFilters(INITIAL_FILTERS)}
            >
              필터 초기화
            </button>
          </main>
        ) : isCalendarMode ? (
          <CalendarView
            cards={filteredCards}
            urgentThresholdHours={alerts.urgentThresholdHours}
            nowMs={nowMs}
            onOpenCardInBoard={handleOpenCardInBoard}
          />
        ) : (
          <Board
            key={JSON.stringify(filters)}
            filtered={Boolean(filters.query.trim() || filters.course !== "all" || filters.onlyUrgent)}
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
      </div>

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
