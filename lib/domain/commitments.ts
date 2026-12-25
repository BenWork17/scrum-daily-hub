import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/domain/errors";
import { canManageDaily, canManageSprintScope, getMembership } from "@/lib/domain/rbac";
import { nextTicketCode } from "@/lib/domain/tickets";
import { currentWorkDate, formatDate, parseDate } from "@/lib/working-time";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Leader/PO/SM giao việc Daily cho một thành viên (hoặc thành viên tự thêm cho mình).
 * Hỗ trợ việc nhiều ngày qua `dueDate` (>= ngày giao). Khi giao cho người khác, trạng thái
 * nhận việc là `PENDING_ACCEPT` để Dev xác nhận hoặc báo rủi ro xin thêm thời gian.
 */
export async function createCommitment(input: {
  projectId: string;
  actorId: string;
  ownerId: string;
  title?: string | null;
  dueDate?: string | null;
  targetTime?: string | null;
  ticketId?: string | null;
  createBoardTask?: boolean;
}) {
  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    include: { holidays: true },
  });
  if (!project) throw new DomainError("Không tìm thấy dự án", 404);

  const actorMembership = await getMembership(input.actorId, input.projectId);
  if (!actorMembership) throw new DomainError("Bạn không phải thành viên dự án", 403);

  const owner = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: input.projectId, userId: input.ownerId } },
  });
  if (!owner) throw new DomainError("Người được giao không thuộc dự án", 400);
  if (owner.role === "PRODUCT_OWNER") {
    throw new DomainError("Product Owner không có dòng Daily; hãy giao cho thành viên nhóm", 400);
  }

  const title = (input.title ?? "").trim();
  if (!title) throw new DomainError("Cần nhập nội dung công việc", 400);
  if (title.length > 200) throw new DomainError("Nội dung công việc tối đa 200 ký tự", 400);

  const targetTime = (input.targetTime ?? "").trim();
  if (targetTime && !TIME_RE.test(targetTime)) {
    throw new DomainError("Giờ mục tiêu phải có dạng HH:mm", 400);
  }

  const holidays = new Set(project.holidays.map((h) => h.date));
  const today = currentWorkDate(new Date(), holidays);

  const dueDateRaw = (input.dueDate ?? "").trim();
  let effectiveDueDate = today;
  if (dueDateRaw) {
    if (!DATE_RE.test(dueDateRaw) || formatDate(parseDate(dueDateRaw)) !== dueDateRaw) {
      throw new DomainError("Ngày hạn hoàn thành không hợp lệ (YYYY-MM-DD)", 400);
    }
    if (dueDateRaw < today) {
      throw new DomainError("Hạn hoàn thành không được trước ngày hôm nay", 400);
    }
    effectiveDueDate = dueDateRaw;
  }

  const sprint = await prisma.sprint.findFirst({
    where: { projectId: input.projectId, status: "ACTIVE" },
    orderBy: { startDate: "asc" },
  });
  if (!sprint) throw new DomainError("Chưa có sprint đang chạy", 400);

  if (input.actorId !== input.ownerId) {
    const allowed = await canManageDaily(input.actorId, input.projectId, sprint.id);
    if (!allowed) {
      throw new DomainError("Chỉ Leader, Product Owner hoặc Scrum Master được giao việc cho người khác", 403);
    }
  }

  let linkedTicketId: string | null = input.ticketId || null;
  if (linkedTicketId) {
    const ticket = await prisma.ticket.findFirst({
      where: { id: linkedTicketId, projectId: input.projectId },
      select: { id: true },
    });
    if (!ticket) throw new DomainError("Ticket liên kết không thuộc dự án", 400);
  } else if (input.createBoardTask) {
    const allowedScope = await canManageSprintScope(input.actorId, input.projectId);
    if (!allowedScope) {
      throw new DomainError("Chỉ Leader hoặc Product Owner được tạo nhanh Task vào Sprint Board", 403);
    }
    const code = await nextTicketCode(input.projectId);
    const createdTicket = await prisma.ticket.create({
      data: {
        projectId: input.projectId,
        sprintId: sprint.id,
        code,
        title,
        type: "TASK",
        status: "TODO",
        points: 1,
        assigneeId: input.ownerId,
        requiresPr: false,
        targetDueDate: effectiveDueDate,
      },
      select: { id: true },
    });
    linkedTicketId = createdTicket.id;
  }

  const session = await prisma.dailySession.upsert({
    where: { sprintId_date: { sprintId: sprint.id, date: today } },
    update: {},
    create: { sprintId: sprint.id, date: today },
  });

  const entry = await prisma.dailyEntry.upsert({
    where: { sessionId_memberId: { sessionId: session.id, memberId: input.ownerId } },
    update: {},
    create: { sessionId: session.id, memberId: input.ownerId },
  });

  const isSelfAssigned = input.actorId === input.ownerId;

  return prisma.dailyCommitment.create({
    data: {
      dailyEntryId: entry.id,
      ticketId: linkedTicketId,
      ownerId: input.ownerId,
      workDate: today,
      dueDate: effectiveDueDate,
      title,
      targetTime: targetTime || null,
      status: "PLANNED",
      acceptanceStatus: isSelfAssigned ? "ACCEPTED" : "PENDING_ACCEPT",
      acceptedAt: isSelfAssigned ? new Date() : null,
    },
  });
}

/** Xóa cam kết (dùng khi Leader giao nhầm), chặn xóa nếu cam kết đã sinh Issue. */
export async function deleteCommitment(commitmentId: string, actorId: string) {
  const commitment = await prisma.dailyCommitment.findUnique({
    where: { id: commitmentId },
    include: {
      dailyEntry: { include: { session: { include: { sprint: true } } } },
      generatedIssue: { select: { id: true } },
    },
  });
  if (!commitment) throw new DomainError("Không tìm thấy cam kết", 404);

  const projectId = commitment.dailyEntry.session.sprint.projectId;
  const sprintId = commitment.dailyEntry.session.sprint.id;
  const actorMembership = await getMembership(actorId, projectId);
  if (!actorMembership) throw new DomainError("Bạn không phải thành viên dự án", 403);

  const manager = await canManageDaily(actorId, projectId, sprintId);
  if (actorId !== commitment.ownerId && !manager) {
    throw new DomainError("Chỉ chủ cam kết hoặc Leader/PO/SM được xóa", 403);
  }
  if (commitment.status === "MISSED_CARRIED_OVER" || commitment.generatedIssue) {
    throw new DomainError("Cam kết đã quá hạn và sinh Issue, không thể xóa", 409);
  }

  await prisma.dailyCommitment.delete({ where: { id: commitmentId } });
  return { ok: true };
}
