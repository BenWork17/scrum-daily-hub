import { prisma } from "@/lib/prisma";
import { canManageDaily, getMembership } from "@/lib/domain/rbac";
import { DomainError } from "@/lib/domain/errors";
import { currentWorkDate } from "@/lib/working-time";

/** Khai báo rủi ro mới cho sprint đang chạy; tự gắn vào Daily hôm nay của người phụ trách. */
export async function createRisk(input: {
  projectId: string;
  sprintId?: string | null;
  actorId: string;
  ownerId?: string | null;
  ticketId?: string | null;
  commitmentId?: string | null;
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

  let linkedTicketId: string | null = input.ticketId || null;
  let linkedCommitmentId: string | null = input.commitmentId || null;

  if (linkedCommitmentId) {
    const commitment = await prisma.dailyCommitment.findFirst({
      where: {
        id: linkedCommitmentId,
        dailyEntry: { session: { sprint: { projectId: input.projectId } } },
      },
      select: { id: true, ticketId: true },
    });
    if (!commitment) throw new DomainError("Cam kết liên kết không thuộc dự án", 400);
    if (!linkedTicketId && commitment.ticketId) linkedTicketId = commitment.ticketId;
  }

  if (linkedTicketId) {
    const ticket = await prisma.ticket.findFirst({
      where: { id: linkedTicketId, projectId: input.projectId },
      select: { id: true },
    });
    if (!ticket) throw new DomainError("Task / Ticket liên kết không thuộc dự án", 400);
  }

  const session = await prisma.dailySession.upsert({
    where: { sprintId_date: { sprintId, date: today } },
    update: {},
    create: { sprintId, date: today },
  });

  const entry = await prisma.dailyEntry.upsert({
    where: { sessionId_memberId: { sessionId: session.id, memberId: ownerId } },
    update: {},
    create: { sessionId: session.id, memberId: ownerId },
  });

  const pick = (value?: string | null) =>
    value && ["LOW", "MEDIUM", "HIGH"].includes(value) ? value : "MEDIUM";

  return prisma.risk.create({
    data: {
      projectId: input.projectId,
      sprintId,
      dailyEntryId: entry.id,
      ownerId,
      ticketId: linkedTicketId,
      commitmentId: linkedCommitmentId,
      title,
      mitigationPlan,
      triggerCondition: input.triggerCondition?.trim() || null,
      probability: pick(input.probability),
      impact: pick(input.impact),
      status: "OPEN",
    },
  });
}

const RISK_CLOSE_STATUSES = ["MITIGATED", "CLOSED"] as const;

/** Đánh dấu rủi ro đã phòng ngừa ổn (MITIGATED) hoặc đóng (CLOSED). */
export async function updateRiskStatus(riskId: string, actorId: string, status?: string | null) {
  const risk = await prisma.risk.findUnique({ where: { id: riskId } });
  if (!risk) throw new DomainError("Không tìm thấy rủi ro", 404);
  const membership = await getMembership(actorId, risk.projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);

  const manager = await canManageDaily(actorId, risk.projectId, risk.sprintId);
  if (actorId !== risk.ownerId && !manager) {
    throw new DomainError("Chỉ người phụ trách hoặc Leader/PO/SM được đóng rủi ro", 403);
  }
  if (risk.status !== "OPEN") {
    throw new DomainError("Rủi ro này không còn ở trạng thái đang mở", 409);
  }
  if (!status || !(RISK_CLOSE_STATUSES as readonly string[]).includes(status)) {
    throw new DomainError("Trạng thái rủi ro không hợp lệ", 400);
  }

  return prisma.risk.update({
    where: { id: riskId },
    data: { status },
  });
}
