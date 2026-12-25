"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TicketDialog } from "@/components/TicketDialog";
import { ExcelImportDialog } from "@/components/ExcelImportDialog";
import { showToast } from "@/lib/client-toast";
import type { BacklogData, BacklogTicket } from "@/lib/domain/backlog-data";

const STATUS_LEGEND = [
  ["Cần làm", "amber"],
  ["Đang làm", "indigo"],
  ["Chờ review", "amber"],
  ["Hoàn tất", "emerald"],
] as const;

export function BacklogView({ data }: { data: BacklogData }) {
  const [dialog, setDialog] = useState<
    { mode: "create" } | { mode: "edit"; ticket: BacklogTicket } | null
  >(null);
  const [excelOpen, setExcelOpen] = useState(false);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);
  const router = useRouter();
  const progressPct = data.committedPoints > 0 ? Math.round((data.donePoints / data.committedPoints) * 100) : 0;

  async function removeTicket(ticket: BacklogTicket) {
    if (busyDeleteId) return;
    if (
      !window.confirm(
        `Xóa ${ticket.code} “${ticket.title}”? Risk/Issue/Commitment liên quan sẽ mất liên kết ticket.`,
      )
    ) {
      return;
    }
    setBusyDeleteId(ticket.id);
    try {
      const response = await fetch(`/api/tickets/${ticket.id}`, { method: "DELETE" });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không xóa được ticket.");
      showToast(`Đã xóa ${ticket.code}.`);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không xóa được ticket.");
    } finally {
      setBusyDeleteId(null);
    }
  }

  function renderTickets(rows: BacklogTicket[], emptyText: string) {
    return (
      <div className="table-card">
        <div className="table-scroll">
          <table className="table wide">
            <thead>
              <tr>
                <th scope="col">Mã</th>
                <th scope="col">User Story</th>
                <th scope="col">Tiến độ AC</th>
                <th scope="col">Điểm</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Người làm</th>
                <th scope="col">Hành động</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted">
                    {emptyText}
                  </td>
                </tr>
              )}
              {rows.map((row) => {
                const pct = row.acTotal > 0 ? Math.round((row.acPassed / row.acTotal) * 100) : 0;
                return (
                  <tr key={row.id}>
                    <td>
                      <span className="code">{row.code}</span>
                    </td>
                    <td>
                      <div className="title">{row.title}</div>
                      {row.description && <div className="desc">{row.description}</div>}
                    </td>
                    <td>
                      <div className="ac">
                        <span className="bar">
                          <i style={{ width: `${pct}%` }} />
                        </span>
                        <span>
                          AC {row.acPassed}/{row.acTotal}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className="chip">{row.points}</span>
                    </td>
                    <td>
                      <span className={`chip ${row.statusTone}`}>{row.statusLabel}</span>
                    </td>
                    <td>{row.assigneeName ?? "—"}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          className="btn ghost sm"
                          type="button"
                          onClick={() => setDialog({ mode: "edit", ticket: row })}
                        >
                          Sửa
                        </button>
                        {data.canManageTickets && (
                          <button
                            className="btn ghost sm"
                            type="button"
                            disabled={busyDeleteId === row.id}
                            onClick={() => void removeTicket(row)}
                          >
                            {busyDeleteId === row.id ? "…" : "Xóa"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Backlog &amp; Planning</h1>
          <p className="sub">{data.projectName}</p>
        </div>
        <div className="head-actions">
          <a
            className="btn ghost"
            href={`/api/excel/template?kind=backlog&projectId=${encodeURIComponent(data.projectId)}`}
            download="mau-backlog-tickets.xlsx"
          >
            ↓ Mẫu Excel
          </a>
          <button className="btn ghost" type="button" onClick={() => setExcelOpen(true)}>
            ↑ Nhập Excel
          </button>
          <button className="btn primary" type="button" onClick={() => setDialog({ mode: "create" })}>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            User Story
          </button>
        </div>
      </header>

      <div className="two-col">
        <div className="stack-8">
          <div className="section-title">Backlog ({data.rows.length})</div>
          {renderTickets(data.rows, "Backlog đang trống — tạo User Story đầu tiên.")}
          <div className="section-title" style={{ marginTop: 6 }}>
            Trong {data.sprintName} ({data.sprintRows.length})
          </div>
          {renderTickets(data.sprintRows, "Sprint đang chạy chưa có ticket.")}
        </div>

        <aside className="rail">
          <div className="panel">
            <div className="panel-head">
              <h2>{data.sprintName}</h2>
              <span className="chip indigo">Đang chạy</span>
            </div>
            <p className="goal-text">Mục tiêu: {data.sprintGoal}</p>
            <div className="kv">
              <span>Đã cam kết</span>
              <b>{data.committedPoints} điểm</b>
            </div>
            <div className="kv">
              <span>Thời gian</span>
              <b>{data.sprintRangeLabel}</b>
            </div>
            <div className="kv">
              <span>Còn lại</span>
              <b>{data.daysLeft} ngày</b>
            </div>
            <div className="progress" aria-label={`Tiến độ sprint ${progressPct}%`}>
              <i style={{ width: `${progressPct}%` }} />
            </div>
            <div className="metrics" style={{ justifyContent: "flex-start" }}>
              <span>
                Đã xong <b>{data.donePoints}/{data.committedPoints}</b> điểm
              </span>
            </div>
            <div className="note">
              {data.velocityHint !== null
                ? `Gợi ý từ velocity sprint trước: ${data.velocityHint} điểm. Giữ sprint vừa sức, ưu tiên luồng Daily trước.`
                : "Chưa có sprint trước để tính velocity. Ước lượng thận trọng cho sprint đầu tiên."}
            </div>
          </div>
          <div className="panel">
            <div className="panel-head">
              <h2>Quy tắc nhanh</h2>
            </div>
            <p className="form-hint">
              Mọi thành viên được sửa ticket; Leader/PO được xóa ticket và chuyển ticket vào/rời sprint đang chạy.
              Ticket 5 điểm nên cân nhắc tách nhỏ; ticket 8 điểm phải tách trước khi vào sprint.
            </p>
            <div className="form-hint" style={{ marginTop: 8 }}>
              {STATUS_LEGEND.map(([label, tone]) => (
                <span key={label} style={{ marginRight: 6 }}>
                  <span className={`chip ${tone}`}>{label}</span>
                </span>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {dialog && (
        <TicketDialog
          projectId={data.projectId}
          sprintId={data.sprintId}
          sprintName={data.sprintName}
          members={data.members}
          canAssignSprint={data.canAssignSprint}
          mode={dialog.mode}
          ticket={dialog.mode === "edit" ? dialog.ticket : undefined}
          onClose={() => setDialog(null)}
        />
      )}

      {excelOpen && (
        <ExcelImportDialog
          kind="backlog"
          projectId={data.projectId}
          onClose={() => setExcelOpen(false)}
        />
      )}
    </>
  );
}
