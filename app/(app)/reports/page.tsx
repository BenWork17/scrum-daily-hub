import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getReportData } from "@/lib/domain/reports";
import { getWorkspaceContext } from "@/lib/domain/workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Báo cáo quy trình",
};

export default async function ReportsPage() {
  const user = await requireUser();
  const context = await getWorkspaceContext(user.id);
  if (!context) redirect("/projects");
  const data = await getReportData(context.project.id, context.sprint.id, context.today);

  const totalCommit = data.commitment.completed + data.commitment.missed;

  return (
    <div className="screen is-active">
      <header className="page-head">
        <div>
          <h1>Báo cáo quy trình</h1>
          <p className="sub">
            {data.sprintName} · cập nhật {data.updatedLabel}
          </p>
        </div>
        <div className="head-actions">
          <a className="btn ghost" href="/api/reports/export">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14" />
            </svg>
            Xuất Markdown
          </a>
        </div>
      </header>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-label">Giữ cam kết ngày</div>
          <div className="stat-value">{data.commitment.rate}%</div>
          <div className={data.commitment.rate >= 80 ? "stat-delta" : "stat-delta warn"}>
            {data.commitment.completed}/{totalCommit} cam kết đã đánh giá
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">PR review trong 4 giờ</div>
          <div className="stat-value">{data.prReview.rate}%</div>
          <div className={data.prReview.rate >= 80 ? "stat-delta" : "stat-delta bad"}>
            {data.prReview.compliant}/{data.prReview.total} PR được review kịp SLA
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Risk → Issue dự báo trước</div>
          <div className="stat-value">
            {data.anticipation.anticipated}/{data.anticipation.total}
          </div>
          <div className={data.anticipation.rate >= 50 ? "stat-delta" : "stat-delta warn"}>
            {data.anticipation.rate}% vấn đề đã được báo trước
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Action Item Retro</div>
          <div className="stat-value">
            {data.actionItems.met}/{data.actionItems.total}
          </div>
          <div className={data.actionItems.met === data.actionItems.total ? "stat-delta" : "stat-delta warn"}>
            đã kiểm chứng
          </div>
        </div>
      </div>

      <div className="charts">
        <div className="chart-card">
          <div className="chart-head">
            <h2>Cam kết đúng hạn theo thành viên</h2>
            <span>Tỷ lệ %</span>
          </div>
          {data.memberReliability.length === 0 && <p className="muted">Chưa có dữ liệu cam kết.</p>}
          {data.memberReliability.map((member) => (
            <div
              className="hbar"
              key={member.name}
              style={{ gridTemplateColumns: "132px 1fr 34px" }}
              title={`${member.completed}/${member.total} cam kết hoàn thành`}
            >
              <span className="name">{member.name}</span>
              <div className="track">
                <i style={{ width: `${member.pct}%` }} />
              </div>
              <b>{member.pct}%</b>
            </div>
          ))}
        </div>

        <div className="chart-card">
          <div className="chart-head">
            <h2>Nguồn gốc Issue trong sprint</h2>
            <span>Số lượng</span>
          </div>
          {data.issueOrigins.length === 0 && <p className="muted">Chưa có Issue nào trong sprint.</p>}
          {data.issueOrigins.map((origin) => (
            <div className="hbar" key={origin.label} title={`${origin.value} Issue`}>
              <span className="name">{origin.label}</span>
              <div className="track">
                <i className={`origin-bar-${origin.tone ?? "indigo"}`} style={{ width: `${origin.pct}%` }} />
              </div>
              <b>{origin.value}</b>
            </div>
          ))}
          <div className="note" style={{ marginTop: 14 }}>
            Bản gọn: chỉ số chính của sprint đang chạy. Burndown, velocity nhiều sprint và so sánh sẽ thêm ở giai đoạn sau.
          </div>
        </div>
      </div>
    </div>
  );
}
