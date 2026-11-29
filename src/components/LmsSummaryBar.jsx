import { useMemo } from "react";
import { isUrgentCard } from "../utils/data";

function formatSyncTime(isoString) {
  if (!isoString) return "아직 동기화 전";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "동기화 기록 없음";
  return date.toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function LmsSummaryBar({
  cards,
  lastSyncedAt,
  isUrgentFilterActive,
  onToggleUrgentFilter,
}) {
  const stats = useMemo(() => {
    const total = cards.length;
    const submittedCount = cards.filter((c) => c.submitted || c.column === "제출 완료").length;
    const unsubmittedCount = total - submittedCount;
    const urgentCount = cards.filter((c) => isUrgentCard(c)).length;
    const completionRate = total > 0 ? Math.round((submittedCount / total) * 100) : 0;

    return {
      total,
      submittedCount,
      unsubmittedCount,
      urgentCount,
      completionRate,
    };
  }, [cards]);

  return (
    <section className="summary-section" aria-label="LMS 과제 진행 요약">
      <div className="summary-grid">
        <div className="summary-card">
          <span className="summary-label">전체 과제</span>
          <strong className="summary-value">{stats.total}개</strong>
          <span className="summary-sub">최근 동기화: {formatSyncTime(lastSyncedAt)}</span>
        </div>

        <div className="summary-card">
          <span className="summary-label">미제출 과제</span>
          <strong className="summary-value summary-value--warn">
            {stats.unsubmittedCount}개
          </strong>
          <span className="summary-sub">시작 전 · 진행 중 합계</span>
        </div>

        <button
          type="button"
          className={`summary-card summary-card--interactive ${
            isUrgentFilterActive ? "summary-card--active" : ""
          }`}
          aria-pressed={isUrgentFilterActive}
          onClick={onToggleUrgentFilter}
        >
          <span className="summary-label">48시간 내 마감</span>
          <strong className="summary-value summary-value--danger">{stats.urgentCount}개</strong>
          <span className="summary-sub">
            {isUrgentFilterActive ? "필터 해제" : "해당 과제만 보기"}
          </span>
        </button>

        <div className="summary-card summary-card--progress">
          <div className="summary-progress-header">
            <span className="summary-label">전체 제출률</span>
            <strong className="summary-rate">{stats.completionRate}%</strong>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-valuenow={stats.completionRate}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="전체 과제 제출률"
          >
            <div
              className="progress-fill"
              style={{ width: `${stats.completionRate}%` }}
            />
          </div>
          <span className="summary-sub">
            제출 완료 {stats.submittedCount} / {stats.total}개
          </span>
        </div>
      </div>
    </section>
  );
}
