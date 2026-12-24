import { prisma } from "@/lib/prisma";
import { getMembership } from "@/lib/domain/rbac";
import { DomainError } from "@/lib/domain/errors";
import { currentWorkDate } from "@/lib/working-time";

/** Khai báo rủi ro mới cho sprint đang chạy; tự gắn vào Daily hôm nay của người phụ trách. */
export async function createRisk(input: {
  projectId: string;
  sprintId?: string | null;
  actorId: string;
  ownerId?: string | null;
  title?: string | null;
  mitigationPlan?: string | null;
  probability?: string | null;
  impact?: string | null;
  triggerCondition?: string | null;
}) {
  const membership = await getMembership(input.actorId, input.projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);

  const title = (input.title ?? "").trim();
  const mitigationPlan = (input.mitigationPlan ?? "").trim();
  if (!title) throw new DomainError("Cần nhập mô tả rủi ro", 400);
  if (!mitigationPlan) throw new DomainError("Cần nhập kế hoạch phòng ngừa", 400);

  const ownerId = input.ownerId || input.actorId;
  const owner = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: input.projectId, userId: ownerId } },
  });
  if (!owner) throw new DomainError("Người phụ trách không thuộc dự án", 400);

  let sprintId = input.sprintId;
  if (!sprintId) {
    const active = await prisma.sprint.findFirst({
      where: { projectId: input.projectId, status: "ACTIVE" },
      orderBy: { startDate: "asc" },
    });
    sprintId = active?.id;
  }
  if (!sprintId) throw new DomainError("Chưa có sprint đang chạy", 400);
  const sprint = await prisma.sprint.findFirst({ where: { id: sprintId, projectId: input.projectId } });
  if (!sprint) throw new DomainError("Sprint không thuộc dự án", 400);

  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    include: { holidays: true },
  });
  if (!project) throw new DomainError("Không tìm thấy dự án", 404);

  const holidays = new Set(project.holidays.map((h) => h.date));
  const today = currentWorkDate(new Date(), holidays);

  const session =
    (await prisma.dailySession.findUnique({ where: { sprintId_date: { sprintId, date: today } } })) ??
    (await prisma.dailySession.create({ data: { sprintId, date: today } }));

  const entry =
    (await prisma.dailyEntry.findUnique({
      where: { sessionId_memberId: { sessionId: session.id, memberId: ownerId } },
    })) ??
    (await prisma.dailyEntry.create({ data: { sessionId: session.id, memberId: ownerId } }));

  const pick = (value?: string | null) =>
    value && ["LOW", "MEDIUM", "HIGH"].includes(value) ? value : "MEDIUM";

  return prisma.risk.create({
    data: {
      projectId: input.projectId,
      sprintId,
      dailyEntryId: entry.id,
      ownerId,
      title,
      mitigationPlan,
      triggerCondition: input.triggerCondition?.trim() || null,
      probability: pick(input.probability),
      impact: pick(input.impact),
      status: "OPEN",
    },
  });
}
