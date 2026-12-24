import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/domain/errors";
import { canManageDaily, getMembership } from "@/lib/domain/rbac";
import { currentWorkDate } from "@/lib/working-time";

/** Check-in Daily: thành viên tự check-in hoặc Leader/PO/SM check-in thay cho người khác. */
export async function checkInMember(input: {
  projectId: string;
  actorId: string;
  memberId?: string | null;
}) {
  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    include: { holidays: true },
  });
  if (!project) throw new DomainError("Không tìm thấy dự án", 404);

  const actorMembership = await getMembership(input.actorId, input.projectId);
  if (!actorMembership) throw new DomainError("Bạn không phải thành viên dự án", 403);

  const targetId = input.memberId || input.actorId;
  const target = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: input.projectId, userId: targetId } },
  });
  if (!target) throw new DomainError("Thành viên không thuộc dự án", 400);
  if (target.role === "PRODUCT_OWNER") {
    throw new DomainError("Product Owner không có dòng Daily", 400);
  }

  const holidays = new Set(project.holidays.map((h) => h.date));
  const today = currentWorkDate(new Date(), holidays);
  const sprint = await prisma.sprint.findFirst({
    where: { projectId: input.projectId, status: "ACTIVE" },
    orderBy: { startDate: "asc" },
  });
  if (!sprint) throw new DomainError("Chưa có sprint đang chạy", 400);

  if (targetId !== input.actorId) {
    const allowed = await canManageDaily(input.actorId, input.projectId, sprint.id);
    if (!allowed) {
      throw new DomainError("Chỉ Leader, Product Owner hoặc Scrum Master được check-in thay", 403);
    }
  }

  const session =
    (await prisma.dailySession.findUnique({
      where: { sprintId_date: { sprintId: sprint.id, date: today } },
    })) ??
    (await prisma.dailySession.create({ data: { sprintId: sprint.id, date: today } }));

  const entry =
    (await prisma.dailyEntry.findUnique({
      where: { sessionId_memberId: { sessionId: session.id, memberId: targetId } },
    })) ??
    (await prisma.dailyEntry.create({ data: { sessionId: session.id, memberId: targetId } }));

  if (entry.checkedInAt) return entry;

  return prisma.dailyEntry.update({
    where: { id: entry.id },
    data: { checkedInAt: new Date(), attendance: "ON_TIME" },
  });
}
