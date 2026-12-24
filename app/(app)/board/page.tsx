import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getBoardData } from "@/lib/domain/board-data";
import { getWorkspaceContext } from "@/lib/domain/workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sprint Board",
};

export default async function BoardPage() {
  const user = await requireUser();
  const context = await getWorkspaceContext(user.id);
  if (!context) redirect("/projects");
  const data = await getBoardData(context);

  return (
    <div className="screen is-active">
      <header className="page-head">
        <div>
          <h1>Sprint Board</h1>
          <p className="sub">
            {data.sprintName} · {data.rangeLabel}
          </p>
        </div>
        <div className="head-actions">
          <Link className="btn ghost" href="/backlog">
            Quản lý ticket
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
                </article>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
