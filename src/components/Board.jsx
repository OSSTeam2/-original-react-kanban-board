import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Column from "./Column";
import { useDragAndDrop } from "../hooks/useDragAndDrop";
import { evaluateCardMove } from "../utils/cardRules";

const MOBILE_BOARD_QUERY = "(max-width: 768px)";

function subscribeToMobileLayout(onChange) {
  const media = window.matchMedia(MOBILE_BOARD_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function isMobileLayout() {
  return window.matchMedia(MOBILE_BOARD_QUERY).matches;
}

export default function Board({
  columns,
  cards,
  filtered,
  urgentThresholdHours = 48,
  nowMs,
  focusRequest = null,
  onCardMove,
  onEditCard,
  onDeleteCard,
}) {
  const mobile = useSyncExternalStore(subscribeToMobileLayout, isMobileLayout);
  const [selectedColumn, setSelectedColumn] = useState(
    () => (filtered && cards.length ? cards[0].column : columns[0])
  );
  const [pendingFocusCardId, setPendingFocusCardId] = useState(null);
  const boardRef = useRef(null);
  const activeColumn = columns.includes(selectedColumn) ? selectedColumn : columns[0];
  const boardId = useId();
  const {
    draggedCardId,
    dragOverColumn,
    handleDragStart,
    handleDragEnd,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  } = useDragAndDrop(onCardMove);
  const draggedCard = draggedCardId ? cards.find((c) => c.id === draggedCardId) : null;

  function handleQuickMove(cardId, targetColumn) {
    const targetCard = cards.find((card) => card.id === cardId);
    const evaluation = targetCard ? evaluateCardMove(targetCard, targetColumn) : null;

    onCardMove(cardId, targetColumn);

    if (evaluation?.allowed) {
      if (mobile) {
        setSelectedColumn(targetColumn);
      }
      setPendingFocusCardId(cardId);
    }
  }

  useEffect(() => {
    if (!focusRequest?.cardId) return;
    if (mobile && focusRequest.column && columns.includes(focusRequest.column)) {
      setSelectedColumn(focusRequest.column);
    }
    setPendingFocusCardId(focusRequest.cardId);
  }, [focusRequest, mobile, columns]);

  useEffect(() => {
    if (!pendingFocusCardId) return;

    const movedCard = cards.find((card) => card.id === pendingFocusCardId);
    if (movedCard && mobile && movedCard.column !== activeColumn) {
      return;
    }

    const cardEl = Array.from(
      boardRef.current?.querySelectorAll("[data-card-id]") ?? []
    ).find((el) => el.dataset.cardId === pendingFocusCardId);

    if (cardEl) {
      cardEl.focus();
      cardEl.scrollIntoView?.({ block: "nearest" });
    }
    setPendingFocusCardId(null);
  }, [pendingFocusCardId, cards, activeColumn, mobile]);

  function handleTabKeyDown(event, index) {
    let nextIndex;
    switch (event.key) {
      case "ArrowLeft":
        nextIndex = (index - 1 + columns.length) % columns.length;
        break;
      case "ArrowRight":
        nextIndex = (index + 1) % columns.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = columns.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    setSelectedColumn(columns[nextIndex]);
    event.currentTarget.ownerDocument.getElementById(`${boardId}-tab-${nextIndex}`)?.focus();
  }

  return (
    <main ref={boardRef} className="grid content-start gap-4">
      {mobile && (
        <div role="tablist" aria-label="과제 진행 상태" className="grid grid-cols-3 gap-2">
          {columns.map((name, index) => {
            const active = name === activeColumn;
            const count = cards.filter((card) => card.column === name).length;

            return (
              <button
                key={name}
                id={`${boardId}-tab-${index}`}
                type="button"
                role="tab"
                aria-controls={`${boardId}-panel-${index}`}
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                className="flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-sm font-semibold text-[var(--text-secondary)] shadow-[var(--shadow-xs)] aria-selected:border-[var(--active-border)] aria-selected:bg-[var(--active-bg)] aria-selected:text-[var(--active-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                onClick={() => setSelectedColumn(name)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                <span className="truncate">{name}</span>
                <span className={`min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs leading-none font-bold tabular-nums ${active ? "bg-white/25 text-current" : "bg-[var(--column-count-bg)] text-[var(--column-count-text)]"}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className={mobile ? "grid grid-cols-1" : "grid grid-cols-3 items-start gap-4"}>
        {columns.map((name, index) => {
          const dropEvaluation = draggedCard ? evaluateCardMove(draggedCard, name) : null;
          const isLockedColumn = Boolean(
            draggedCard &&
              dropEvaluation &&
              !dropEvaluation.allowed &&
              dropEvaluation.code !== "SAME_COLUMN"
          );
          const isDropTarget = dragOverColumn === name && Boolean(dropEvaluation?.allowed);
          const isDropBlocked = dragOverColumn === name && isLockedColumn;

          return (
            <div
              key={name}
              id={mobile ? `${boardId}-panel-${index}` : undefined}
              role={mobile ? "tabpanel" : undefined}
              aria-labelledby={mobile ? `${boardId}-tab-${index}` : undefined}
              tabIndex={mobile ? 0 : undefined}
              hidden={mobile && name !== activeColumn}
              className="min-w-0"
            >
              <Column
                name={name}
                mobile={mobile}
                cards={cards.filter((card) => card.column === name)}
                urgentThresholdHours={urgentThresholdHours}
                nowMs={nowMs}
                isDropTarget={isDropTarget}
                isDropBlocked={isDropBlocked}
                isLockedColumn={isLockedColumn}
                lockMessage={isLockedColumn ? dropEvaluation.reason : ""}
                draggedCardId={draggedCardId}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onQuickMove={handleQuickMove}
                onEditCard={onEditCard}
                onDeleteCard={onDeleteCard}
              />
            </div>
          );
        })}
      </div>
    </main>
  );
}
