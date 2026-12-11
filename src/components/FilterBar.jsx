import {
  DDAY_OPTIONS,
  getUrgentFilterLabel,
  sanitizeAlertDays,
} from "../utils/deadlineAlerts";

export default function FilterBar({
  filters,
  courses,
  alertDays = 2,
  urgentCount = 0,
  onFilterChange,
  onAlertDaysChange,
}) {
  const safeDays = sanitizeAlertDays(alertDays);
  const urgentLabel = getUrgentFilterLabel(safeDays);

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="과제 필터">
      <select
        className="min-h-9 min-w-36 max-w-52 flex-1 truncate rounded-md border border-[#30363d] bg-[#161b22] px-2 text-sm text-[#e6edf3] [color-scheme:dark] focus-visible:outline-2 focus-visible:outline-[#79c0ff]"
        value={filters.course}
        onChange={(event) => onFilterChange({ ...filters, course: event.target.value })}
        aria-label="과목 필터"
      >
        <option value="all">전체 과목</option>
        {courses.map((course) => (
          <option key={course} value={course}>
            {course}
          </option>
        ))}
      </select>

      <button
        type="button"
        className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#79c0ff] ${
          filters.onlyUrgent
            ? "border-[#d29922] bg-[#382815] text-[#f2cc60]"
            : "border-[#30363d] bg-[#161b22] text-[#c9d1d9] hover:bg-[#21262d]"
        }`}
        aria-pressed={filters.onlyUrgent}
        onClick={() => onFilterChange({ ...filters, onlyUrgent: !filters.onlyUrgent })}
      >
        <span>{urgentLabel}</span>
        {urgentCount > 0 && (
          <span
            className={`rounded-full px-1.5 py-0.5 text-[0.7rem] leading-none font-semibold ${
              filters.onlyUrgent
                ? "bg-[#d29922]/30 text-[#fde68a]"
                : "bg-[#382815] text-[#ffba74]"
            }`}
          >
            {urgentCount}
          </span>
        )}
      </button>

      {onAlertDaysChange && (
        <select
          className="min-h-9 rounded-md border border-[#30363d] bg-[#161b22] px-2 text-xs font-medium text-[#c9d1d9] [color-scheme:dark] focus-visible:outline-2 focus-visible:outline-[#79c0ff]"
          value={safeDays}
          onChange={(event) => onAlertDaysChange(Number(event.target.value))}
          aria-label="마감 D-Day 기준"
          title="마감 임박 필터·카드 강조·알림에 적용할 D-Day 기준"
        >
          {DDAY_OPTIONS.map((option) => (
            <option key={option.days} value={option.days}>
              기준: {option.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
