import { Sidebar } from "@/components/Sidebar";
import { Toaster } from "@/components/Toaster";
import { requireUser } from "@/lib/auth";
import { getWorkspaceContext } from "@/lib/domain/workspace";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const context = await getWorkspaceContext(user.id);

  if (!context) {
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
              <p>Tài khoản chưa thuộc dự án nào</p>
            </div>
          </div>
          <p className="form-hint">
            Chạy <code>npm run db:reset</code> để tạo dữ liệu mẫu, hoặc đăng nhập bằng một tài khoản trong dự án.
          </p>
        </div>
      </div>
    );
  }

  const allowSwitch = process.env.ALLOW_DEV_SWITCH !== "0";
  const users = allowSwitch
    ? await prisma.user.findMany({ select: { id: true, name: true }, orderBy: { createdAt: "asc" } })
    : [];

  return (
    <div className="app-shell">
      <Sidebar
        userId={user.id}
        userName={user.name}
        roleLabel={context.roleLabel}
        projectName={context.project.name}
        sprintName={context.sprint.name}
        sprintDay={context.sprintDay}
        sprintLength={context.sprintLength}
        users={users}
        allowSwitch={allowSwitch}
      />
      <main className="main">{children}</main>
      <Toaster />
    </div>
  );
}
