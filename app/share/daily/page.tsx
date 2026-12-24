import type { Metadata } from "next";
import { getDailyShareBoardData } from "@/lib/domain/daily-data";
import { verifyDailyShareToken } from "@/lib/domain/daily-share";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Daily Snapshot (Chỉ xem)",
};

export default async function DailySharePage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string; date?: string; token?: string }>;
}) {
  const { project, date, token } = await searchParams;

  if (!project || !verifyDailyShareToken(project, token)) {
    return (
      <main className="main" style={{ maxWidth: 960, margin: "40px auto", padding: "0 20px" }}>
        <div className="panel">
          <h1 style={{ fontSize: 16, fontWeight: 600 }}>Liên kết Daily không hợp lệ</h1>
          <p className="form-hint" style={{ marginTop: 6 }}>
            Liên kết chia sẻ bị thiếu hoặc sai mã xác thực. Vui lòng liên hệ Leader để lấy lại link mới.
          </p>
        </div>
      </main>
    );
  }

  const data = await getDailyShareBoardData(project, date);
  if (!data) {
    return (
      <main className="main" style={{ maxWidth: 960, margin: "40px auto", padding: "0 20px" }}>
        <div className="panel">
          <h1 style={{ fontSize: 16, fontWeight: 600 }}>Không tìm thấy dữ liệu Daily</h1>
          <p className="form-hint" style={{ marginTop: 6 }}>
            Dự án hoặc Sprint cho ngày này không tồn tại.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="main" style={{ maxWidth: 1120, margin: "0 auto", padding: "24px 20px 48px" }}>
      <header className="page-head">
        <div>
          <h1>
            Daily · {data.projectName}
          </h1>
          <p className="sub">
            {data.sprintName} · {data.dateLabel} · Chế độ chỉ xem cho Mentor
          </p>
        </div>
      </header>

      <div className="strip">
        <div className="goal">
          <span className="goal-dot" />
          <span>
            Mục tiêu {data.sprintName}: <strong>{data.sprintGoal}</strong>
          </span>
        </div>
        <div className="metrics">
          <span>
            <b>
              {data.stats.attendance}/{data.stats.memberCount}
            </b>{" "}
            tham dự
          </span>
          <span>
            <b>{data.stats.commitments}</b> cam kết
          </span>
          <span>
            <b>{data.stats.risks}</b> rủi ro
          </span>
          <span>
            <b>{data.stats.issues}</b> vấn đề
          </span>
        </div>
      </div>

      <div className="matrix-wrap">
        <div className="matrix">
          <div className="m-head">
            <div>Thành viên</div>
            <div>Đã xong</div>
            <div>Cam kết hôm nay</div>
            <div>
              <span className="hd-dot" style={{ background: "#f59e0b" }} />
              Rủi ro (chưa xảy ra)
            </div>
            <div>
              <span className="hd-dot" style={{ background: "#fb7185" }} />
              Vấn đề (đã xảy ra)
            </div>
          </div>
          {data.members.map((member) => (
            <div className="m-row" key={member.id}>
              <div className="member">
                <div className={`avatar ${member.roleTone}`}>{member.initials}</div>
                <div className="member-meta">
                  <div className="member-name">{member.name}</div>
                  <div className="member-role">{member.roleLabel}</div>
                  <div className={`checkin-chip${member.checkedInLabel ? " is-in" : ""}`}>
                    {member.checkedInLabel ? `Đã check-in ${member.checkedInLabel}` : "Chưa check-in"}
                  </div>
                </div>
              </div>

              <div className="done">
                {member.done.length === 0 ? (
                  <p className="empty">—</p>
                ) : (
                  member.done.map((item) => (
                    <div className="done-item" key={item.key}>
                      <span className="done-dot" />
                      <span>
                        {item.code && <b>{item.code} </b>}
                        {item.title}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="todos">
                {member.commitments.length === 0 ? (
                  <p className="empty">—</p>
                ) : (
                  member.commitments.map((c) => (
                    <div className={`todo${c.status === "COMPLETED" ? " is-done" : ""}`} key={c.id}>
                      <span className="todo-check" aria-hidden="true">
                        {c.status === "COMPLETED" ? "✓" : ""}
                      </span>
                      <div className="todo-body">
                        <span className="todo-title">
                          {c.code && <b>{c.code} </b>}
                          {c.title}
                        </span>
                        {c.targetTime && <span className="todo-time">Mục tiêu {c.targetTime}</span>}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="risks">
                {member.risks.length === 0 ? (
                  <p className="empty">—</p>
                ) : (
                  member.risks.map((risk) => (
                    <div className="card risk" key={risk.id}>
                      <div className="card-top">
                        <span className="chip amber">{risk.levelLabel}</span>
                      </div>
                      <p className="t">{risk.title}</p>
                      <p className="mit">{risk.mitigationPlan}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="issues">
                {member.issues.length === 0 ? (
                  <p className="empty">—</p>
                ) : (
                  member.issues.map((issue) => (
                    <div className="card issue" key={issue.id}>
                      <div className="card-top">
                        {issue.chips.map((chip, idx) => (
                          <span
                            key={`${issue.id}-chip-${idx}`}
                            className={chip.tone === "neutral" ? "chip" : `chip ${chip.tone}`}
                          >
                            {chip.label}
                          </span>
                        ))}
                      </div>
                      <p className="t">{issue.title}</p>
                      {issue.rootCause && <p className="mit">Nguyên nhân: {issue.rootCause}</p>}
                      {issue.helperName && <p className="mit">Hỗ trợ: {issue.helperName}</p>}
                      {!issue.helperName && issue.actionPlan && <p className="mit">{issue.actionPlan}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="parking">
        <span className="parking-label">Bàn sau (Parking Lot)</span>
        {data.parking.length === 0 && (
          <span className="muted" style={{ fontSize: 11 }}>
            Chưa có chủ đề
          </span>
        )}
        {data.parking.map((item) => (
          <span className="p-chip" key={item.id}>
            {item.title}
            {item.participants && <span className="muted"> · {item.participants}</span>}
          </span>
        ))}
      </div>
    </main>
  );
}
