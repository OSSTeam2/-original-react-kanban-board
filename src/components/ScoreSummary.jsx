import { ChevronDown } from "lucide-react";

export default function ScoreSummary({ summary, course, officialScore }) {
  const official = typeof officialScore?.currentScore === "number";
  const percent = official ? Math.round(officialScore.currentScore * 10) / 10 : summary.percentage;

  if (!summary.gradedCount && !summary.pendingCount && !summary.omittedCount) return null;

  return (
    <details className="score-summary group text-sm text-[var(--text-secondary)]">
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-medium text-[var(--text-primary)] shadow-[var(--shadow-xs)] hover:bg-[var(--surface-hover)] [&::-webkit-details-marker]:hidden">
        <span>성적 요약</span>
        {percent !== null && (
          <span className="rounded-full bg-[var(--done-bg)] px-2 py-0.5 text-xs font-bold text-[var(--done-text)] tabular-nums">
            {percent}%
          </span>
        )}
        <ChevronDown className="text-[var(--text-muted)] group-open:rotate-180" size={14} aria-hidden="true" />
      </summary>
      <div className="mt-2 grid gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-left text-xs text-[var(--text-secondary)] shadow-[var(--shadow-card)] [overflow-wrap:anywhere]">
        <strong className="text-[var(--text-primary)]">{course === "all" ? "전체 과목" : course} 성적</strong>
        {summary.gradedCount > 0 && (
          <span>채점 완료 {summary.gradedCount}건 · 누적 획득 {summary.earnedPoints} / {summary.possiblePoints}점</span>
        )}
        {percent !== null && (
          <span className="font-semibold text-[var(--done-text)]">
            {official ? "LMS 공식" : "선택한 과제"} {percent}%
          </span>
        )}
        {summary.omittedCount > 0 && <span className="text-[var(--text-muted)]">성적 미반영 {summary.omittedCount}건 제외</span>}
        {summary.pendingCount > 0 && <span className="text-[var(--text-muted)]">채점 대기 {summary.pendingCount}건</span>}
      </div>
    </details>
  );
}
