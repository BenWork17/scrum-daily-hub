"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PromoteRiskButton } from "@/components/PromoteRiskButton";
import { ReportDialog } from "@/components/ReportDialog";
import { ExcelImportDialog } from "@/components/ExcelImportDialog";
import { showToast } from "@/lib/client-toast";
import type { RisksData } from "@/lib/domain/risks-data";

export function RisksView({ data }: { data: RisksData }) {
  const router = useRouter();
  const [tab, setTab] = useState<"risk" | "issue">("risk");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [excelOpen, setExcelOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function closeRisk(riskId: string, title: string) {
    if (busyId) return;
    setBusyId(riskId);
    try {
      const response = await fetch(`/api/risks/${riskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "MITIGATED" }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không đóng được rủi ro.");
      showToast(`Đã đánh dấu rủi ro “${title}” đã ổn.`);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không đóng được rủi ro.");
    } finally {
      setBusyId(null);
    }
  }

  async function resolveIssue(issueId: string, title: string) {
    if (busyId) return;
    setBusyId(issueId);
    try {
      const response = await fetch(`/api/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "RESOLVED" }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Không đóng được vấn đề.");
      showToast(`Đã đánh dấu “${title}” đã xử lý.`);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không đóng được vấn đề.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Rủi ro &amp; Vấn đề</h1>
          <p className="sub">Sổ theo dõi của sprint đang chạy</p>
        </div>
        <div className="head-actions">
          <a
            className="btn ghost"
            href={`/api/excel/template?kind=risks&projectId=${encodeURIComponent(data.projectId)}`}
            download="mau-rui-ro-van-de.xlsx"
          >
            ↓ Mẫu Excel
          </a>
          <button className="btn ghost" type="button" onClick={() => setExcelOpen(true)}>
            ↑ Nhập Excel
          </button>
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
            <strong>Rủi ro:</strong> thành viên báo sớm cho Tech Lead khi nhận việc thấy nguy cơ.{" "}
            <strong>Vấn đề (Issue):</strong> tạo theo Task liên quan, nâng từ Rủi ro, hoặc tự động nhảy sang khi cam kết quá hạn.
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
                        <div className="title">
                          {risk.ticketCode && <span className="code" style={{ marginRight: 6 }}>{risk.ticketCode}</span>}
                          {risk.title}
                        </div>
                        {risk.commitmentTitle && (
                          <div className="desc">Cam kết: {risk.commitmentTitle}</div>
                        )}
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
                        <div className="row-actions">
                          <PromoteRiskButton risk={{ id: risk.id, title: risk.title }} members={data.membersForSelect} />
                          {risk.canClose && (
                            <button
                              className="btn ghost sm"
                              type="button"
                              disabled={busyId === risk.id}
                              onClick={() => void closeRisk(risk.id, risk.title)}
                            >
                              {busyId === risk.id ? "…" : "Đã ổn"}
                            </button>
                          )}
                        </div>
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
                    <th scope="col">Hành động</th>
                  </tr>
                </thead>
                <tbody>
                  {data.issues.length === 0 && (
                    <tr>
                      <td colSpan={6} className="muted">
                        Không có vấn đề nào đang mở.
                      </td>
                    </tr>
                  )}
                  {data.issues.map((issue) => (
                    <tr className="row-issue" key={issue.id}>
                      <td>
                        <div className="title">
                          {issue.ticketCode && <span className="code" style={{ marginRight: 6 }}>{issue.ticketCode}</span>}
                          {issue.title}
                        </div>
                        {issue.rootCause && <div className="desc">Nguyên nhân: {issue.rootCause}</div>}
                        {issue.helperName && <div className="desc">Hỗ trợ: {issue.helperName}</div>}
                        {!issue.helperName && issue.actionPlan && <div className="desc">{issue.actionPlan}</div>}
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
                      <td className="actions">
                        {issue.canResolve ? (
                          <button
                            className="btn ghost sm"
                            type="button"
                            disabled={busyId === issue.id}
                            onClick={() => void resolveIssue(issue.id, issue.title)}
                          >
                            {busyId === issue.id ? "…" : "Đã xử lý"}
                          </button>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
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
          tickets={data.sprintTickets}
          defaultKind={tab}
          onClose={() => setDialogOpen(false)}
        />
      )}

      {excelOpen && (
        <ExcelImportDialog
          kind="risks"
          projectId={data.projectId}
          onClose={() => setExcelOpen(false)}
        />
      )}
    </>
  );
}
