"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { TicketDialog } from "@/components/TicketDialog";
import { ReportDialog } from "@/components/ReportDialog";
import { showToast } from "@/lib/client-toast";
import type { BoardColumn, BoardData, BoardTicket } from "@/lib/domain/board-data";

const STATUS_OPTIONS = [
  { value: "TODO", label: "Cần làm" },
  { value: "IN_PROGRESS", label: "Đang làm" },
  { value: "IN_REVIEW", label: "Chờ review" },
  { value: "DONE", label: "Hoàn tất" },
];

const COLUMN_KEYS = new Set(STATUS_OPTIONS.map((o) => o.value));

function findColumnKey(columns: BoardColumn[], id: string): string | null {
  if (COLUMN_KEYS.has(id)) return id;
  for (const col of columns) {
    if (col.tickets.some((t) => t.id === id)) return col.key;
  }
  return null;
}

function findTicket(columns: BoardColumn[], id: string): BoardTicket | null {
  for (const col of columns) {
    const found = col.tickets.find((t) => t.id === id);
    if (found) return found;
  }
  return null;
}

function TicketCardBody({
  ticket,
  busy,
  isOverlay = false,
  onQuickStatus,
  onEdit,
  onReport,
}: {
  ticket: BoardTicket;
  busy?: boolean;
  isOverlay?: boolean;
  onQuickStatus?: (ticket: BoardTicket, nextStatus: string) => void;
  onEdit?: (ticket: BoardTicket) => void;
  onReport?: (ticket: BoardTicket) => void;
}) {
  const done = ticket.acTotal > 0 && ticket.acPassed === ticket.acTotal;
  const pct = ticket.acTotal > 0 ? Math.round((ticket.acPassed / ticket.acTotal) * 100) : 0;

  return (
    <>
      <div className="bcard-top">
        <span className="bcard-code-group">
          <span className="bcard-grip" aria-hidden="true" title="Kéo để di chuyển thẻ">
            ⋮⋮
          </span>
          <span className="code">{ticket.code}</span>
        </span>
        <span className="chip">{ticket.points} điểm</span>
      </div>
      <h3>{ticket.title}</h3>
      <div className={`ac${done ? " done" : ""}`}>
        <span className="bar">
          <i style={{ width: `${pct}%` }} />
        </span>
        <span>
          AC {ticket.acPassed}/{ticket.acTotal}
        </span>
      </div>
      <div className="bcard-foot">
        {ticket.assigneeInitials && (
          <span className="avatar sm" title={ticket.assigneeName ?? undefined}>
            {ticket.assigneeInitials}
          </span>
        )}
        <span className="who">{ticket.assigneeName ?? "Chưa giao"}</span>
        {ticket.prLabel && <span className={`chip ${ticket.prTone}`}>{ticket.prLabel}</span>}
        {ticket.prOverdue && <span className="chip rose">PR quá 4h</span>}
      </div>
      {!isOverlay && onQuickStatus && onEdit && (
        <div
          className="bcard-actions"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <select
            className="board-status-select"
            aria-label={`Đổi trạng thái ${ticket.code}`}
            value={ticket.status}
            disabled={busy}
            onChange={(event) => onQuickStatus(ticket, event.target.value)}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {onReport && (
            <button
              className="btn ghost sm"
              type="button"
              title="Báo rủi ro sớm cho Tech Lead hoặc tạo Issue gắn với Task này"
              onClick={() => onReport(ticket)}
            >
              ! Báo
            </button>
          )}
          <button
            className="btn ghost sm"
            type="button"
            onClick={() => onEdit(ticket)}
          >
            Sửa
          </button>
        </div>
      )}
    </>
  );
}

function SortableTicketCard({
  ticket,
  busy,
  onQuickStatus,
  onEdit,
  onReport,
}: {
  ticket: BoardTicket;
  busy: boolean;
  onQuickStatus: (ticket: BoardTicket, nextStatus: string) => void;
  onEdit: (ticket: BoardTicket) => void;
  onReport: (ticket: BoardTicket) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: ticket.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`bcard bcard-draggable${isDragging ? " is-dragging" : ""}`}
      {...attributes}
      {...listeners}
    >
      <TicketCardBody
        ticket={ticket}
        busy={busy}
        onQuickStatus={onQuickStatus}
        onEdit={onEdit}
        onReport={onReport}
      />
    </article>
  );
}

