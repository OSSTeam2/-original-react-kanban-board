import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { ArrowUpRight, Bell, BellRing, CalendarDays, Columns3, Lock, X } from "lucide-react";
import Board from "./components/Board";
import CalendarView from "./components/CalendarView";
import FilterBar from "./components/FilterBar";
import CardModal from "./components/CardModal";
import ConfirmDialog from "./components/ConfirmDialog";
import DeadlineAlertPanel from "./components/DeadlineAlertPanel";
import { useLocalStorage } from "./hooks/useLocalStorage";
import {
  getDefaultBoard,
  getDemoLmsItems,
  createCard,
  generateId,
  COURSES,
  getDueStatus,
  isUrgentCard,
} from "./utils/data";
import { syncLmsCards } from "./utils/lmsSync";
import {
  evaluateCardMove,
  applyCardMove,
  sanitizeCardEdit,
  isSafeHttpUrl,
} from "./utils/cardRules";
import {
  DEFAULT_ALERT_SETTINGS,
  buildBrowserNotificationPayload,
  getThresholdHours,
  getUpcomingAlertCards,
  mergeNotifiedKeys,
  sanitizeAlertDays,
  selectUnnotifiedAlerts,
} from "./utils/deadlineAlerts";
import { fetchMyLmsAssignments } from "./canvasApi";

const INITIAL_FILTERS = {
  course: "all",
  onlyUrgent: false,
};

const LOCAL_SYNC = import.meta.env.DEV;
const MENU_ITEM_CLASS =
  "block w-full cursor-pointer rounded px-3 py-2 text-left text-sm hover:bg-[#30363d] focus-visible:outline-2 focus-visible:outline-[#79c0ff] disabled:cursor-not-allowed disabled:opacity-50";

function getInitialNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return window.Notification.permission;
}

