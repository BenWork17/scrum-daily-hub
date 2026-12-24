"use client";

import { useState } from "react";
import { PromoteRiskButton } from "@/components/PromoteRiskButton";
import { ReportDialog } from "@/components/ReportDialog";
import type { RisksData } from "@/lib/domain/risks-data";

export function RisksView({ data }: { data: RisksData }) {
  const [tab, setTab] = useState<"risk" | "issue">("risk");
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Rủi ro &amp; Vấn đề</h1>
          <p className="sub">Sổ theo dõi của sprint đang chạy</p>
        </div>
        <div className="head-actions">
          <button className="btn primary" type="button" onClick={() => setDialogOpen(true)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" width="15" height="15">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Khai báo
          </button>
        </div>
      </header>

      <div className="strip compact">
        <div className="goal">
          <span className="goal-dot" />
          <span>
            Rủi ro là việc <strong>chưa xảy ra</strong>. Vấn đề là việc <strong>đã xảy ra</strong> — không hạ cấp ngược lại.
          </span>
        </div>
        <div className="metrics">
          <span>
            <b>{data.counts.risks}</b> rủi ro mở
          </span>
          <span>
            <b>{data.counts.issues}</b> vấn đề
          </span>
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Sổ rủi ro và vấn đề">
        <button
          className="tab"
          type="button"
          role="tab"
          id="tab-risk"
          aria-controls="panel-risk"
          aria-selected={tab === "risk"}
          onClick={() => setTab("risk")}
        >
          Rủi ro <span className="count">{data.counts.risks}</span>
        </button>
        <button
          className="tab"
          type="button"
          role="tab"
          id="tab-issue"
          aria-controls="panel-issue"
          aria-selected={tab === "issue"}
          onClick={() => setTab("issue")}
        >
          Vấn đề <span className="count">{data.counts.issues}</span>
        </button>
      </div>

      {tab === "risk" ? (
        <div role="tabpanel" id="panel-risk" aria-labelledby="tab-risk">
          <div className="table-card">
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Rủi ro</th>
                    <th scope="col">Phụ trách</th>
                    <th scope="col">Mức</th>
                    <th scope="col">Trạng thái</th>
                    <th scope="col">Mở lúc</th>
                    <th scope="col">Hành động</th>
                  </tr>
                </thead>
                <tbody>
                  {data.risks.length === 0 && (
                    <tr>
                      <td colSpan={6} className="muted">
                        Chưa có rủi ro nào đang mở.
                      </td>
                    </tr>
                  )}
                  {data.risks.map((risk) => (
                    <tr className="row-risk" key={risk.id}>
                      <td>
                        <div className="title">{risk.title}</div>
                        <div className="desc">{risk.mitigationPlan}</div>
                      </td>
                      <td>{risk.ownerName}</td>
                      <td>
                        <span className="chip amber">{risk.levelLabel}</span>
                      </td>
                      <td>
                        <span className="chip amber">Đang theo dõi</span>
                      </td>
                      <td className="muted">{risk.openedLabel}</td>
                      <td className="actions">
                        <PromoteRiskButton risk={{ id: risk.id, title: risk.title }} members={data.membersForSelect} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div role="tabpanel" id="panel-issue" aria-labelledby="tab-issue">
          <div className="table-card">
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Vấn đề</th>
                    <th scope="col">Phụ trách</th>
                    <th scope="col">Mức</th>
                    <th scope="col">Nguồn &amp; SLA</th>
                    <th scope="col">Mở lúc</th>
                  </tr>
                </thead>
                <tbody>
                  {data.issues.length === 0 && (
                    <tr>
                      <td colSpan={5} className="muted">
                        Không có vấn đề nào đang mở.
                      </td>
                    </tr>
                  )}
                  {data.issues.map((issue) => (
                    <tr className="row-issue" key={issue.id}>
                      <td>
                        <div className="title">{issue.title}</div>
                        {issue.helperName && <div className="desc">Hỗ trợ: {issue.helperName}</div>}
                      </td>
                      <td>{issue.ownerName}</td>
                      <td>
                        <span className={issue.severity === "BLOCKER" ? "chip rose" : "chip"}>{issue.severity}</span>
                      </td>
                      <td>
                        <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 4 }}>
                          {issue.chips.map((chip, index) => (
                            <span key={`${issue.id}-${index}`} className={chip.tone === "neutral" ? "chip" : `chip ${chip.tone}`}>
                              {chip.label}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className="muted">{issue.openedLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {dialogOpen && (
        <ReportDialog
          projectId={data.projectId}
          sprintId={data.sprintId}
          members={data.membersForSelect}
          currentUserId={data.currentUserId}
          onClose={() => setDialogOpen(false)}
        />
      )}
    </>
  );
}