function DroppableColumn({
  column,
  isOverColumn,
  busyId,
  onQuickStatus,
  onEdit,
  onReport,
}: {
  column: BoardColumn;
  isOverColumn: boolean;
  busyId: string | null;
  onQuickStatus: (ticket: BoardTicket, nextStatus: string) => void;
  onEdit: (ticket: BoardTicket) => void;
  onReport: (ticket: BoardTicket) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.key });
  const highlight = isOver || isOverColumn;

  return (
    <div
      ref={setNodeRef}
      className={`col col-dropzone${highlight ? " is-over" : ""}`}
      data-column={column.key}
    >
      <div className="col-head">
        <span className="col-title">
          <span className="dot" style={{ background: column.dotColor }} />
          {column.label}
        </span>
        <span className="count">{column.tickets.length}</span>
      </div>

      <SortableContext
        items={column.tickets.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="col-cards">
          {column.tickets.length === 0 && (
            <div className="bcard bcard-empty">
              {highlight ? "Thả thẻ vào đây" : "Chưa có ticket"}
            </div>
          )}

          {column.tickets.map((ticket) => (
            <SortableTicketCard
              key={ticket.id}
              ticket={ticket}
              busy={busyId === ticket.id}
              onQuickStatus={onQuickStatus}
              onEdit={onEdit}
              onReport={onReport}
            />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

export function BoardView({ data }: { data: BoardData }) {
  const router = useRouter();
  const [columns, setColumns] = useState<BoardColumn[]>(data.columns);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overColumnKey, setOverColumnKey] = useState<string | null>(null);
  const [dialog, setDialog] = useState<
    { mode: "create" } | { mode: "edit"; ticket: BoardTicket } | null
  >(null);
  const [reportTicket, setReportTicket] = useState<BoardTicket | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const dragSnapshotRef = useRef<BoardColumn[] | null>(null);

  useEffect(() => {
    setColumns(data.columns);
  }, [data.columns]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const activeTicket = activeId ? findTicket(columns, activeId) : null;

  async function persistMove(
    ticket: BoardTicket,
    targetStatus: string,
    orderedTicketIds: string[],
    rollbackColumns: BoardColumn[],
    statusChanged: boolean,
  ) {
    setBusyId(ticket.id);
    try {
      const response = await fetch("/api/tickets/reorder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: data.projectId,
          sprintId: data.sprintId,
          ticketId: ticket.id,
          targetStatus,
          orderedTicketIds,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setColumns(rollbackColumns);
        showToast(payload.error ?? "Không thể di chuyển thẻ.");
        if (response.status === 409) {
          const original = findTicket(rollbackColumns, ticket.id) ?? ticket;
          setDialog({ mode: "edit", ticket: original });
        }
        return;
      }
      if (statusChanged) {
        const label = STATUS_OPTIONS.find((s) => s.value === targetStatus)?.label ?? targetStatus;
        showToast(`Đã chuyển ${ticket.code} sang ${label}.`);
      }
      router.refresh();
    } catch (err) {
      setColumns(rollbackColumns);
      showToast(err instanceof Error ? err.message : "Không thể di chuyển thẻ.");
    } finally {
      setBusyId(null);
    }
  }

  function quickStatus(ticket: BoardTicket, nextStatus: string) {
    if (nextStatus === ticket.status || busyId) return;
    const snapshot = columns;
    const nextColumns = columns.map((col) => {
      if (col.key === ticket.status) {
        return { ...col, tickets: col.tickets.filter((t) => t.id !== ticket.id) };
      }
      if (col.key === nextStatus) {
        return { ...col, tickets: [...col.tickets, { ...ticket, status: nextStatus }] };
      }
      return col;
    });
    const targetCol = nextColumns.find((c) => c.key === nextStatus);
    setColumns(nextColumns);
    void persistMove(
      ticket,
      nextStatus,
      (targetCol?.tickets ?? []).map((t) => t.id),
      snapshot,
      true,
    );
  }

  function handleDragStart(event: DragStartEvent) {
    dragSnapshotRef.current = columns;
    setActiveId(String(event.active.id));
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) {
      setOverColumnKey(null);
      return;
    }
    const activeTicketId = String(active.id);
    const overId = String(over.id);

    const sourceColKey = findColumnKey(columns, activeTicketId);
    const targetColKey = findColumnKey(columns, overId);
    setOverColumnKey(targetColKey);

    if (!sourceColKey || !targetColKey || sourceColKey === targetColKey) return;

    setColumns((prev) => {
      const sourceCol = prev.find((c) => c.key === sourceColKey);
      const targetCol = prev.find((c) => c.key === targetColKey);
      if (!sourceCol || !targetCol) return prev;

      const moving = sourceCol.tickets.find((t) => t.id === activeTicketId);
      if (!moving) return prev;

      const overTicketIdx = targetCol.tickets.findIndex((t) => t.id === overId);
      const insertIndex = overTicketIdx >= 0 ? overTicketIdx : targetCol.tickets.length;

      return prev.map((col) => {
        if (col.key === sourceColKey) {
          return { ...col, tickets: col.tickets.filter((t) => t.id !== activeTicketId) };
        }
        if (col.key === targetColKey) {
          const nextTickets = [...col.tickets];
          nextTickets.splice(insertIndex, 0, { ...moving, status: targetColKey });
          return { ...col, tickets: nextTickets };
        }
        return col;
      });
    });
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    const snapshot = dragSnapshotRef.current ?? columns;
    dragSnapshotRef.current = null;
    setActiveId(null);
    setOverColumnKey(null);

    if (!over) {
      setColumns(snapshot);
      return;
    }

    const activeTicketId = String(active.id);
    const overId = String(over.id);
    const currentColKey = findColumnKey(columns, activeTicketId);
    const overColKey = findColumnKey(columns, overId);
    if (!currentColKey || !overColKey) {
      setColumns(snapshot);
      return;
    }

    let finalColumns = columns;
    if (currentColKey === overColKey && activeTicketId !== overId && !COLUMN_KEYS.has(overId)) {
      const col = columns.find((c) => c.key === currentColKey);
      if (col) {
        const oldIndex = col.tickets.findIndex((t) => t.id === activeTicketId);
        const newIndex = col.tickets.findIndex((t) => t.id === overId);
        if (oldIndex >= 0 && newIndex >= 0 && oldIndex !== newIndex) {
          finalColumns = columns.map((c) =>
            c.key === currentColKey ? { ...c, tickets: arrayMove(c.tickets, oldIndex, newIndex) } : c,
          );
          setColumns(finalColumns);
        }
      }
    }

    const origColKey = findColumnKey(snapshot, activeTicketId);
    const finalCol = finalColumns.find((c) => c.key === currentColKey);
    const origCol = snapshot.find((c) => c.key === origColKey);
    if (!finalCol || !origCol) return;

    const statusChanged = origColKey !== currentColKey;
    const orderChanged =
      !statusChanged &&
      finalCol.tickets.map((t) => t.id).join(",") !== origCol.tickets.map((t) => t.id).join(",");

    if (!statusChanged && !orderChanged) return;

    const movedTicket = findTicket(finalColumns, activeTicketId);
    if (!movedTicket) return;

    void persistMove(
      movedTicket,
      currentColKey,
      finalCol.tickets.map((t) => t.id),
      snapshot,
      statusChanged,
    );
  }

  function handleDragCancel() {
    if (dragSnapshotRef.current) setColumns(dragSnapshotRef.current);
    dragSnapshotRef.current = null;
    setActiveId(null);
    setOverColumnKey(null);
  }

  const doneCol = columns.find((c) => c.key === "DONE");
  const donePoints = (doneCol?.tickets ?? []).reduce((sum, t) => sum + t.points, 0);
  const openTickets = columns
    .filter((c) => c.key !== "DONE")
    .reduce((sum, c) => sum + c.tickets.length, 0);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Sprint Board</h1>
          <p className="sub">
            {data.sprintName} · {data.rangeLabel} · Kéo thả thẻ giữa các cột như Jira
          </p>
        </div>
        <div className="head-actions">
          <button className="btn primary" type="button" onClick={() => setDialog({ mode: "create" })}>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            {data.canAssignSprint ? "Thêm việc vào Sprint" : "Tạo vào Backlog"}
          </button>
          <Link className="btn ghost" href="/backlog">
            Backlog &amp; Planning
          </Link>
        </div>
      </header>

      <div className="strip compact">
        <div className="goal">
          <span className="goal-dot" />
          <span>
            Cam kết <strong>{data.totalPoints} điểm</strong> · Đã xong <strong>{donePoints} điểm</strong>
          </span>
        </div>
        <div className="metrics">
          <span>
            <b>{openTickets}</b> ticket còn mở
          </span>
          <span>
            <b>{data.overduePr}</b> PR quá 4h
          </span>
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="board">
          {columns.map((column) => (
            <DroppableColumn
              key={column.key}
              column={column}
              isOverColumn={overColumnKey === column.key}
              busyId={busyId}
              onQuickStatus={quickStatus}
              onEdit={(ticket) => setDialog({ mode: "edit", ticket })}
              onReport={(ticket) => setReportTicket(ticket)}
            />
          ))}
        </div>

        <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
          {activeTicket ? (
            <article className="bcard is-overlay">
              <TicketCardBody ticket={activeTicket} isOverlay />
            </article>
          ) : null}
        </DragOverlay>
      </DndContext>

      {dialog && (
        <TicketDialog
          projectId={data.projectId}
          sprintId={data.sprintId}
          sprintName={data.sprintName}
          members={data.members}
          canAssignSprint={data.canAssignSprint}
          defaultDestination={data.canAssignSprint ? "sprint" : "backlog"}
          mode={dialog.mode}
          ticket={dialog.mode === "edit" ? dialog.ticket : undefined}
          onClose={() => setDialog(null)}
        />
      )}
      {reportTicket && (
        <ReportDialog
          projectId={data.projectId}
          sprintId={data.sprintId}
          members={data.members}
          currentUserId={data.currentUserId}
          tickets={columns.flatMap((col) =>
            col.tickets.map((t) => ({ id: t.id, code: t.code, title: t.title })),
          )}
          defaultKind="risk"
          defaultOwnerId={reportTicket.assigneeId ?? data.currentUserId}
          defaultTicketId={reportTicket.id}
          contextLabel={`${reportTicket.code} · ${reportTicket.title}`}
          onClose={() => setReportTicket(null)}
        />
      )}
    </>
  );
}
