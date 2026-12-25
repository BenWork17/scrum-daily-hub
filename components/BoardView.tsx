"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TicketDialog } from "@/components/TicketDialog";
import { showToast } from "@/lib/client-toast";
import type { BoardData, BoardTicket } from "@/lib/domain/board-data";

const STATUS_OPTIONS = [
  { value: "TODO", label: "Cần làm" },
  { value: "IN_PROGRESS", label: "Đang làm" },
  { value: "IN_REVIEW", label: "Chờ review" },
  { value: "DONE", label: "Hoàn tất" },
];

export function BoardView({ data }: { data: BoardData }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<
    { mode: "create" } | { mode: "edit"; ticket: BoardTicket } | null
  >(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function quickStatus(ticket: BoardTicket, nextStatus: string) {
    if (nextStatus === ticket.status || busyId) return;
    setBusyId(ticket.id);
    try {
      const response = await fetch(`/api/tickets/${ticket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        showToast(payload.error ?? "Không đổi được trạng thái.");
        if (response.status === 409) {
          setDialog({ mode: "edit", ticket });
        }
        return;
      }
      showToast(`Đã chuyển ${ticket.code} sang ${STATUS_OPTIONS.find((s) => s.value === nextStatus)?.label ?? nextStatus}.`);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không đổi được trạng thái.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Sprint Board</h1>
          <p className="sub">
            {data.sprintName} · {data.rangeLabel}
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
            Cam kết <strong>{data.totalPoints} điểm</strong> · Đã xong <strong>{data.donePoints} điểm</strong>
          </span>
        </div>
        <div className="metrics">
          <span>
            <b>{data.openTickets}</b> ticket còn mở
          </span>
          <span>
            <b>{data.overduePr}</b> PR quá 4h
          </span>
        </div>
      </div>

      <div className="board">
        {data.columns.map((column) => (
          <div className="col" key={column.key}>
            <div className="col-head">
              <span className="col-title">
                <span className="dot" style={{ background: column.dotColor }} />
                {column.label}
              </span>
              <span className="count">{column.tickets.length}</span>
            </div>

            {column.tickets.length === 0 && (
              <div className="bcard" style={{ color: "var(--faint)", fontSize: 11.5 }}>
                Chưa có ticket
              </div>
            )}

            {column.tickets.map((ticket) => {
              const done = ticket.acTotal > 0 && ticket.acPassed === ticket.acTotal;
              const pct = ticket.acTotal > 0 ? Math.round((ticket.acPassed / ticket.acTotal) * 100) : 0;
              return (
                <article className="bcard" key={ticket.id}>
                  <div className="bcard-top">
                    <span className="code">{ticket.code}</span>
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
                  <div className="bcard-actions">
                    <select
                      className="board-status-select"
                      aria-label={`Đổi trạng thái ${ticket.code}`}
                      value={ticket.status}
                      disabled={busyId === ticket.id}
                      onChange={(event) => void quickStatus(ticket, event.target.value)}
                    >
                      {STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <button
                      className="btn ghost sm"
                      type="button"
                      onClick={() => setDialog({ mode: "edit", ticket })}
                    >
                      Sửa
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ))}
      </div>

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
    </>
  );
}