export default function App() {
  const [board, setBoard, resetBoard] = useLocalStorage("lms-kanban-board-v1", getDefaultBoard);
  const [alertSettings, setAlertSettings] = useLocalStorage(
    "lms-kanban-alert-settings-v2",
    DEFAULT_ALERT_SETTINGS
  );
  const [notifiedAlerts, setNotifiedAlerts] = useLocalStorage(
    "lms-kanban-notified-alerts-v1",
    {}
  );
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [viewMode, setViewMode] = useState("board"); // "board" | "calendar"
  const [modal, setModal] = useState(null); // { mode: "add" | "edit", column?, card? }
  const [confirmState, setConfirmState] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState(null);
  const [moveNotice, setMoveNotice] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isAlertOpen, setIsAlertOpen] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState(
    getInitialNotificationPermission
  );
  const [alertNotice, setAlertNotice] = useState("");
  const [dismissedBannerSig, setDismissedBannerSig] = useState("");
  const [focusRequest, setFocusRequest] = useState(null);

  const actionMenuRef = useRef(null);
  const headerRef = useRef(null);
  const hasAutoRequestedPermRef = useRef(false);

  const thresholdDays = sanitizeAlertDays(alertSettings?.thresholdDays);
  const urgentThresholdHours = getThresholdHours(thresholdDays);
  const browserAlertsEnabled = Boolean(alertSettings?.browserEnabled);
  const isNotificationSupported = notificationPermission !== "unsupported";

  // ── 1분 주기로 현재 시각 갱신 (탭을 열어둔 상태에서도 마감 임박 알림 자동 감지) ──
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  // ── 기본 자동 켜짐: 브라우저 알림 권한이 미설정(default)이면 자동 요청 ──
  useEffect(() => {
    if (!browserAlertsEnabled || !isNotificationSupported) return undefined;
    if (window.Notification.permission !== "default") {
      setNotificationPermission(window.Notification.permission);
      return undefined;
    }

    let cancelled = false;

    async function requestOnce() {
      if (cancelled || hasAutoRequestedPermRef.current) return;
      if (window.Notification.permission !== "default") {
        setNotificationPermission(window.Notification.permission);
        return;
      }
      hasAutoRequestedPermRef.current = true;
      try {
        const result = await window.Notification.requestPermission();
        if (!cancelled) {
          setNotificationPermission(result);
        }
      } catch {
        // 일부 브라우저가 비제스처 요청을 차단하면 아래 첫 클릭 리스너에서 재시도
        hasAutoRequestedPermRef.current = false;
      }
    }

    requestOnce();

    function handleFirstInteraction() {
      if (window.Notification.permission === "default") {
        hasAutoRequestedPermRef.current = false;
        requestOnce();
      }
    }

    window.addEventListener("pointerdown", handleFirstInteraction, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener("pointerdown", handleFirstInteraction);
    };
  }, [browserAlertsEnabled, isNotificationSupported]);

  // ── 알림 센터 팝오버 외부 클릭 / Escape 닫기 ──────────────────
  useEffect(() => {
    if (!isAlertOpen) return undefined;

    function handlePointerDown(event) {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setIsAlertOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsAlertOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isAlertOpen]);

  // ── Available courses (default + user-added) ───────────────
  const availableCourses = useMemo(() => {
    const set = new Set(COURSES);
    board.cards.forEach((card) => {
      if (card.course) set.add(card.course);
    });
    return Array.from(set);
  }, [board.cards]);

  // ── 마감 임박 과제 목록 (D-Day 기준 연동) ─────────────────────
  const upcomingAlertCards = useMemo(
    () => getUpcomingAlertCards(board.cards, urgentThresholdHours, nowMs),
    [board.cards, urgentThresholdHours, nowMs]
  );

  // ── Filtering & Sorting (F1 + F3 + 사용자 D-Day 기준) ────────
  const filteredCards = useMemo(() => {
    const matched = board.cards.filter((card) => {
      if (filters.course !== "all" && card.course !== filters.course) {
        return false;
      }
      return !filters.onlyUrgent || isUrgentCard(card, urgentThresholdHours, nowMs);
    });

    return matched.sort((a, b) => {
      const timeA = Date.parse(a.dueDate);
      const timeB = Date.parse(b.dueDate);
      return (
        (Number.isNaN(timeA) ? Number.MAX_SAFE_INTEGER : timeA) -
        (Number.isNaN(timeB) ? Number.MAX_SAFE_INTEGER : timeB)
      );
    });
  }, [board.cards, filters, urgentThresholdHours, nowMs]);

  const handleOpenCardInBoard = useCallback((card) => {
    if (!card) return;
    setIsAlertOpen(false);
    setViewMode("board");
    setFilters((prev) => ({
      ...prev,
      course: prev.course !== "all" && prev.course !== card.course ? "all" : prev.course,
    }));
    setFocusRequest({
      cardId: card.id,
      column: card.column,
      nonce: Date.now(),
    });
  }, []);

  // ── 2단계 마감 알림: 브라우저 데스크톱 알림 (중복 방지) ───────
  useEffect(() => {
    if (!browserAlertsEnabled || !isNotificationSupported) return;
    if (window.Notification.permission !== "granted") return;

    const newAlerts = selectUnnotifiedAlerts(
      upcomingAlertCards,
      notifiedAlerts,
      thresholdDays
    );
    if (newAlerts.length === 0) return;

    const payload = buildBrowserNotificationPayload(newAlerts, thresholdDays, nowMs);
    if (!payload) return;

    try {
      const notification = new window.Notification(payload.title, {
        body: payload.body,
        tag: payload.tag,
      });
      notification.onclick = () => {
        window.focus();
        handleOpenCardInBoard(newAlerts[0]);
        notification.close();
      };
      setNotifiedAlerts((prev) => mergeNotifiedKeys(prev, newAlerts, thresholdDays));
    } catch {
      // 일부 브라우저 정책에서 Notification 생성 실패 시 앱 내 알림 센터로만 유지
    }
  }, [
    browserAlertsEnabled,
    isNotificationSupported,
    upcomingAlertCards,
    notifiedAlerts,
    thresholdDays,
    nowMs,
    setNotifiedAlerts,
    handleOpenCardInBoard,
  ]);

  const handleChangeThresholdDays = useCallback(
    (nextDays) => {
      const safeDays = sanitizeAlertDays(nextDays);
      setAlertSettings((prev) => ({
        ...DEFAULT_ALERT_SETTINGS,
        ...prev,
        thresholdDays: safeDays,
      }));
      setAlertNotice("");
    },
    [setAlertSettings]
  );

  const handleToggleBrowserAlerts = useCallback(async () => {
    if (!isNotificationSupported) {
      setAlertNotice("현재 브라우저는 데스크톱 알림을 지원하지 않습니다.");
      return;
    }

    if (browserAlertsEnabled && window.Notification.permission === "granted") {
      setAlertSettings((prev) => ({
        ...DEFAULT_ALERT_SETTINGS,
        ...prev,
        browserEnabled: false,
      }));
      setAlertNotice("브라우저 데스크톱 알림을 껐습니다.");
      return;
    }

    let permission = window.Notification.permission;
    if (permission === "default") {
      try {
        permission = await window.Notification.requestPermission();
      } catch {
        setAlertNotice("알림 권한 요청 중 오류가 발생했습니다.");
        return;
      }
    }
    setNotificationPermission(permission);

    if (permission === "granted") {
      setAlertSettings((prev) => ({
        ...DEFAULT_ALERT_SETTINGS,
        ...prev,
        browserEnabled: true,
      }));
      setAlertNotice(
        `브라우저 알림이 켜졌습니다. D-${thresholdDays} 이내 새 마감 임박 과제를 OS 알림으로 알려드립니다.`
      );
      return;
    }

    setAlertSettings((prev) => ({
      ...DEFAULT_ALERT_SETTINGS,
      ...prev,
      browserEnabled: false,
    }));
    setAlertNotice("알림 권한이 허용되지 않았습니다. 앱 내 알림 센터는 계속 사용할 수 있습니다.");
  }, [browserAlertsEnabled, isNotificationSupported, setAlertSettings, thresholdDays]);

  const handleSendTestNotification = useCallback(() => {
    if (!isNotificationSupported || window.Notification.permission !== "granted") {
      setAlertNotice("브라우저 알림 권한을 먼저 허용해 주세요.");
      return;
    }
    try {
      const body =
        upcomingAlertCards.length > 0
          ? `현재 D-${thresholdDays} 이내 마감 임박 과제가 ${upcomingAlertCards.length}건 있습니다.`
          : `D-${thresholdDays} 기준 마감 알림이 정상적으로 연결되었습니다.`;
      new window.Notification("[LMS 과제 칸반 보드] 마감 알림 테스트", {
        body,
        tag: `lms-kanban-test-${Date.now()}`,
      });
      setAlertNotice("테스트 OS 알림을 보냈습니다.");
    } catch {
      setAlertNotice("테스트 알림을 표시하지 못했습니다. OS 알림 설정을 확인해 주세요.");
    }
  }, [isNotificationSupported, upcomingAlertCards.length, thresholdDays]);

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
    setNowMs(Date.now());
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
        setNotifiedAlerts({});
        setConfirmState(null);
      },
    });
  }, [resetBoard, setNotifiedAlerts]);

  const closeActionMenu = () => {
    const menu = actionMenuRef.current;
    if (!menu) return;
    menu.querySelector("summary")?.focus();
    menu.open = false;
  };

  const handleToggleAlertPanel = () => {
    if (actionMenuRef.current?.open) {
      actionMenuRef.current.open = false;
    }
    setIsAlertOpen((prev) => !prev);
  };

  const isCalendarMode = viewMode === "calendar";
  const topUrgentCard = upcomingAlertCards[0] || null;
  const topUrgentDue = topUrgentCard ? getDueStatus(topUrgentCard.dueDate, false, nowMs) : null;
  const alertBannerSig = topUrgentCard
    ? `${thresholdDays}:${upcomingAlertCards.map((c) => c.id).join(",")}`
    : "";
  const showAutoAlertBanner = Boolean(
    topUrgentCard && alertBannerSig && dismissedBannerSig !== alertBannerSig
  );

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
            aria-label={`마감 알림 센터 (${upcomingAlertCards.length}건)`}
            aria-expanded={isAlertOpen}
            aria-haspopup="dialog"
            title={`마감 알림 센터 (D-${thresholdDays} 이내 ${upcomingAlertCards.length}건)`}
            onClick={handleToggleAlertPanel}
            className={`relative inline-flex size-9 cursor-pointer items-center justify-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#79c0ff] ${
              isAlertOpen
                ? "border-[#d29922] bg-[#382815] text-[#f2cc60]"
                : "border-[#30363d] bg-[#161b22] text-[#c9d1d9] hover:bg-[#21262d]"
            }`}
          >
            <Bell size={16} aria-hidden="true" />
            {upcomingAlertCards.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 inline-flex min-w-4.5 items-center justify-center rounded-full bg-[#da3633] px-1 py-0.5 text-[0.65rem] leading-none font-bold text-white shadow">
                {upcomingAlertCards.length > 99 ? "99+" : upcomingAlertCards.length}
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
            className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md border px-2.5 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#79c0ff] ${
              isCalendarMode
                ? "border-[#58a6ff] bg-[#1f3f62] text-white hover:bg-[#264d77]"
                : "border-[#30363d] bg-[#161b22] text-[#e6edf3] hover:border-[#58a6ff] hover:bg-[#21262d]"
            }`}
          >
            {isCalendarMode ? (
              <>
                <Columns3 size={16} aria-hidden="true" />
                <span>보드로 보기</span>
              </>
            ) : (
              <>
                <CalendarDays size={16} aria-hidden="true" />
                <span>캘린더로 보기</span>
              </>
            )}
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
            onToggle={(event) => {
              if (event.currentTarget.open) {
                setIsAlertOpen(false);
              }
            }}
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

        {isAlertOpen && (
          <DeadlineAlertPanel
            thresholdDays={thresholdDays}
            browserEnabled={browserAlertsEnabled}
            notificationPermission={notificationPermission}
            isNotificationSupported={isNotificationSupported}
            alertCards={upcomingAlertCards}
            noticeMessage={alertNotice}
            nowMs={nowMs}
            onChangeThresholdDays={handleChangeThresholdDays}
            onToggleBrowserAlerts={handleToggleBrowserAlerts}
            onSendTestNotification={handleSendTestNotification}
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

      {showAutoAlertBanner && topUrgentCard && topUrgentDue && (
        <div
          className="mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[#d29922]/55 bg-[#382815]/85 px-3.5 py-2.5 text-sm text-[#fde68a]"
          role="status"
          aria-live="polite"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <BellRing size={16} className="mt-0.5 shrink-0 text-[#ffba74]" aria-hidden="true" />
            <p className="min-w-0 leading-snug">
              <strong className="mr-1.5 font-semibold text-[#ffba74]">
                D-{thresholdDays} 마감 알림 ({upcomingAlertCards.length}건)
              </strong>
              <span className="font-medium text-[#fff3cd]">[{topUrgentCard.title}]</span>{" "}
              <span className="text-xs text-[#fde68a]/90">
                {topUrgentDue.label} · {topUrgentDue.formattedDate}
                {upcomingAlertCards.length > 1 && ` 외 ${upcomingAlertCards.length - 1}건`}
              </span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleOpenCardInBoard(topUrgentCard)}
              className="inline-flex min-h-7 cursor-pointer items-center rounded-md border border-[#f2cc60]/50 bg-[#d29922]/25 px-2.5 text-xs font-semibold text-[#fef3c7] hover:bg-[#d29922]/40 focus-visible:outline-2 focus-visible:outline-[#f2cc60]"
            >
              바로 보기
            </button>
            <button
              type="button"
              onClick={() => setIsAlertOpen(true)}
              className="inline-flex min-h-7 cursor-pointer items-center rounded-md border border-[#f2cc60]/30 bg-transparent px-2 text-xs font-medium text-[#fde68a] hover:bg-[#d29922]/20 focus-visible:outline-2 focus-visible:outline-[#f2cc60]"
            >
              목록
            </button>
            <button
              type="button"
              onClick={() => setDismissedBannerSig(alertBannerSig)}
              aria-label="마감 알림 배너 닫기"
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[#fde68a] hover:bg-[#d29922]/25 focus-visible:outline-2 focus-visible:outline-[#f2cc60]"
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
        alertDays={thresholdDays}
        urgentCount={upcomingAlertCards.length}
        onFilterChange={setFilters}
        onAlertDaysChange={handleChangeThresholdDays}
      />

      {isCalendarMode ? (
        <CalendarView
          cards={filteredCards}
          thresholdDays={thresholdDays}
          urgentThresholdHours={urgentThresholdHours}
          nowMs={nowMs}
          onOpenCardInBoard={handleOpenCardInBoard}
        />
      ) : (
        <Board
          columns={board.columns}
          cards={filteredCards}
          urgentThresholdHours={urgentThresholdHours}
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
