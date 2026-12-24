"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { showToast } from "@/lib/client-toast";
import { PromoteRiskButton } from "@/components/PromoteRiskButton";
import { formatMentorDailySummary } from "@/lib/domain/daily-share";
import type { DailyBoardData, DailyCommitment, DailyMember } from "@/lib/domain/daily-data";

function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
}

function DailyTimer() {
  const [remaining, setRemaining] = useState(15 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((value) => (value <= 1 ? 0 : value - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (remaining === 0 && running) {
      setRunning(false);
      showToast("Hết 15 phút. Chốt phần còn lại và chuyển chủ đề sang Parking Lot.");
    }
  }, [remaining, running]);

  function toggle() {
    if (!running && remaining === 0) setRemaining(15 * 60);
    setRunning((value) => !value);
  }

  const label = running ? "Tạm dừng" : remaining === 15 * 60 || remaining === 0 ? "Bắt đầu" : "Tiếp tục";

  return (
    <div className="timer">
      <span className={`timer-clock${remaining === 0 ? " is-over" : ""}`} aria-live="off">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
        <span>{formatClock(remaining)}</span>
      </span>
      <button className="btn primary" type="button" onClick={toggle}>
        {label}
      </button>
    </div>
  );
}

function RootCauseForm({ issueId }: { issueId: string }) {
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function save(event: FormEvent) {
    event.preventDefault();
    const text = value.trim();
    if (!text) {
      setError("Nhập nguyên nhân gốc trước khi lưu.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rootCause: text }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không lưu được nguyên nhân gốc.");
      showToast("Đã lưu nguyên nhân gốc.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không lưu được nguyên nhân gốc.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <form className="issue-root-form" onSubmit={save}>
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Bổ sung nguyên nhân gốc…"
          aria-label="Nguyên nhân gốc cho vấn đề quá hạn"
        />
        <button className="btn soft sm" type="submit" disabled={saving}>
          {saving ? "…" : "Lưu"}
        </button>
      </form>
      {error && (
        <p className="issue-root-note" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

function AssignForm({ data }: { data: DailyBoardData }) {
  const router = useRouter();
  const [ownerId, setOwnerId] = useState(data.members[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!data.members.some((member) => member.id === ownerId)) {
      setOwnerId(data.members[0]?.id ?? "");
    }
  }, [data.members, ownerId]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!ownerId) {
      setError("Chưa có thành viên để giao việc.");
      return;
    }
    if (!title.trim()) {
      setError("Cần nhập nội dung giao việc.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/commitments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: data.projectId,
          ownerId,
          title,
          targetTime: time || null,
        }),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Không giao được việc.");
      setTitle("");
      setTime("");
      showToast("Đã giao việc vào Daily hôm nay.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không giao được việc.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="assign-bar" onSubmit={submit}>
      <span className="assign-label">Giao việc hôm nay</span>
      <select
        value={ownerId}
        onChange={(event) => setOwnerId(event.target.value)}
        aria-label="Giao cho thành viên"
      >
        {data.members.map((member) => (
          <option key={member.id} value={member.id}>
            {member.name}
          </option>
        ))}
      </select>
      <input
        type="text"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Ý tưởng / đầu ra cần hoàn thành"
        aria-label="Nội dung giao việc"
      />
      <input
        type="time"
        value={time}
        onChange={(event) => setTime(event.target.value)}
        aria-label="Giờ mục tiêu (tuỳ chọn)"
        title="Giờ mục tiêu (tuỳ chọn)"
      />
      <button className="btn primary" type="submit" disabled={saving || !ownerId}>
        {saving ? "Đang giao…" : "Giao việc"}
      </button>
      {error && (
        <p className="assign-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function MemberRow({ member, data }: { member: DailyMember; data: DailyBoardData }) {
  const router = useRouter();
  const [busyCommitment, setBusyCommitment] = useState<string | null>(null);
  const [busyCheckIn, setBusyCheckIn] = useState(false);

  async function checkIn() {
    if (busyCheckIn) return;
    setBusyCheckIn(true);
    try {
      const response = await fetch("/api/daily/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: data.projectId, memberId: member.id }),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Không check-in được.");
      showToast(`${member.name} đã check-in.`);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không check-in được.");
    } finally {
      setBusyCheckIn(false);
    }
  }

  async function toggleCommitment(commitment: DailyCommitment) {
    if (!commitment.canToggle || busyCommitment) return;
    setBusyCommitment(commitment.id);
    try {
      const nextStatus = commitment.status === "COMPLETED" ? "PLANNED" : "COMPLETED";
      const response = await fetch(`/api/commitments/${commitment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Không cập nhật được cam kết.");
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không cập nhật được cam kết.");
    } finally {
      setBusyCommitment(null);
    }
  }

  async function removeCommitment(commitment: DailyCommitment) {
    if (!commitment.canDelete || busyCommitment) return;
    if (!window.confirm(`Xóa "${commitment.title}" khỏi Daily hôm nay?`)) return;
    setBusyCommitment(commitment.id);
    try {
      const response = await fetch(`/api/commitments/${commitment.id}`, { method: "DELETE" });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Không xóa được công việc.");
      showToast("Đã xóa công việc khỏi Daily.");
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không xóa được công việc.");
    } finally {
      setBusyCommitment(null);
    }
  }

  return (
    <div className="m-row">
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
            {member.checkedInLabel ? (
              <div className="checkin">
                <span className="dot" />
                Đã check-in {member.checkedInLabel}
              </div>
            ) : (
              <div className="checkin" style={{ color: "var(--faint)" }}>
                <span className="dot" />
                Chưa check-in
                {(member.id === data.currentUserId || data.canManage) && (
                  <button
                    className="checkin-btn"
                    type="button"
                    disabled={busyCheckIn}
                    onClick={() => void checkIn()}
                  >
                    {busyCheckIn ? "…" : "Check-in"}
                  </button>
                )}
              </div>
            )}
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
          member.commitments.map((commitment) => {
            const done = commitment.status === "COMPLETED";
            return (
              <div className={`card commit${done ? " is-done" : ""}`} key={commitment.id}>
                <div className="commit-row">
                  <button
                    className="check"
                    type="button"
                    aria-pressed={done}
                    aria-label={`Đánh dấu hoàn thành: ${commitment.title}`}
                    disabled={!commitment.canToggle || busyCommitment === commitment.id}
                    title={commitment.canToggle ? undefined : "Chỉ chủ cam kết hoặc Scrum Master/Leader được cập nhật"}
                    onClick={() => void toggleCommitment(commitment)}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m5 12.5 4.5 4.5L19 7" />
                    </svg>
                  </button>
                  <span className="t">{commitment.title}</span>
                </div>
                <div className="meta">
                  {commitment.code && <span className="code">{commitment.code}</span>}
                  {commitment.targetTime && <span className="chip">{commitment.targetTime}</span>}
                  {commitment.canDelete && (
                    <button
                      className="remove"
                      type="button"
                      aria-label={`Xóa công việc: ${commitment.title}`}
                      title="Xóa công việc"
                      disabled={busyCommitment === commitment.id}
                      onClick={() => void removeCommitment(commitment)}
                    >
                      ×
                    </button>
                  )}
                </div>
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
              </div>
              <p className="t">{risk.title}</p>
              <p className="mit">{risk.mitigationPlan}</p>
              <div className="card-foot">
                <PromoteRiskButton risk={{ id: risk.id, title: risk.title }} members={data.membersForSelect} />
              </div>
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
                {issue.chips.map((chip, index) => (
                  <span key={`${issue.id}-chip-${index}`} className={chip.tone === "neutral" ? "chip" : `chip ${chip.tone}`}>
                    {chip.label}
                  </span>
                ))}
              </div>
              <p className="t">{issue.title}</p>
              {issue.helperName && <p className="mit">Hỗ trợ: {issue.helperName}</p>}
              {!issue.helperName && issue.actionPlan && <p className="mit">{issue.actionPlan}</p>}
              {issue.needsRootCause &&
                (issue.canEditRootCause ? (
                  <RootCauseForm issueId={issue.id} />
                ) : (
                  <p className="issue-root-note">Chờ {member.name} bổ sung nguyên nhân gốc</p>
                ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function DailyBoard({ data }: { data: DailyBoardData }) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "issue" | "risk">("all");
  const [rolloverBusy, setRolloverBusy] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const sharePath =
    data.isLeader && data.shareToken
      ? `/share/daily?project=${encodeURIComponent(data.projectId)}&date=${encodeURIComponent(data.today)}&token=${encodeURIComponent(data.shareToken)}`
      : "";
  const shareUrl = sharePath ? `${origin}${sharePath}` : "";
  const mentorSummary =
    data.isLeader && sharePath ? formatMentorDailySummary(data, shareUrl) : "";

  async function copyText(text: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMessage);
    } catch {
      showToast("Không copy được vào clipboard.");
    }
  }

  const visibleMembers = data.members.filter((member) => {
    if (filter === "issue") return member.issues.length > 0;
    if (filter === "risk") return member.risks.length > 0;
    return true;
  });

  async function runRollover() {
    setRolloverBusy(true);
    try {
      const response = await fetch(`/api/projects/${data.projectId}/rollover`, { method: "POST" });
      const result = (await response.json().catch(() => ({}))) as {
        createdIssues?: number;
        error?: string;
      };
      if (!response.ok) throw new Error(result.error ?? "Không chốt được ngày.");
      if ((result.createdIssues ?? 0) > 0) {
        showToast(`Đã tạo ${result.createdIssues} vấn đề từ cam kết quá hạn.`);
      } else {
        showToast("Không có cam kết quá hạn mới.");
      }
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không chốt được ngày.");
    } finally {
      setRolloverBusy(false);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{data.isToday ? "Daily hôm nay" : `Daily ngày ${data.today}`}</h1>
          <p className="sub">
            {data.sprintName} · {data.dateLabel}
          </p>
        </div>
        <div className="head-actions">
          <input
            type="date"
            className="date-jump"
            value={data.today}
            aria-label="Chọn ngày xem Daily"
            onChange={(event) => {
              const nextDate = event.target.value;
              router.push(nextDate ? `/daily?date=${encodeURIComponent(nextDate)}` : "/daily");
            }}
          />
          {!data.isToday && (
            <Link className="btn ghost" href="/daily">
              Hôm nay
            </Link>
          )}
          {data.isToday && <DailyTimer />}
          {data.canManage && data.isToday && (
            <button className="btn ghost" type="button" onClick={() => void runRollover()} disabled={rolloverBusy}>
              {rolloverBusy ? "Đang chốt…" : "Chốt ngày"}
            </button>
          )}
        </div>
      </header>

      {data.rolloverCreated > 0 && (
        <div className="demo-note" role="status">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 8v5M12 16.5h.01" />
            <circle cx="12" cy="12" r="9" />
          </svg>
          Đã tự động chuyển {data.rolloverCreated} cam kết quá hạn từ ngày làm việc trước thành vấn đề.
        </div>
      )}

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

      <div className="tools">
        <div className="seg" role="group" aria-label="Lọc thành viên">
          {(
            [
              ["all", "Tất cả"],
              ["issue", "Có vấn đề"],
              ["risk", "Có rủi ro"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="hint">Bấm “Đã xảy ra →” khi rủi ro thành sự thật</span>
      </div>

      {data.isLeader && data.shareToken && (
        <section className="mentor-panel" aria-label="Tóm tắt Daily gửi Mentor">
          <div className="mentor-panel-head">
            <div>
              <strong>Báo cáo Daily gửi Mentor</strong>
              <span className="muted" style={{ fontSize: 11.5, marginLeft: 8 }}>
                Chỉ Leader thấy
              </span>
            </div>
            <div className="head-actions">
              <button
                className="btn primary sm"
                type="button"
                onClick={() => void copyText(mentorSummary, "Đã copy tóm tắt Daily gửi Mentor.")}
              >
                Copy tóm tắt gửi Mentor
              </button>
              <button
                className="btn ghost sm"
                type="button"
                onClick={() => void copyText(shareUrl, "Đã copy link Daily chỉ xem cho Mentor.")}
              >
                Copy link ngày này
              </button>
            </div>
          </div>
          <details className="mentor-preview">
            <summary>Xem trước nội dung sẽ gửi</summary>
            <pre className="mentor-pre">{mentorSummary}</pre>
          </details>
        </section>
      )}

      {data.canManage && data.members.length === 0 && (
        <div className="demo-note">
          Chưa có thành viên nào trong dự án.{" "}
          <Link href="/projects" style={{ fontWeight: 600, textDecoration: "underline" }}>
            Thêm thành viên
          </Link>{" "}
          để giao việc Daily.
        </div>
      )}

      {data.canManage && data.members.length > 0 && (
        <>
          <AssignForm data={data} />
          <p className="assign-hint">
            Việc giao hôm nay hiện ngay ở cột “Cam kết hôm nay” của từng người; thành viên có thể tự tick hoàn thành.
          </p>
        </>
      )}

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
          {visibleMembers.map((member) => (
            <MemberRow key={member.id} member={member} data={data} />
          ))}
          {visibleMembers.length === 0 && (
            <div className="empty" style={{ padding: "22px 16px" }}>
              Không có thành viên nào khớp bộ lọc.
            </div>
          )}
        </div>
      </div>

      <div className="parking">
        <span className="parking-label">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 6h16M4 12h10M4 18h7" />
          </svg>
          Bàn sau (Parking Lot)
        </span>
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
    </>
  );
}
