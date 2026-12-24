"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

type NavItem = { href: string; label: string; icon: ReactNode };

const navItems: NavItem[] = [
  {
    href: "/daily",
    label: "Daily",
    icon: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M8 3v4M16 3v4M3 10h18" />
      </>
    ),
  },
  {
    href: "/board",
    label: "Sprint Board",
    icon: (
      <>
        <rect x="3" y="4" width="7" height="16" rx="2" />
        <rect x="14" y="4" width="7" height="10" rx="2" />
      </>
    ),
  },
  {
    href: "/risks",
    label: "Rủi ro & Vấn đề",
    icon: (
      <>
        <path d="M12 4 3.5 19h17L12 4Z" />
        <path d="M12 10v4M12 16.4h.01" />
      </>
    ),
  },
  {
    href: "/backlog",
    label: "Backlog",
    icon: (
      <>
        <path d="M8 6h13M8 12h13M8 18h13" />
        <path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
      </>
    ),
  },
  {
    href: "/retro",
    label: "Demo & Retro",
    icon: (
      <>
        <path d="M20 11a8 8 0 0 0-14.7-3.6L4 9" />
        <path d="M4 4v5h5" />
        <path d="M4 13a8 8 0 0 0 14.7 3.6L20 15" />
        <path d="M20 20v-5h-5" />
      </>
    ),
  },
  {
    href: "/reports",
    label: "Báo cáo",
    icon: <path d="M5 20v-8M11 20V5M17 20v-5" />,
  },
];

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

type SidebarProps = {
  userId: string;
  userName: string;
  roleLabel: string;
  projectName: string;
  sprintName: string;
  sprintDay: number;
  sprintLength: number;
  users: { id: string; name: string }[];
  allowSwitch: boolean;
};

export function Sidebar({
  userId,
  userName,
  roleLabel,
  projectName,
  sprintName,
  sprintDay,
  sprintLength,
  users,
  allowSwitch,
}: SidebarProps) {
  const pathname = usePathname();
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function switchUser(nextUserId: string) {
    if (!nextUserId || nextUserId === userId) return;
    setSwitching(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: nextUserId }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không đổi được người dùng");
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không đổi được người dùng");
      setSwitching(false);
    }
  }

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.assign("/login");
    }
  }

  function isActive(href: string) {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 12.5 4.5 4.5L19 7" />
          </svg>
        </span>
        Scrum Hub
      </div>

      <div className="project">
        <div className="project-top">
          <span>{projectName}</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </div>
        <div className="project-sub">
          <span className="dot" />
          {sprintName} · Ngày {sprintDay}/{sprintLength}
        </div>
      </div>

      <nav className="nav" aria-label="Điều hướng chính">
        {navItems.map((item) => (
          <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? "page" : undefined}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {item.icon}
            </svg>
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="side-spacer" />

      <div className="legend" aria-label="Chú giải màu">
        <div className="legend-row">
          <span className="legend-dot amber" />
          Rủi ro — chưa xảy ra
        </div>
        <div className="legend-row">
          <span className="legend-dot rose" />
          Vấn đề — đã xảy ra
        </div>
      </div>

      <div className="user">
        <span className="avatar">{initialsOf(userName)}</span>
        <span>
          <span className="user-name">{userName}</span>
          <br />
          <span className="user-role">{roleLabel}</span>
        </span>
      </div>

      {allowSwitch && users.length > 0 && (
        <div className="side-switch">
          <label htmlFor="user-switch">Đổi người dùng (demo)</label>
          <select
            id="user-switch"
            value={userId}
            disabled={switching}
            onChange={(event) => switchUser(event.target.value)}
          >
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
          {error && <p className="side-error">{error}</p>}
        </div>
      )}

      <button className="side-logout" type="button" onClick={logout}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" />
        </svg>
        Đăng xuất
      </button>
    </aside>
  );
}
