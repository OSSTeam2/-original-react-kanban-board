import { Bell, BellOff, BellRing, Clock, X } from "lucide-react";
import { DDAY_OPTIONS, sanitizeAlertDays } from "../utils/deadlineAlerts";
import { getCourseColor, getDueStatus } from "../utils/data";

export default function DeadlineAlertPanel({
  thresholdDays,
  browserEnabled,
  permission,
  isSupported,
  alertCards,
  nowMs,
  onChangeThresholdDays,
  onToggleBrowserAlerts,
  onSelectCard,
  onClose,
}) {
  const safeDays = sanitizeAlertDays(thresholdDays);
  const isActive = isSupported && browserEnabled && permission === "granted";

  const statusText = !isSupported
    ? "미지원"
    : permission === "denied"
      ? "권한 차단됨"
      : isActive
        ? "자동 켜짐"
        : browserEnabled && permission === "default"
          ? "권한 허용 대기"
          : "꺼짐";

  return (
    <div
      role="dialog"
      aria-label="마감 알림 센터"
      className="absolute top-full right-0 z-30 mt-2 w-[min(21rem,calc(100vw-1.5rem))] rounded-xl border border-[#30363d] bg-[#161b22] p-3.5 text-[#e6edf3] shadow-2xl"
    >
      <div className="mb-3 flex items-center justify-between border-b border-[#21262d] pb-2">
        <div className="flex items-center gap-2">
          <BellRing size={15} className="text-[#f2cc60]" aria-hidden="true" />
          <h2 className="text-sm font-semibold">마감 알림</h2>
          <span className="rounded-full bg-[#382815] px-2 py-0.5 text-xs font-semibold text-[#f2cc60]">
            {alertCards.length}건
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="마감 알림 닫기"
          className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-[#8b949e] hover:bg-[#30363d] hover:text-[#e6edf3]"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>

      {/* D-Day 기준 설정 */}
      <div className="mb-3">
        <p className="mb-1.5 text-xs font-medium text-[#a8b4c2]">
          D-Day 기준 <span className="text-[#8b949e]">(필터·강조·알림 동시 적용)</span>
        </p>
        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="D-Day 기준 선택">
          {DDAY_OPTIONS.map((opt) => (
            <button
              key={opt.days}
              type="button"
              aria-pressed={opt.days === safeDays}
              onClick={() => onChangeThresholdDays(opt.days)}
              className={`min-h-8 cursor-pointer rounded-md border text-xs font-semibold ${
                opt.days === safeDays
                  ? "border-[#d29922] bg-[#382815] text-[#f2cc60]"
                  : "border-[#30363d] bg-[#0d1117] text-[#c9d1d9] hover:bg-[#21262d]"
              }`}
            >
              {opt.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {/* 브라우저 OS 알림 토글 */}
      <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-[#30363d] bg-[#0d1117] px-2.5 py-2">
        <div className="flex items-center gap-2 text-xs">
          {isActive ? (
            <Bell size={14} className="text-[#7ee787]" aria-hidden="true" />
          ) : (
            <BellOff size={14} className="text-[#8b949e]" aria-hidden="true" />
          )}
          <div>
            <p className="font-semibold text-[#e6edf3]">OS 데스크톱 알림</p>
            <p className="text-[0.68rem] text-[#8b949e]">{statusText}</p>
          </div>
        </div>
        <button
          type="button"
          disabled={!isSupported}
          onClick={onToggleBrowserAlerts}
          className={`min-h-8 cursor-pointer rounded-md border px-2.5 text-xs font-semibold disabled:opacity-50 ${
            isActive
              ? "border-[#30363d] bg-[#21262d] text-[#c9d1d9] hover:bg-[#30363d]"
              : "border-[#388bfd] bg-[#1f6feb] text-white hover:bg-[#2a78e4]"
          }`}
        >
          {isActive ? "끄기" : permission === "default" && browserEnabled ? "권한 허용" : "켜기"}
        </button>
      </div>

      {permission === "denied" && (
        <p className="mb-2.5 text-[0.72rem] text-[#ffa198]">
          브라우저 사이트 설정에서 알림 권한을 허용하면 OS 알림이 표시됩니다.
        </p>
      )}

      {/* 마감 임박 미제출 과제 목록 */}
      {alertCards.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[#30363d] bg-[#0d1117]/70 py-4 text-center text-xs text-[#8b949e]">
          D-{safeDays} 이내 마감 예정인 미제출 과제가 없습니다.
        </p>
      ) : (
        <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
          {alertCards.map((card) => {
            const due = getDueStatus(card.dueDate, false, nowMs);
            return (
              <li key={card.id}>
                <button
                  type="button"
                  onClick={() => onSelectCard(card)}
                  className="flex w-full cursor-pointer flex-col gap-0.5 rounded-lg border border-[#30363d] bg-[#0d1117] px-2.5 py-2 text-left hover:border-[#d29922]/70 hover:bg-[#1c2128]"
                >
                  <div className="flex items-center justify-between gap-2 text-[0.7rem]">
                    <span className="flex min-w-0 items-center gap-1.5 text-[#a8b4c2]">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ background: getCourseColor(card.course) }}
                      />
                      <span className="truncate">{card.course || "기타 과목"}</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 font-bold text-[#ffba74]">
                      <Clock size={10} aria-hidden="true" />
                      {due.label}
                    </span>
                  </div>
                  <span className="truncate text-xs font-semibold text-[#e6edf3]">{card.title}</span>
                  <span className="text-[0.68rem] text-[#8b949e]">
                    {due.formattedDate} · {card.column}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
