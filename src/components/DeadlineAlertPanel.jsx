import { Bell, BellOff, BellRing, Clock, Send, X } from "lucide-react";
import { DDAY_OPTIONS, sanitizeAlertDays } from "../utils/deadlineAlerts";
import { getCourseColor, getDueStatus } from "../utils/data";

function getPermissionMeta(permission, browserEnabled, isSupported) {
  if (!isSupported) {
    return {
      label: "브라우저 미지원",
      tone: "border-[#30363d] bg-[#21262d] text-[#8b949e]",
    };
  }
  if (permission === "denied") {
    return {
      label: "권한 차단됨",
      tone: "border-[#f85149]/50 bg-[#f85149]/15 text-[#ffa198]",
    };
  }
  if (browserEnabled && permission === "granted") {
    return {
      label: "자동 켜짐",
      tone: "border-[#238636]/60 bg-[#238636]/20 text-[#7ee787]",
    };
  }
  if (browserEnabled && permission === "default") {
    return {
      label: "권한 허용 대기",
      tone: "border-[#d29922]/60 bg-[#382815] text-[#f2cc60]",
    };
  }
  return {
    label: "꺼짐",
    tone: "border-[#30363d] bg-[#21262d] text-[#c9d1d9]",
  };
}

export default function DeadlineAlertPanel({
  thresholdDays,
  browserEnabled,
  notificationPermission,
  isNotificationSupported,
  alertCards,
  noticeMessage,
  nowMs,
  onChangeThresholdDays,
  onToggleBrowserAlerts,
  onSendTestNotification,
  onSelectCard,
  onClose,
}) {
  const safeDays = sanitizeAlertDays(thresholdDays);
  const permMeta = getPermissionMeta(
    notificationPermission,
    browserEnabled,
    isNotificationSupported
  );
  const canSendTest =
    isNotificationSupported && browserEnabled && notificationPermission === "granted";

  return (
    <div
      role="dialog"
      aria-label="마감 알림 센터"
      className="absolute top-full right-0 z-30 mt-2 w-[min(22rem,calc(100vw-1.5rem))] rounded-xl border border-[#30363d] bg-[#161b22] p-3.5 text-[#e6edf3] shadow-2xl"
    >
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#21262d] pb-2.5">
        <div className="flex items-center gap-2">
          <BellRing size={16} className="text-[#f2cc60]" aria-hidden="true" />
          <h2 className="text-sm font-semibold">마감 알림 센터</h2>
          <span className="rounded-full bg-[#382815] px-2 py-0.5 text-xs font-semibold text-[#f2cc60]">
            {alertCards.length}건
          </span>
        </div>
        <button
          type="button"
          className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-[#8b949e] hover:bg-[#30363d] hover:text-[#e6edf3] focus-visible:outline-2 focus-visible:outline-[#79c0ff]"
          onClick={onClose}
          aria-label="마감 알림 센터 닫기"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="mb-3">
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <span className="text-xs font-semibold text-[#c9d1d9]">D-Day 알림·강조 기준</span>
          <span className="text-[0.68rem] text-[#8b949e]">필터·카드·알림 동시 적용</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="D-Day 기준 선택">
          {DDAY_OPTIONS.map((option) => {
            const active = option.days === safeDays;
            return (
              <button
                key={option.days}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeThresholdDays(option.days)}
                className={`min-h-8 cursor-pointer rounded-md border px-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#79c0ff] ${
                  active
                    ? "border-[#d29922] bg-[#382815] text-[#f2cc60]"
                    : "border-[#30363d] bg-[#0d1117] text-[#c9d1d9] hover:bg-[#21262d]"
                }`}
              >
                {option.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mb-3 rounded-lg border border-[#30363d] bg-[#0d1117] p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {browserEnabled && notificationPermission === "granted" ? (
              <Bell size={15} className="shrink-0 text-[#7ee787]" aria-hidden="true" />
            ) : (
              <BellOff size={15} className="shrink-0 text-[#8b949e]" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#e6edf3]">브라우저 데스크톱 알림</p>
              <span
                className={`mt-0.5 inline-block rounded-full border px-1.5 py-0.2 text-[0.65rem] font-medium ${permMeta.tone}`}
              >
                {permMeta.label}
              </span>
            </div>
          </div>
          <button
            type="button"
            disabled={!isNotificationSupported}
            onClick={onToggleBrowserAlerts}
            className={`min-h-8 shrink-0 cursor-pointer rounded-md border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#79c0ff] disabled:cursor-not-allowed disabled:opacity-50 ${
              browserEnabled && notificationPermission === "granted"
                ? "border-[#30363d] bg-[#21262d] text-[#c9d1d9] hover:bg-[#30363d]"
                : "border-[#388bfd] bg-[#1f6feb] text-white hover:bg-[#2a78e4]"
            }`}
          >
            {browserEnabled && notificationPermission === "granted"
              ? "끄기"
              : browserEnabled && notificationPermission === "default"
                ? "권한 허용"
                : "알림 켜기"}
          </button>
        </div>

        {notificationPermission === "denied" && (
          <p className="mt-2 text-[0.72rem] leading-relaxed text-[#ffa198]">
            브라우저 알림 권한이 차단되어 있습니다. 주소창 왼쪽 사이트 설정에서 알림을 허용해 주세요.
          </p>
        )}

        {canSendTest && (
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#21262d] pt-2">
            <span className="text-[0.7rem] text-[#8b949e]">같은 과제는 중복 알림을 막습니다.</span>
            <button
              type="button"
              onClick={onSendTestNotification}
              className="inline-flex min-h-7 shrink-0 cursor-pointer items-center gap-1 rounded border border-[#30363d] bg-[#161b22] px-2 text-[0.72rem] font-medium text-[#79c0ff] hover:border-[#58a6ff] hover:bg-[#1f3f62]/40 focus-visible:outline-2 focus-visible:outline-[#79c0ff]"
            >
              <Send size={11} aria-hidden="true" />
              테스트 알림
            </button>
          </div>
        )}

        {noticeMessage && (
          <p className="mt-2 text-[0.72rem] leading-snug text-[#f2cc60]" role="status">
            {noticeMessage}
          </p>
        )}
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-semibold text-[#c9d1d9]">
            D-{safeDays} 이내 미제출 과제
          </span>
          {alertCards.length > 0 && (
            <span className="text-[0.68rem] text-[#8b949e]">클릭하면 카드로 이동</span>
          )}
        </div>

        {alertCards.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#30363d] bg-[#0d1117]/70 px-3 py-4 text-center text-xs text-[#8b949e]">
            D-{safeDays} 이내 마감 예정인 미제출 과제가 없습니다.
          </div>
        ) : (
          <ul className="flex max-h-60 flex-col gap-1.5 overflow-y-auto pr-0.5">
            {alertCards.map((card) => {
              const due = getDueStatus(card.dueDate, false, nowMs);
              const courseColor = getCourseColor(card.course);
              return (
                <li key={card.id}>
                  <button
                    type="button"
                    onClick={() => onSelectCard(card)}
                    className="flex w-full cursor-pointer flex-col gap-1 rounded-lg border border-[#30363d] bg-[#0d1117] px-2.5 py-2 text-left transition-colors hover:border-[#d29922]/70 hover:bg-[#1c2128] focus-visible:outline-2 focus-visible:outline-[#79c0ff]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 text-[0.7rem] font-medium text-[#a8b4c2]">
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ background: courseColor }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{card.course || "기타 과목"}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#382815] px-1.5 py-0.5 text-[0.68rem] font-bold text-[#ffba74]">
                        <Clock size={10} aria-hidden="true" />
                        {due.label}
                      </span>
                    </div>
                    <span className="line-clamp-1 text-xs font-semibold text-[#e6edf3]">
                      {card.title}
                    </span>
                    <span className="text-[0.7rem] text-[#8b949e]">
                      {due.formattedDate} · {card.column}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
