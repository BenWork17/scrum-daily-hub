"use client";

import { useState } from "react";
import { CreateStoryDialog } from "@/components/CreateStoryDialog";
import type { BacklogData } from "@/lib/domain/backlog-data";

export function BacklogView({ data }: { data: BacklogData }) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const progressPct = data.committedPoints > 0 ? Math.round((data.donePoints / data.committedPoints) * 100) : 0;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Backlog &amp; Planning</h1>
          <p className="sub">{data.projectName}</p>
        </div>
        <div className="head-actions">
          <button className="btn primary" type="button" onClick={() => setDialogOpen(true)}>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            User Story
          </button>
        </div>
      </header>

      <div className="two-col">
        <div className="table-card">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Mã</th>
                  <th scope="col">User Story</th>
                  <th scope="col">Tiến độ AC</th>
                  <th scope="col">Điểm</th>
                  <th scope="col">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      Backlog đang trống — tạo User Story đầu tiên.
                    </td>
                  </tr>
                )}
                {data.rows.map((row) => {
                  const pct = row.acTotal > 0 ? Math.round((row.acPassed / row.acTotal) * 100) : 0;
                  return (
                    <tr key={row.id}>
                      <td>
                        <span className="code">{row.code}</span>
                      </td>
                      <td>
                        <div className="title">{row.title}</div>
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
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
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
              Ticket 5 điểm nên cân nhắc tách nhỏ; ticket 8 điểm phải tách trước khi đưa vào sprint.
              Thêm ticket vào sprint đang chạy cần Product Owner xác nhận.
            </p>
          </div>
        </aside>
      </div>

      {dialogOpen && (
        <CreateStoryDialog
          projectId={data.projectId}
          sprintId={data.sprintId}
          sprintName={data.sprintName}
          members={data.members}
          currentUserId={data.currentUserId}
          onClose={() => setDialogOpen(false)}
        />
      )}
    </>
  );
}
