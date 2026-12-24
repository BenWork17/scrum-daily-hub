"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CreateProjectDialog } from "@/components/CreateProjectDialog";
import { showToast } from "@/lib/client-toast";

export type ProjectSummary = {
  id: string;
  name: string;
  role: string;
  startDate: string;
  endDate: string;
  activeSprintName: string | null;
};

export type MemberItem = {
  id: string;
  name: string;
  email: string;
  role: string;
  isSelf: boolean;
};

export type SelectedProjectDetails = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  canManageMembers: boolean;
  canManageSprint: boolean;
  nextSprintName: string | null;
  members: MemberItem[];
  activeSprint: { name: string; goal: string; startDate: string; endDate: string } | null;
};

const ROLE_LABELS: Record<string, { label: string; tone: string }> = {
  LEADER: { label: "Leader", tone: "leader" },
  PRODUCT_OWNER: { label: "Product Owner", tone: "po" },
  DEVELOPER: { label: "Developer", tone: "dev" },
};

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function rolePill(role: string) {
  const meta = ROLE_LABELS[role] ?? { label: role, tone: "" };
  return <span className={`role-pill ${meta.tone}`.trim()}>{meta.label}</span>;
}

function AddMemberForm({ projectId }: { projectId: string }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("DEVELOPER");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name, role, password: password || null }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        createdUser?: boolean;
        temporaryPassword?: string | null;
        user?: { name: string; email: string };
      };
      if (!response.ok) throw new Error(data.error ?? "Không thêm được thành viên.");
      if (data.createdUser) {
        setSuccess(
          `Đã thêm ${data.user?.name ?? name} (${data.user?.email ?? email}). Tài khoản mới — mật khẩu tạm: ${data.temporaryPassword}`,
        );
      } else {
        setSuccess(`Đã thêm ${data.user?.name ?? name} (${data.user?.email ?? email}) vào dự án.`);
      }
      setEmail("");
      setName("");
      setPassword("");
      showToast("Đã thêm thành viên.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thêm được thành viên.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="member-add" onSubmit={submit}>
      <h3>Thêm thành viên</h3>
      <div className="inline-field">
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="thanhvien@tochuc.vn"
            required
          />
        </label>
        <label className="field">
          <span>Tên (cần khi email chưa có tài khoản)</span>
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Nguyễn Văn A" />
        </label>
      </div>
      <div className="inline-field" style={{ marginTop: 10 }}>
        <label className="field">
          <span>Vai trò trong dự án</span>
          <select value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="DEVELOPER">Developer</option>
            <option value="LEADER">Leader</option>
            <option value="PRODUCT_OWNER">Product Owner (Mentor)</option>
          </select>
        </label>
        <label className="field">
          <span>Mật khẩu tạm (tuỳ chọn)</span>
          <input
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Bỏ trống để tạo tự động"
          />
        </label>
      </div>
      <p className="form-hint" style={{ marginTop: 8 }}>
        Email đã có tài khoản (không phân biệt hoa/thường) sẽ được thêm ngay — không tạo tài khoản trùng.
        Email mới sẽ được tạo tài khoản với mật khẩu tạm hiển thị sau khi thêm (hãy gửi cho người đó để đăng nhập).
      </p>
      {success && (
        <p className="form-success" style={{ marginTop: 8 }} role="status">
          {success}
        </p>
      )}
      {error && (
        <p className="form-error" style={{ marginTop: 8 }} role="alert">
          {error}
        </p>
      )}
      <div className="form-foot">
        <span className="hint">Chỉ Leader hoặc Product Owner của dự án được thêm thành viên.</span>
        <button className="btn primary" type="submit" disabled={saving}>
          {saving ? "Đang thêm…" : "Thêm thành viên"}
        </button>
      </div>
    </form>
  );
}

