import { prisma } from "@/lib/prisma";
import { canManageDaily, getMembership } from "@/lib/domain/rbac";
import { DomainError } from "@/lib/domain/errors";
import { currentWorkDate, formatDate, nextWorkingDay, parseDate } from "@/lib/working-time";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Khai báo rủi ro mới cho sprint đang chạy; tự gắn vào Daily hôm nay của người phụ trách. */
export async function createRisk(input: {
  projectId: string;
  sprintId?: string | null;
  actorId: string;
  ownerId?: string | null;
  ticketId?: string | null;
  commitmentId?: string | null;
  requestedDueDate?: string | null;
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
  const linkedCommitmentId: string | null = input.commitmentId || null;
  let linkedCommitment: {
    id: string;
    ticketId: string | null;
    workDate: string;
    dueDate: string | null;
    status: string;
    acceptanceStatus: string;
  } | null = null;

  if (linkedCommitmentId) {
    linkedCommitment = await prisma.dailyCommitment.findFirst({
      where: {
        id: linkedCommitmentId,
        dailyEntry: { session: { sprint: { projectId: input.projectId } } },
      },
      select: {
        id: true,
        ticketId: true,
        workDate: true,
        dueDate: true,
        status: true,
        acceptanceStatus: true,
      },
    });
    if (!linkedCommitment) throw new DomainError("Cam kết liên kết không thuộc dự án", 400);
    if (!linkedTicketId && linkedCommitment.ticketId) linkedTicketId = linkedCommitment.ticketId;
  }

  const reqDueRaw = (input.requestedDueDate ?? "").trim();
  let validatedRequestedDue: string | null = null;
  if (reqDueRaw) {
    if (!DATE_RE.test(reqDueRaw) || formatDate(parseDate(reqDueRaw)) !== reqDueRaw) {
      throw new DomainError("Ngày xin gia hạn không hợp lệ (YYYY-MM-DD)", 400);
    }
    if (linkedCommitment && reqDueRaw < linkedCommitment.workDate) {
      throw new DomainError("Ngày xin gia hạn không được trước ngày giao việc", 400);
    }
    validatedRequestedDue = reqDueRaw;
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

  const shouldNegotiate =
    Boolean(linkedCommitment && linkedCommitment.status === "PLANNED") &&
    (Boolean(validatedRequestedDue) || linkedCommitment?.acceptanceStatus === "PENDING_ACCEPT");

  const nextRequestedDue =
    validatedRequestedDue ??
    (linkedCommitment
      ? nextWorkingDay(linkedCommitment.dueDate ?? linkedCommitment.workDate, holidays)
      : null);

  return prisma.$transaction(async (tx) => {
    const createdRisk = await tx.risk.create({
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

    if (shouldNegotiate && linkedCommitment) {
      await tx.dailyCommitment.update({
        where: { id: linkedCommitment.id },
        data: {
          acceptanceStatus: "NEGOTIATING",
          requestedDueDate: nextRequestedDue,
          negotiationNote: title,
        },
      });
    }

    return createdRisk;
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
