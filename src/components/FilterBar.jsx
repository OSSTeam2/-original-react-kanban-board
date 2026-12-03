export default function FilterBar({ filters, courses, onFilterChange }) {
  return (
    <div className="mb-3 flex items-center gap-2" role="group" aria-label="과제 필터">
      <select
        className="min-h-9 min-w-0 max-w-48 flex-1 truncate rounded-md border border-[#30363d] bg-[#161b22] px-2 text-sm text-[#e6edf3] [color-scheme:dark] focus-visible:outline-2 focus-visible:outline-[#79c0ff]"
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
        className={`min-h-9 cursor-pointer rounded-md border px-3 text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#79c0ff] ${filters.onlyUrgent
          ? "border-[#d29922] bg-[#382815] text-[#f2cc60]"
          : "border-[#30363d] bg-[#161b22] text-[#c9d1d9] hover:bg-[#21262d]"}`}
        aria-pressed={filters.onlyUrgent}
        onClick={() => onFilterChange({ ...filters, onlyUrgent: !filters.onlyUrgent })}
      >
        48시간 내 마감
      </button>
    </div>
  );
}
