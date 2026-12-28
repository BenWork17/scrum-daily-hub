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
          <h1>Daily · {data.projectName}</h1>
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
              <div>
                <div className="member">
                  <span className="avatar">{member.initials}</span>
                  <div>
                    <div className="member-name">{member.name}</div>
                    <div className="member-meta">
                      <span className={member.roleTone === "dev" ? "role" : `role ${member.roleTone}`}>
                        {member.roleLabel}
                      </span>
                    </div>
                    <div className="checkin" style={member.checkedInLabel ? undefined : { color: "var(--faint)" }}>
                      <span className="dot" />
                      {member.checkedInLabel ? `Đã check-in ${member.checkedInLabel}` : "Chưa check-in"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="done">
                {member.done.length === 0 ? (
                  <p className="empty">—</p>
                ) : (
                  member.done.map((item) => (
                    <div className="done-item" key={item.key}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="9" />
                        <path d="m8.5 12.2 2.4 2.4 4.6-5" />
                      </svg>
                      <span>
                        {item.title} {item.code && <span className="code">{item.code}</span>}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="commits">
                {member.commitments.length === 0 ? (
                  <p className="empty">—</p>
                ) : (
                  member.commitments.map((c) => {
                    const done = c.status === "COMPLETED";
                    const hasAccepted = c.acceptanceStatus === "ACCEPTED";
                    return (
                      <div className={`card commit${done ? " is-done" : ""}${!hasAccepted ? " is-unaccepted" : ""}`} key={c.id}>
                        <div className="commit-row">
                          {hasAccepted && (
                            <span className="check" aria-hidden="true">
                              {done && (
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="m5 12.5 4.5 4.5L19 7" />
                                </svg>
                              )}
                            </span>
                          )}
                          <span className="t">{c.title}</span>
                        </div>
                        {(c.code || c.isMultiDay || c.acceptanceStatus !== "ACCEPTED") && (
                          <div className="meta">
                            {c.code && <span className="code">{c.code}</span>}
                            {c.isMultiDay && (
                              <span className="chip indigo">
                                Hạn {c.dueDate.slice(8, 10)}/{c.dueDate.slice(5, 7)}
                              </span>
                            )}
                            {!done && c.acceptanceStatus === "PENDING_ACCEPT" && (
                              <span className="chip indigo">Chờ xác nhận</span>
                            )}
                            {!done && c.acceptanceStatus === "NEGOTIATING" && (
                              <span className="chip amber">
                                Xin gia hạn → {c.requestedDueDate ? `${c.requestedDueDate.slice(8, 10)}/${c.requestedDueDate.slice(5, 7)}` : "+1 ngày"}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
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
                        {risk.ticketCode && <span className="code">{risk.ticketCode}</span>}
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
                        {issue.ticketCode && <span className="code">{issue.ticketCode}</span>}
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
