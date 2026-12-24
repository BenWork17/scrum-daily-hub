import Link from "next/link";
import { LogoutButton } from "@/components/LogoutButton";
import { Sidebar } from "@/components/Sidebar";
import { Toaster } from "@/components/Toaster";
import { requireUser } from "@/lib/auth";
import { getWorkspaceContext } from "@/lib/domain/workspace";
import { getUserProjects } from "@/lib/projects";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const context = await getWorkspaceContext(user.id);
  const projects = await getUserProjects(user.id);

  if (!context) {
    return (
      <div className="app-shell">
        <main className="main">
          <div className="np-bar">
            <span className="np-brand">
              <span className="brand-mark" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12.5 4.5 4.5L19 7" />
                </svg>
              </span>
              Scrum Hub
            </span>
            <span className="np-user">
              <Link className="np-account" href="/account">
                Tài khoản
              </Link>
              {user.name}
              <LogoutButton className="btn ghost sm" />
            </span>
          </div>
          {children}
        </main>
        <Toaster />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar
        userName={user.name}
        roleLabel={context.roleLabel}
        projectId={context.project.id}
        projects={projects}
        sprintName={context.sprint.name}
        sprintDay={context.sprintDay}
        sprintLength={context.sprintLength}
      />
      <main className="main">{children}</main>
      <Toaster />
    </div>
  );
}
