import { prisma } from "@/lib/prisma";
import { canManageDaily, getMembership, isProductOwner } from "@/lib/domain/rbac";
import { DomainError } from "@/lib/domain/errors";

const TICKET_POINTS = [1, 2, 3, 5, 8];
const TICKET_STATUSES = ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"] as const;

export async function nextTicketCode(projectId: string): Promise<string> {
  const tickets = await prisma.ticket.findMany({ where: { projectId }, select: { code: true } });
  let max = 0;
  for (const ticket of tickets) {
    const match = /(\d+)\s*$/.exec(ticket.code);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `SDH-${String(max + 1).padStart(2, "0")}`;
}

/** FR-05/FR-06/FR-08: tạo ticket, kiểm tra Story Point và khóa phạm vi sprint đang chạy. */
export async function createTicket(input: {
  projectId: string;
  actorId: string;
  title?: string | null;
  description?: string | null;
  type?: string | null;
  points?: number | null;
  sprintId?: string | null;
  assigneeId?: string | null;
  targetDueDate?: string | null;
  acceptanceCriteria?: string[] | string | null;
}) {
  const membership = await getMembership(input.actorId, input.projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);

  const title = (input.title ?? "").trim();
  if (!title) throw new DomainError("Cần nhập tiêu đề ticket", 400);

  const points = Number(input.points ?? 0);
  if (!TICKET_POINTS.includes(points)) {
    throw new DomainError("Story Point phải là 1, 2, 3, 5 hoặc 8", 400);
  }

  let sprintId: string | null = input.sprintId || null;
  if (sprintId) {
    const sprint = await prisma.sprint.findFirst({ where: { id: sprintId, projectId: input.projectId } });
    if (!sprint) throw new DomainError("Sprint không thuộc dự án", 400);
    if (sprint.status === "COMPLETED") throw new DomainError("Không thể thêm ticket vào sprint đã kết thúc", 409);
    if (sprint.status === "ACTIVE") {
      const po = await isProductOwner(input.actorId, input.projectId);
      if (!po) throw new DomainError("Chỉ Product Owner được thêm ticket vào sprint đang chạy", 403);
    }
    if (points === 8) throw new DomainError("Ticket 8 điểm phải được tách nhỏ trước khi đưa vào sprint", 400);
  }

  if (input.assigneeId) {
    const assignee = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: input.projectId, userId: input.assigneeId } },
    });
    if (!assignee) throw new DomainError("Người được giao không thuộc dự án", 400);
  }

  const acList = Array.isArray(input.acceptanceCriteria)
    ? input.acceptanceCriteria
    : String(input.acceptanceCriteria ?? "")
        .split("\n")
        .map((line) => line.trim());

  const type = ["STORY", "TASK", "BUG", "IMPROVEMENT"].includes(input.type ?? "")
    ? (input.type as string)
    : "STORY";
  const code = await nextTicketCode(input.projectId);

  return prisma.ticket.create({
    data: {
      projectId: input.projectId,
      sprintId,
      code,
      title,
      description: input.description?.trim() || null,
      type,
      status: sprintId ? "TODO" : "BACKLOG",
      points,
      assigneeId: input.assigneeId || null,
      requiresPr: type !== "IMPROVEMENT",
      targetDueDate: input.targetDueDate || null,
      acceptanceCriteria: {
        create: acList
          .filter((text) => text.length > 0)
          .map((text, index) => ({ text, order: index })),
      },
    },
    include: { acceptanceCriteria: true },
  });
}

/** FR-11/FR-13: cập nhật trạng thái ticket, PR; chặn DONE khi còn AC chưa đạt hoặc PR chưa merge. */
export async function updateTicket(
  ticketId: string,
  actorId: string,
  input: {
    status?: string | null;
    prUrl?: string | null;
    prStatus?: string | null;
    prOpenedAt?: string | null;
    addAc?: string | null;
    passedAcId?: string | null;
    passed?: boolean | null;
  },
) {
  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: { acceptanceCriteria: true },
  });
  if (!ticket) throw new DomainError("Không tìm thấy ticket", 404);
  const membership = await getMembership(actorId, ticket.projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);

  const data: Record<string, unknown> = {};

  const nextStatus = input.status ?? null;
  if (nextStatus !== null) {
    if (!(TICKET_STATUSES as readonly string[]).includes(nextStatus)) {
      throw new DomainError("Trạng thái ticket không hợp lệ", 400);
    }
    if (nextStatus === "DONE") {
      const allPassed = ticket.acceptanceCriteria.every((ac) => ac.passed);
      if (!allPassed) throw new DomainError("Chưa đạt hết Acceptance Criteria nên chưa thể chuyển DONE", 409);
      if (ticket.requiresPr && ticket.prStatus !== "MERGED") {
        throw new DomainError("PR chưa được merge nên chưa thể chuyển DONE", 409);
      }
      data.doneAt = new Date();
    } else if (ticket.status === "DONE") {
      data.doneAt = null;
    }
    data.status = nextStatus;
  }

  if (input.prStatus !== undefined) {
    const allowed = ["OPEN", "CHANGES_REQUESTED", "APPROVED", "MERGED", null, ""];
    if (!allowed.includes(input.prStatus)) throw new DomainError("Trạng thái PR không hợp lệ", 400);
    data.prStatus = input.prStatus || null;
    if ((input.prStatus === "APPROVED" || input.prStatus === "MERGED") && !ticket.prReviewedAt) {
      data.prReviewedAt = new Date();
    }
  }
  if (input.prUrl !== undefined) data.prUrl = input.prUrl?.trim() || null;
  if (input.prOpenedAt !== undefined) {
    data.prOpenedAt = input.prOpenedAt ? new Date(input.prOpenedAt) : null;
  }

  if (input.addAc) {
    const text = input.addAc.trim();
    if (!text) throw new DomainError("Tiêu chí nghiệm thu không được rỗng", 400);
    await prisma.acceptanceCriterion.create({
      data: { ticketId, text, order: ticket.acceptanceCriteria.length },
    });
  }
  if (input.passedAcId) {
    const ac = ticket.acceptanceCriteria.find((item) => item.id === input.passedAcId);
    if (!ac) throw new DomainError("Không tìm thấy tiêu chí nghiệm thu", 404);
    await prisma.acceptanceCriterion.update({
      where: { id: input.passedAcId },
      data: { passed: Boolean(input.passed) },
    });
  }

  if (Object.keys(data).length === 0) return ticket;
  return prisma.ticket.update({
    where: { id: ticketId },
    data,
    include: { acceptanceCriteria: true },
  });
}
