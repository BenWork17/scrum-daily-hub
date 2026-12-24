"use client";

import { useState, type FormEvent } from "react";

export function SetupForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError("Cần nhập tên của bạn.");
      return;
    }
    if (password.length < 6) {
      setError("Mật khẩu cần ít nhất 6 ký tự.");
      return;
    }
    if (password !== confirm) {
      setError("Mật khẩu nhập lại chưa khớp.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không tạo được tài khoản.");
      window.location.assign("/projects");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tạo được tài khoản.");
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 12.5 4.5 4.5L19 7" />
            </svg>
          </span>
          <div>
            <h1>Thiết lập ban đầu</h1>
            <p>Tạo tài khoản Leader đầu tiên cho hệ thống.</p>
          </div>
        </div>

        <form className="login-form" onSubmit={submit}>
          <label>
            <span>Tên của bạn</span>
            <input
              type="text"
              autoComplete="name"
              placeholder="Ví dụ: Phan Gia Bảo"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </label>
          <label>
            <span>Email</span>
            <input
              type="email"
              autoComplete="username"
              placeholder="email@tochuc.vn"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label>
            <span>Mật khẩu</span>
            <input
              type="password"
              autoComplete="new-password"
              placeholder="Ít nhất 6 ký tự"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <label>
            <span>Nhập lại mật khẩu</span>
            <input
              type="password"
              autoComplete="new-password"
              placeholder="Nhập lại mật khẩu"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              required
            />
          </label>
          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}
          <button className="btn primary" type="submit" disabled={loading} style={{ height: 38 }}>
            {loading ? "Đang tạo…" : "Tạo tài khoản & bắt đầu"}
          </button>
        </form>

        <p className="login-hint">
          Sau khi tạo tài khoản, bạn sẽ tạo dự án, thêm thành viên và giao việc Daily cho từng người.
          Dữ liệu mẫu không còn — mọi thứ do Leader nhập.
        </p>
      </div>
    </div>
  );
}
