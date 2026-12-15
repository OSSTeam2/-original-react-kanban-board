import { ChevronDown } from "lucide-react";

export default function ScoreSummary({ summary, course, officialScore }) {
  const official = typeof officialScore?.currentScore === "number";
  const percent = official ? Math.round(officialScore.currentScore * 10) / 10 : summary.percentage;

  if (!summary.gradedCount && !summary.pendingCount && !summary.omittedCount) return null;

  return (
    <details className="score-summary group text-sm text-[#c9d5e3]">
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-md border border-[#303c4c] bg-[#171d26] px-3 [&::-webkit-details-marker]:hidden">
        성적 요약
        <ChevronDown className="group-open:rotate-180" size={14} aria-hidden="true" />
      </summary>
      <div className="mt-2 grid gap-1 rounded-md border border-[#303c4c] bg-[#171d26] p-3 text-left text-xs [overflow-wrap:anywhere]">
        <strong>{course === "all" ? "전체 과목" : course} 성적</strong>
        {summary.gradedCount > 0 && (
          <span>채점 완료 {summary.gradedCount}건 · 누적 획득 {summary.earnedPoints} / {summary.possiblePoints}점</span>
        )}
        {percent !== null && <span>{official ? "LMS 공식" : "선택한 과제"} {percent}%</span>}
        {summary.omittedCount > 0 && <span>성적 미반영 {summary.omittedCount}건 제외</span>}
        {summary.pendingCount > 0 && <span>채점 대기 {summary.pendingCount}건</span>}
      </div>
    </details>
  );
}
