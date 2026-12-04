import { useId, useState, useSyncExternalStore } from "react";
import Column from "./Column";
import { useDragAndDrop } from "../hooks/useDragAndDrop";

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
  onCardMove,
  onEditCard,
  onDeleteCard,
}) {
  const mobile = useSyncExternalStore(subscribeToMobileLayout, isMobileLayout);
  const [selectedColumn, setSelectedColumn] = useState(columns[0]);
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
    <main className="grid content-start gap-4">
      {mobile && (
        <div role="tablist" aria-label="과제 진행 상태" className="grid grid-cols-3 gap-2">
          {columns.map((name, index) => {
            const active = name === activeColumn;

            return (
              <button
                key={name}
                id={`${boardId}-tab-${index}`}
                type="button"
                role="tab"
                aria-controls={`${boardId}-panel-${index}`}
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                className="min-h-11 cursor-pointer rounded-md border border-[#30363d] bg-[#161b22] text-sm font-semibold text-[#c9d1d9] aria-selected:border-[#58a6ff] aria-selected:bg-[#1f3f62] aria-selected:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#58a6ff]"
                onClick={() => setSelectedColumn(name)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}

      <div className={mobile ? "grid grid-cols-1" : "grid grid-cols-3 items-start gap-4"}>
        {columns.map((name, index) => (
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
              isDropTarget={dragOverColumn === name}
              draggedCardId={draggedCardId}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onEditCard={onEditCard}
              onDeleteCard={onDeleteCard}
            />
          </div>
        ))}
      </div>
    </main>
  );
}
