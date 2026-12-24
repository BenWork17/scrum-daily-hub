"use client";

import { useState, type FormEvent } from "react";

type DemoUser = {
  id: string;
  name: string;
  email: string;
  jobTitle: string | null;
};

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export function LoginForm({ users, demosEnabled }: { users: DemoUser[]; demosEnabled: boolean }) {
  const [email, setEmail] = useState("bao@scrum.local");
  const [password, setPassword] = useState("123456");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không đăng nhập được");
      window.location.assign("/daily");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không đăng nhập được");
      setLoading(false);
    }
  }

  async function loginAs(user: DemoUser) {
    setError(null);
    try {
      const response = await fetch("/api/auth/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không vào được tài khoản demo");
      window.location.assign("/daily");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không vào được tài khoản demo");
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
            <h1>Scrum Hub</h1>
            <p>Daily 15 phút, gọn và rõ.</p>
          </div>
        </div>

        <form className="login-form" onSubmit={submit}>
          <label>
            <span>Email</span>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label>
            <span>Mật khẩu</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          {error && <div className="login-error" role="alert">{error}</div>}
          <button className="btn primary" type="submit" disabled={loading} style={{ height: 38 }}>
            {loading ? "Đang đăng nhập…" : "Đăng nhập"}
          </button>
        </form>

        {demosEnabled && users.length > 0 && (
          <>
            <div className="login-divider">hoặc vào nhanh bằng tài khoản demo</div>
            <div className="demo-accounts">
              {users.map((user) => (
                <button key={user.id} className="demo-account" type="button" onClick={() => loginAs(user)}>
                  <span className="avatar">{initialsOf(user.name)}</span>
                  <span>
                    <span className="name">{user.name}</span>
                    <br />
                    <span className="meta">
                      {user.jobTitle ? `${user.jobTitle} · ` : ""}
                      {user.email}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        <p className="login-hint">
          Dữ liệu mẫu dùng mật khẩu chung <strong>123456</strong>. Chạy <code>npm run db:reset</code> để tạo lại dữ liệu.
        </p>
      </div>
    </div>
  );
}
