import { useRef } from "react";
import { Search, X } from "lucide-react";
import {
  DDAY_OPTIONS,
  getUrgentFilterLabel,
  sanitizeAlertDays,
} from "../utils/deadlineAlerts";

const CONTROL = "min-h-9 min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-secondary)] shadow-[var(--shadow-xs)] sm:text-sm focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]";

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
      <div className={`${CONTROL} col-span-3 flex items-center gap-2 pl-2.5 sm:max-w-80 sm:flex-1 focus-within:border-[var(--focus-ring)]`}>
        <Search size={15} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        <input
          ref={searchRef}
          className="min-h-8 w-full min-w-0 flex-1 border-0 bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          aria-label="과제명·과목명 검색"
          type="text"
          enterKeyHint="search"
          placeholder="과제명·과목명 검색"
          value={filters.query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {filters.query && (
          <button
            type="button"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md border-0 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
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
        className={`${CONTROL} truncate px-2 sm:w-40`}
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
        className={`${CONTROL} inline-flex cursor-pointer items-center justify-center gap-1.5 px-2.5 font-medium hover:bg-[var(--surface-hover)] sm:px-3 aria-pressed:border-[var(--active-border)] aria-pressed:bg-[var(--active-bg)] aria-pressed:text-[var(--active-text)]`}
        aria-pressed={filters.onlyUrgent}
        onClick={() => onFilterChange({ ...filters, onlyUrgent: !filters.onlyUrgent })}
      >
        {getUrgentFilterLabel(safeDays)}
        <span className="font-semibold tabular-nums">{urgentCount}</span>
      </button>
      <select
        className={`${CONTROL} px-1.5 sm:px-2`}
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