export function ProjectsView({
  projects,
  selected,
  today,
}: {
  projects: ProjectSummary[];
  selected: SelectedProjectDetails | null;
  today: string;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [busyProject, setBusyProject] = useState<string | null>(null);
  const [busyAdvance, setBusyAdvance] = useState(false);
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const router = useRouter();

  async function removeMember(member: MemberItem) {
    if (!selected || removingId) return;
    if (
      !window.confirm(
        `Xóa ${member.name} (${member.email}) khỏi dự án? Tài khoản vẫn được giữ (không tạo trùng khi thêm lại); dữ liệu lịch sử trong dự án vẫn còn.`,
      )
    ) {
      return;
    }
    setRemovingId(member.id);
    setResetMessage(null);
    try {
      const response = await fetch(`/api/projects/${selected.id}/members/${member.id}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không xóa được thành viên.");
      showToast(`Đã xóa ${member.name} khỏi dự án.`);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không xóa được thành viên.");
    } finally {
      setRemovingId(null);
    }
  }

  async function resetPassword(member: MemberItem) {
    if (!selected || resettingId) return;
    if (!window.confirm(`Cấp lại mật khẩu cho ${member.name} (${member.email})?`)) return;
    setResettingId(member.id);
    setResetMessage(null);
    try {
      const response = await fetch(`/api/projects/${selected.id}/members/${member.id}/password`, {
        method: "POST",
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        temporaryPassword?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "Không cấp lại được mật khẩu.");
      setResetMessage(
        `Mật khẩu tạm mới của ${member.name} (${member.email}): ${data.temporaryPassword}`,
      );
      showToast("Đã cấp lại mật khẩu.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không cấp lại được mật khẩu.");
    } finally {
      setResettingId(null);
    }
  }

  async function advance() {
    if (!selected?.activeSprint || !selected.nextSprintName || busyAdvance) return;
    if (!window.confirm(`Kết thúc ${selected.activeSprint.name} và bắt đầu ${selected.nextSprintName}?`)) return;
    setBusyAdvance(true);
    try {
      const response = await fetch(`/api/projects/${selected.id}/sprint/advance`, { method: "POST" });
      const data = (await response.json().catch(() => ({}))) as { error?: string; started?: { name: string } };
      if (!response.ok) throw new Error(data.error ?? "Không chuyển được sprint.");
      showToast(`Đã chuyển sang ${data.started?.name ?? selected.nextSprintName}.`);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không chuyển được sprint.");
    } finally {
      setBusyAdvance(false);
    }
  }

  async function selectProject(projectId: string) {
    setBusyProject(projectId);
    try {
      const response = await fetch("/api/projects/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không chọn được dự án.");
      window.location.assign("/projects");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không chọn được dự án.");
      setBusyProject(null);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{selected ? "Dự án & Thành viên" : "Bắt đầu"}</h1>
          <p className="sub">
            {selected
              ? `${selected.name}${selected.activeSprint ? ` · ${selected.activeSprint.name}` : ""}`
              : "Tạo dự án đầu tiên. Sau đó bạn thêm thành viên và giao việc Daily cho từng người."}
          </p>
        </div>
        <div className="head-actions">
          {selected && (
            <Link className="btn ghost" href="/daily">
              Vào Daily
            </Link>
          )}
          {projects.length > 0 && (
            <button className="btn primary" type="button" onClick={() => setCreateOpen(true)}>
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Tạo dự án
            </button>
          )}
        </div>
      </header>

      {projects.length === 0 && (
        <div className="np-hero">
          <h2>Tạo dự án đầu tiên</h2>
          <p>
            Bạn là người dùng đầu tiên nên chưa có dự án nào. Tạo dự án, hệ thống sẽ sinh các sprint
            theo tuần và đưa bạn vào vai Leader. Chưa có dữ liệu mẫu — thành viên và công việc do bạn tự thêm.
          </p>
          <button className="btn primary" type="button" onClick={() => setCreateOpen(true)}>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Tạo dự án đầu tiên
          </button>
        </div>
      )}

      {projects.length > 0 && (
        <>
          <div className="section-title" style={{ marginBottom: 8 }}>
            Dự án của bạn
          </div>
          <div className="proj-grid">
            {projects.map((project) => {
              const current = project.id === selected?.id;
              const role = ROLE_LABELS[project.role] ?? { label: project.role, tone: "" };
              return (
                <div className={`proj-card${current ? " is-current" : ""}`} key={project.id}>
                  <div className="proj-name">{project.name}</div>
                  <div className="proj-meta">
                    <span className={`role-pill ${role.tone}`.trim()}>{role.label}</span>
                    <span>
                      {project.startDate} – {project.endDate}
                    </span>
                  </div>
                  <div className="proj-meta">
                    {project.activeSprintName ? `Sprint đang chạy: ${project.activeSprintName}` : "Chưa có sprint đang chạy"}
                  </div>
                  <div className="proj-foot">
                    {current ? (
                      <span className="chip indigo">Đang chọn</span>
                    ) : (
                      <button
                        className="btn ghost"
                        type="button"
                        disabled={busyProject === project.id}
                        onClick={() => void selectProject(project.id)}
                      >
                        {busyProject === project.id ? "Đang chọn…" : "Chọn dự án"}
                      </button>
                    )}
                    {current && (
                      <Link className="btn ghost" href="/daily">
                        Vào Daily
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {selected && selected.activeSprint && (
        <div className="panel" style={{ marginBottom: 12 }}>
          <div className="panel-head">
            <h2>{selected.activeSprint.name} · đang chạy</h2>
            {selected.canManageSprint && selected.nextSprintName ? (
              <button className="btn ghost sm" type="button" disabled={busyAdvance} onClick={() => void advance()}>
                {busyAdvance ? "Đang chuyển…" : `Kết thúc sprint & bắt đầu ${selected.nextSprintName}`}
              </button>
            ) : selected.nextSprintName ? (
              <span className="chip">{selected.nextSprintName} kế tiếp</span>
            ) : (
              <span className="chip">Sprint cuối</span>
            )}
          </div>
          <p className="goal-text" style={{ marginBottom: 6 }}>
            Mục tiêu: {selected.activeSprint.goal}
          </p>
          <div className="kv">
            <span>Thời gian</span>
            <b>
              {selected.activeSprint.startDate} – {selected.activeSprint.endDate}
            </b>
          </div>
        </div>
      )}

      {selected && (
        <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
          <div className="panel-head" style={{ padding: "12px 14px", marginBottom: 0 }}>
            <h2>Thành viên ({selected.members.length})</h2>
            <span className="chip">{selected.canManageMembers ? "Bạn có thể thêm" : "Chỉ xem"}</span>
          </div>
          <p className="form-hint" style={{ padding: "0 14px 10px" }}>
            Thành viên đăng nhập bằng email + mật khẩu tạm do Leader cấp. Email đăng nhập của mỗi tài
            khoản là cố định. Leader/PO có thể “Cấp lại mật khẩu” hoặc xóa thành viên khỏi dự án
            (tài khoản vẫn được giữ để thêm lại).
          </p>
          {resetMessage && (
            <p className="form-success" style={{ margin: "0 14px 10px" }} role="status">
              {resetMessage}
            </p>
          )}
          <div className="member-list">
            {selected.members.map((member) => (
              <div className="member-item" key={member.id}>
                <span className="avatar sm">{initialsOf(member.name)}</span>
                <span className="member-info">
                  <span className="member-name">
                    {member.name}
                    {member.isSelf && <span className="you">(bạn)</span>}
                  </span>
                  <br />
                  <span className="member-mail">{member.email}</span>
                </span>
                <span className="member-role">{rolePill(member.role)}</span>
                {selected.canManageMembers && (
                  <button
                    className="btn ghost sm"
                    type="button"
                    disabled={resettingId === member.id}
                    onClick={() => void resetPassword(member)}
                  >
                    {resettingId === member.id ? "…" : "Cấp lại mật khẩu"}
                  </button>
                )}
                {selected.canManageMembers && !member.isSelf && (
                  <button
                    className="btn ghost sm"
                    type="button"
                    disabled={removingId === member.id}
                    title="Xóa thành viên khỏi dự án (tài khoản vẫn được giữ)"
                    onClick={() => void removeMember(member)}
                  >
                    {removingId === member.id ? "…" : "Xóa khỏi dự án"}
                  </button>
                )}
              </div>
            ))}
          </div>
          {selected.canManageMembers && <AddMemberForm projectId={selected.id} />}
        </div>
      )}

      {createOpen && <CreateProjectDialog today={today} onClose={() => setCreateOpen(false)} />}
    </>
  );
}
