import { useRef } from "react";
import { Search, X } from "lucide-react";
import {
  DDAY_OPTIONS,
  getUrgentFilterLabel,
  sanitizeAlertDays,
} from "../utils/deadlineAlerts";

const CONTROL = "min-h-9 min-w-0 rounded-md border border-[#303c4c] bg-[#171d26] text-xs text-[#c9d5e3] [color-scheme:dark] sm:text-sm focus-visible:outline-2 focus-visible:outline-[#79c0ff]";

export default function FilterBar({
  filters,
  courses,
  alertDays = 2,
  urgentCount = 0,
  onFilterChange,
  onAlertDaysChange,
}) {
  const searchRef = useRef(null);
  const safeDays = sanitizeAlertDays(alertDays);
  const setQuery = (query) => onFilterChange({ ...filters, query });

  return (
    <div className="grid min-w-0 grid-cols-[1fr_auto_auto] gap-2 sm:flex sm:flex-wrap sm:items-center" role="group" aria-label="과제 필터">
      <div className={`${CONTROL} col-span-3 flex items-center gap-2 pl-2.5 sm:max-w-80 sm:flex-1 focus-within:border-[#79c0ff]`}>
        <Search size={15} aria-hidden="true" />
        <input
          ref={searchRef}
          className="min-h-8 w-full min-w-0 flex-1 border-0 bg-transparent text-sm text-[#e6edf3] outline-none placeholder:text-[#afbdd0]"
          aria-label="과제명 검색"
          type="text"
          enterKeyHint="search"
          placeholder="과제명 검색"
          value={filters.query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {filters.query && (
          <button
            type="button"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded border-0 hover:bg-[#30363d]"
            aria-label="검색어 지우기"
            onClick={() => {
              setQuery("");
              searchRef.current?.focus();
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <select
        className={`${CONTROL} truncate px-1.5 sm:w-36 sm:px-2`}
        value={filters.course}
        onChange={(event) => onFilterChange({ ...filters, course: event.target.value })}
        aria-label="과목 필터"
      >
        <option value="all">전체 과목</option>
        {courses.map((course) => (
          <option key={course} value={course}>{course}</option>
        ))}
      </select>
      <button
        type="button"
        className={`${CONTROL} inline-flex cursor-pointer items-center justify-center gap-1.5 px-2 sm:px-3 aria-pressed:border-[#517aad] aria-pressed:bg-[#203953] aria-pressed:text-white`}
        aria-pressed={filters.onlyUrgent}
        onClick={() => onFilterChange({ ...filters, onlyUrgent: !filters.onlyUrgent })}
      >
        {getUrgentFilterLabel(safeDays)}
        <span className="font-semibold tabular-nums">{urgentCount}</span>
      </button>
      <select
        className={`${CONTROL} px-1 sm:px-2`}
        value={safeDays}
        onChange={(event) => onAlertDaysChange(Number(event.target.value))}
        aria-label="마감 D-Day 기준"
        title="마감 임박 필터·카드 강조·알림에 적용할 D-Day 기준"
      >
        {DDAY_OPTIONS.map((option) => (
          <option key={option.days} value={option.days}>
            기준: {option.shortLabel}
          </option>
        ))}
      </select>
    </div>
  );
}
