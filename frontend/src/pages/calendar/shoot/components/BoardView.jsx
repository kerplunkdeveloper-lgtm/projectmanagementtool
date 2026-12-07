import { useMemo, useState } from "react";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { LuInfo } from "react-icons/lu";
import { PRIMARY_STATUSES, EXCEPTION_STATUSES, statusTone } from "../shootConfig";
import { compareShoots, hasReport, statusTargets } from "../shootUtils";
import { ShootCard } from "./ShootCard";
import { Dot, Skeleton } from "./ui";

function BoardColumn({ status, shoots, conflicts, today, onOpen, access, dragging }) {
  const blocked = Boolean(dragging) && dragging.from !== status && !dragging.allowed.has(status);
  const needsReport = Boolean(dragging) && status === "Shoot Completed" && !dragging.hasReport && dragging.allowed.has(status);
  return (
    <div className="sc-col" style={{ "--tone": statusTone(status) }}>
      <div className="sc-col-head">
        <Dot tone={statusTone(status)} />
        <span className="sc-col-title sc-truncate flex-1">{status}</span>
        <span className="sc-tab-count">{shoots.length}</span>
      </div>
      <Droppable droppableId={status} isDropDisabled={blocked}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={`sc-col-body ${snapshot.isDraggingOver ? "is-over" : ""} ${blocked ? "is-blocked" : ""}`}
          >
            {shoots.map((shoot, index) => (
              <Draggable
                key={shoot._id}
                draggableId={String(shoot._id)}
                index={index}
                isDragDisabled={statusTargets(shoot, access).length === 0}
              >
                {(dragProvided, dragSnapshot) => (
                  <div ref={dragProvided.innerRef} {...dragProvided.draggableProps} {...dragProvided.dragHandleProps}>
                    <ShootCard
                      shoot={shoot}
                      onOpen={onOpen}
                      conflicts={conflicts.get(shoot._id)}
                      today={today}
                      showDate
                      showStatus={false}
                      isDragging={dragSnapshot.isDragging}
                    />
                  </div>
                )}
              </Draggable>
            ))}
            {provided.placeholder}
            {shoots.length === 0 && !snapshot.isDraggingOver && (
              <div className="sc-col-empty">{dragging ? (blocked ? "Not allowed" : needsReport ? "Opens completion report" : "Drop here") : "No shoots"}</div>
            )}
            {needsReport && shoots.length > 0 && <div className="sc-col-empty">Opens completion report</div>}
          </div>
        )}
      </Droppable>
    </div>
  );
}

export function BoardView({ shoots, conflicts, today, onOpen, onMove, access, loading }) {
  const [dragging, setDragging] = useState(null);

  const columns = useMemo(() => {
    const map = new Map([...PRIMARY_STATUSES, ...EXCEPTION_STATUSES].map((status) => [status, []]));
    shoots.forEach((shoot) => map.get(shoot.status)?.push(shoot));
    map.forEach((list) => list.sort(compareShoots));
    return map;
  }, [shoots]);

  const byId = useMemo(() => new Map(shoots.map((shoot) => [String(shoot._id), shoot])), [shoots]);

  const onDragStart = (start) => {
    const shoot = byId.get(start.draggableId);
    if (!shoot) return;
    setDragging({
      id: start.draggableId,
      from: shoot.status,
      hasReport: hasReport(shoot),
      allowed: new Set(statusTargets(shoot, access)),
    });
  };

  const onDragEnd = (result) => {
    setDragging(null);
    const { destination, draggableId } = result;
    if (!destination) return;
    const shoot = byId.get(draggableId);
    if (!shoot || shoot.status === destination.droppableId) return;
    onMove(shoot, destination.droppableId);
  };

  if (loading && !shoots.length) {
    return (
      <div className="sc-board">
        {PRIMARY_STATUSES.slice(0, 5).map((status) => (
          <div key={status} className="sc-col p-3 gap-2.5">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ))}
      </div>
    );
  }

  const renderColumn = (status) => (
    <BoardColumn
      key={status}
      status={status}
      shoots={columns.get(status) || []}
      conflicts={conflicts}
      today={today}
      onOpen={onOpen}
      access={access}
      dragging={dragging}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-center gap-1.5 text-[0.75rem] sc-subtle">
        <LuInfo className="h-3.5 w-3.5 shrink-0" />
        Drag a card to move it along the workflow. Dropping into Shoot Completed opens the completion report.
      </p>
      <DragDropContext onDragStart={onDragStart} onDragEnd={onDragEnd}>
        <div className="sc-board">
          {PRIMARY_STATUSES.map(renderColumn)}
          <div className="sc-board-sep" aria-hidden="true">
            <span>Exceptions</span>
          </div>
          {EXCEPTION_STATUSES.map(renderColumn)}
        </div>
      </DragDropContext>
    </div>
  );
}
