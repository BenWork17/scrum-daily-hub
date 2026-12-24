"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { showToast } from "@/lib/client-toast";

export function AccountForms({
  user,
}: {
  user: { name: string; email: string; jobTitle: string | null };
}) {
  const router = useRouter();

  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [jobTitle, setJobTitle] = useState(user.jobTitle ?? "");
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    if (name.trim().length < 2) {
      setProfileError("Tên cần ít nhất 2 ký tự.");
      return;
    }
    setSavingProfile(true);
    try {
      const response = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, jobTitle }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        user?: { name: string; email: string; jobTitle: string | null };
      };
      if (!response.ok) throw new Error(data.error ?? "Không lưu được thông tin.");
      if (data.user) {
        setName(data.user.name);
        setEmail(data.user.email);
        setJobTitle(data.user.jobTitle ?? "");
      }
      setProfileSuccess("Đã lưu thông tin cá nhân.");
      showToast("Đã lưu thông tin cá nhân.");
      router.refresh();
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Không lưu được thông tin.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);
    if (!currentPassword) {
      setPasswordError("Cần nhập mật khẩu hiện tại.");
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError("Mật khẩu mới cần ít nhất 6 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Mật khẩu mới nhập lại chưa khớp.");
      return;
    }
    setSavingPassword(true);
    try {
      const response = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không đổi được mật khẩu.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess("Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.");
      showToast("Đã đổi mật khẩu.");
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : "Không đổi được mật khẩu.");
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <>
      <div className="charts">
        <div className="panel">
          <div className="panel-head">
            <h2>Thông tin cá nhân</h2>
            <span className="chip">Dùng để hiển thị trong dự án</span>
          </div>
          <form onSubmit={saveProfile} style={{ display: "grid", gap: 10 }}>
            <label className="field">
              <span>Tên hiển thị</span>
              <input value={name} onChange={(event) => setName(event.target.value)} required />
            </label>
            <label className="field">
              <span>Email (dùng để đăng nhập)</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Chức danh (tuỳ chọn)</span>
              <input
                value={jobTitle}
                onChange={(event) => setJobTitle(event.target.value)}
                placeholder="Ví dụ: Developer, Business Analyst"
              />
            </label>
            {profileSuccess && (
              <p className="form-success" role="status">
                {profileSuccess}
              </p>
            )}
            {profileError && (
              <p className="form-error" role="alert">
                {profileError}
              </p>
            )}
            <div className="form-foot">
              <span className="hint">Đổi email xong, lần đăng nhập sau hãy dùng email mới.</span>
              <button className="btn primary" type="submit" disabled={savingProfile}>
                {savingProfile ? "Đang lưu…" : "Lưu thông tin"}
              </button>
            </div>
          </form>
        </div>

        <div className="panel">
          <div className="panel-head">
            <h2>Đổi mật khẩu</h2>
            <span className="chip">Bảo mật tài khoản</span>
          </div>
          <form onSubmit={savePassword} style={{ display: "grid", gap: 10 }}>
            <label className="field">
              <span>Mật khẩu hiện tại</span>
              <input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Mật khẩu mới (ít nhất 6 ký tự)</span>
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Nhập lại mật khẩu mới</span>
              <input
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </label>
            {passwordSuccess && (
              <p className="form-success" role="status">
                {passwordSuccess}
              </p>
            )}
            {passwordError && (
              <p className="form-error" role="alert">
                {passwordError}
              </p>
            )}
            <div className="form-foot">
              <span className="hint">Đổi mật khẩu sẽ đăng xuất các thiết bị khác của bạn.</span>
              <button className="btn primary" type="submit" disabled={savingPassword}>
                {savingPassword ? "Đang đổi…" : "Đổi mật khẩu"}
              </button>
            </div>
          </form>
        </div>
      </div>

      <p className="form-hint" style={{ marginTop: 12 }}>
        Cần cấp lại mật khẩu cho đồng đội? Leader/Product Owner vào{" "}
        <Link href="/projects" className="subnav-link">
          Dự án &amp; Thành viên
        </Link>
        .
      </p>
    </>
  );
}
