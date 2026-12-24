import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/domain/errors";
import { canManageDaily, getMembership } from "@/lib/domain/rbac";

export async function getActiveSprint(projectId: string, today: string) {
  const byStatus = await prisma.sprint.findFirst({
    where: { projectId, status: "ACTIVE" },
    orderBy: { startDate: "asc" },
  });
  if (byStatus) return byStatus;
  const byDate = await prisma.sprint.findFirst({
    where: { projectId, startDate: { lte: today }, endDate: { gte: today } },
    orderBy: { startDate: "asc" },
  });
  if (byDate) return byDate;
  return prisma.sprint.findFirst({
    where: { projectId },
    orderBy: { startDate: "desc" },
  });
}

export async function getPreviousSprint(projectId: string, startDate: string) {
  return prisma.sprint.findFirst({
    where: { projectId, startDate: { lt: startDate } },
    orderBy: { startDate: "desc" },
  });
}

export async function getNextSprint(projectId: string, startDate: string) {
  return prisma.sprint.findFirst({
    where: { projectId, startDate: { gt: startDate } },
    orderBy: { startDate: "asc" },
  });
}

/** Leader/PO/SM kết thúc sprint đang chạy và kích hoạt sprint kế tiếp (PLANNED → ACTIVE). */
export async function advanceSprint(projectId: string, actorId: string) {
  const membership = await getMembership(actorId, projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);

  const active = await prisma.sprint.findFirst({
    where: { projectId, status: "ACTIVE" },
    orderBy: { startDate: "asc" },
  });
  if (!active) throw new DomainError("Không có sprint đang chạy", 400);

  const allowed = await canManageDaily(actorId, projectId, active.id);
  if (!allowed) {
    throw new DomainError("Chỉ Leader, Product Owner hoặc Scrum Master được chuyển sprint", 403);
  }

  const next = await prisma.sprint.findFirst({
    where: { projectId, status: "PLANNED", startDate: { gt: active.startDate } },
    orderBy: { startDate: "asc" },
  });
  if (!next) throw new DomainError("Không còn sprint kế tiếp để chuyển sang", 409);

  const [completed, started] = await prisma.$transaction([
    prisma.sprint.update({ where: { id: active.id }, data: { status: "COMPLETED" } }),
    prisma.sprint.update({ where: { id: next.id }, data: { status: "ACTIVE" } }),
  ]);

  return {
    completed: { id: completed.id, name: completed.name },
    started: { id: started.id, name: started.name },
  };
}
