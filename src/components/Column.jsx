import { Lock } from "lucide-react";
import Card from "./Card";
import { COLUMN_META } from "../utils/data";

export default function Column({
  name,
  mobile,
  cards,
  urgentThresholdHours,
  nowMs,
  isDropTarget,
  isDropBlocked,
  isLockedColumn,
  lockMessage,
  draggedCardId,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  onQuickMove,
  onEditCard,
  onDeleteCard,
}) {
  const meta = COLUMN_META[name] || {
    accent: "#64748b",
    emptyText: "등록된 카드가 없습니다.",
  };

  const columnClassName = [
    "column",
    isDropTarget ? "drop-target" : "",
    isDropBlocked ? "!border-dashed !border-[var(--danger-bar)] !bg-[var(--danger-bg)]" : "",
    isLockedColumn && !isDropBlocked ? "!border-[var(--urgent-border)]" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section
      className={columnClassName}
      data-column={name}
      onDragOver={(e) => onDragOver(e, name)}
      onDragLeave={onDragLeave}
      onDrop={(e) => onDrop(e, name)}
      role="list"
      aria-label={`${name} 컬럼, ${cards.length}개 과제`}
    >
      <div className="column-header">
        <div className="column-title-wrap">
          <span
            className="size-2.5 shrink-0 rounded-full"
            style={{ background: meta.accent }}
            aria-hidden="true"
          />
          <h2 className="column-title">{name}</h2>
          {isLockedColumn && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--urgent-border)] bg-[var(--urgent-bg)] px-2 py-0.5 text-[0.66rem] font-semibold text-[var(--urgent-text)]">
              <Lock size={10} aria-hidden="true" />
              이동 제한
            </span>
          )}
        </div>
        <span className="column-count">{cards.length}</span>
      </div>

      {isDropBlocked && (
        <div
          className="mb-2.5 flex items-start gap-1.5 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-2.5 py-2 text-xs leading-snug text-[var(--danger-text)]"
          role="status"
        >
          <Lock size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{lockMessage || "이 컬럼으로는 직접 이동할 수 없습니다."}</span>
        </div>
      )}

      <div className="column-cards">
        {cards.length === 0 ? (
          <div className="column-empty">
            {mobile ? "이 컬럼에 과제가 없습니다." : meta.emptyText}
          </div>
        ) : (
          cards.map((card) => (
            <Card
              key={card.id}
              card={card}
              mobile={mobile}
              urgentThresholdHours={urgentThresholdHours}
              nowMs={nowMs}
              isDragging={card.id === draggedCardId}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onQuickMove={onQuickMove}
              onEdit={onEditCard}
              onDelete={onDeleteCard}
            />
          ))
        )}
      </div>
    </section>
  );
}
