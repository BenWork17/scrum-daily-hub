import { prisma } from "@/lib/prisma";
import { canManageSprintScope, getMembership } from "@/lib/domain/rbac";
import { DomainError } from "@/lib/domain/errors";
import { formatDate, parseDate } from "@/lib/working-time";

const TICKET_POINTS = [1, 2, 3, 5, 8];
const TICKET_TYPES = ["STORY", "TASK", "BUG", "IMPROVEMENT"];
const TICKET_STATUSES = ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"] as const;
const PR_STATUSES = ["OPEN", "CHANGES_REQUESTED", "APPROVED", "MERGED"];

export type AcceptanceCriterionInput = {
  id?: string | null;
  text?: string | null;
  passed?: boolean | null;
};

type FinalAc = { id?: string; text: string; passed: boolean };

function prepareAcInput(
  value: AcceptanceCriterionInput[] | string | null | undefined,
): Array<{ id?: string; text: string; passed?: boolean }> | null {
  if (value === undefined) return null;
  if (value === null) return [];
  if (typeof value === "string") {
    return value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((text) => ({ text }));
  }
  return value.map((item) => {
    const text = (item.text ?? "").trim();
    if (!text) throw new DomainError("Tiêu chí nghiệm thu không được rỗng", 400);
    return {
      id: item.id ?? undefined,
      text,
      passed: item.passed ?? undefined,
    };
  });
}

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
      const allowed = await canManageSprintScope(input.actorId, input.projectId);
      if (!allowed) throw new DomainError("Chỉ Leader hoặc Product Owner được thêm ticket vào sprint đang chạy", 403);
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

/** FR-11/FR-13: cập nhật nội dung, trạng thái, sprint, PR, AC; chặn DONE khi AC/PR chưa đạt. */
export async function updateTicket(
  ticketId: string,
  actorId: string,
  input: {
    status?: string | null;
    title?: string | null;
    description?: string | null;
    type?: string | null;
    points?: number | null;
    assigneeId?: string | null;
    sprintId?: string | null;
    targetDueDate?: string | null;
    prUrl?: string | null;
    prStatus?: string | null;
    prOpenedAt?: string | null;
    acceptanceCriteria?: AcceptanceCriterionInput[] | string | null;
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

  if (input.title !== undefined && input.title !== null) {
    const title = input.title.trim();
    if (!title) throw new DomainError("Tiêu đề ticket không được rỗng", 400);
    if (title.length > 200) throw new DomainError("Tiêu đề ticket tối đa 200 ký tự", 400);
    data.title = title;
  }
  if (input.description !== undefined) {
    const description = (input.description ?? "").trim();
    if (description.length > 4000) throw new DomainError("Mô tả ticket tối đa 4000 ký tự", 400);
    data.description = description || null;
  }
  if (input.type !== undefined && input.type !== null) {
    if (!TICKET_TYPES.includes(input.type)) throw new DomainError("Loại ticket không hợp lệ", 400);
    data.type = input.type;
  }
  if (input.assigneeId !== undefined) {
    const assigneeId = input.assigneeId || null;
    if (assigneeId) {
      const assignee = await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: ticket.projectId, userId: assigneeId } },
      });
      if (!assignee) throw new DomainError("Người được giao không thuộc dự án", 400);
    }
    data.assigneeId = assigneeId;
  }
  const nextAssigneeId =
    input.assigneeId !== undefined ? input.assigneeId || null : ticket.assigneeId;
  const assigneeChanged =
    input.assigneeId !== undefined && nextAssigneeId !== ticket.assigneeId;
  if (input.targetDueDate !== undefined) {
    const value = (input.targetDueDate ?? "").trim();
    if (value) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || formatDate(parseDate(value)) !== value) {
        throw new DomainError("Hạn chót không hợp lệ (YYYY-MM-DD)", 400);
      }
      data.targetDueDate = value;
    } else {
      data.targetDueDate = null;
    }
  }

  // ----- Acceptance Criteria: thay thế toàn bộ (acceptanceCriteria) hoặc thao tác lẻ (addAc/passedAcId) -----
  const replacement = prepareAcInput(input.acceptanceCriteria);
  let finalAcs: FinalAc[];
  if (replacement !== null) {
    const used = new Set<string>();
    finalAcs = [];
    for (const item of replacement) {
      if (item.id) {
        const existing = ticket.acceptanceCriteria.find((ac) => ac.id === item.id);
        if (!existing) throw new DomainError("Không tìm thấy tiêu chí nghiệm thu", 404);
        used.add(existing.id);
        finalAcs.push({
          id: existing.id,
          text: item.text,
          passed: item.passed ?? existing.passed,
        });
      } else {
        const match = ticket.acceptanceCriteria.find(
          (ac) => !used.has(ac.id) && ac.text.trim() === item.text,
        );
        if (match) {
          used.add(match.id);
          finalAcs.push({ id: match.id, text: item.text, passed: item.passed ?? match.passed });
        } else {
          finalAcs.push({ id: undefined, text: item.text, passed: item.passed ?? false });
        }
      }
    }
  } else {
    finalAcs = ticket.acceptanceCriteria.map((ac) => ({
      id: ac.id,
      text: ac.text,
      passed: ac.passed,
    }));
    if (input.addAc !== undefined && input.addAc !== null) {
      const text = input.addAc.trim();
      if (!text) throw new DomainError("Tiêu chí nghiệm thu không được rỗng", 400);
      finalAcs.push({ text, passed: false });
    }
    if (input.passedAcId) {
      const target = finalAcs.find((ac) => ac.id === input.passedAcId);
      if (!target) throw new DomainError("Không tìm thấy tiêu chí nghiệm thu", 404);
      target.passed = Boolean(input.passed);
    }
  }

  // ----- Sprint & phạm vi -----
  let nextSprintId = ticket.sprintId;
  if (input.sprintId !== undefined) nextSprintId = input.sprintId || null;
  const sprintChanged = nextSprintId !== ticket.sprintId;
  let currentSprint: { id: string; status: string } | null = null;
  let targetSprint: { id: string; status: string; projectId: string } | null = null;

  if (sprintChanged) {
    if (ticket.sprintId) {
      currentSprint = await prisma.sprint.findUnique({
        where: { id: ticket.sprintId },
        select: { id: true, status: true },
      });
    }
    if (nextSprintId) {
      targetSprint = await prisma.sprint.findUnique({
        where: { id: nextSprintId },
        select: { id: true, status: true, projectId: true },
      });
      if (!targetSprint || targetSprint.projectId !== ticket.projectId) {
        throw new DomainError("Sprint không thuộc dự án", 400);
      }
      if (targetSprint.status === "COMPLETED") {
        throw new DomainError("Không thể thêm ticket vào sprint đã kết thúc", 409);
      }
    }
    const involvesActive = currentSprint?.status === "ACTIVE" || targetSprint?.status === "ACTIVE";
    if (involvesActive) {
      const allowed = await canManageSprintScope(actorId, ticket.projectId);
      if (!allowed) {
        throw new DomainError("Chỉ Leader hoặc Product Owner được thay đổi phạm vi sprint đang chạy", 403);
      }
    }
  }

  if (input.status !== undefined && input.status !== null) {
    if (!(TICKET_STATUSES as readonly string[]).includes(input.status)) {
      throw new DomainError("Trạng thái ticket không hợp lệ", 400);
    }
  }

  let finalStatus = input.status ?? ticket.status;
  if (sprintChanged) {
    if (nextSprintId === null) {
      finalStatus = "BACKLOG";
    } else if (ticket.sprintId === null) {
      finalStatus =
        input.status && (TICKET_STATUSES as readonly string[]).includes(input.status)
          ? input.status
          : "TODO";
    } else {
      finalStatus = input.status ?? ticket.status;
    }
  }

  // ----- Points -----
  const finalPoints =
    input.points !== undefined && input.points !== null ? Number(input.points) : ticket.points;
  if (!Number.isInteger(finalPoints) || !TICKET_POINTS.includes(finalPoints)) {
    throw new DomainError("Story Point phải là 1, 2, 3, 5 hoặc 8", 400);
  }
  if (finalPoints === 8 && nextSprintId !== null) {
    throw new DomainError("Ticket 8 điểm phải được tách nhỏ trước khi đưa vào sprint", 400);
  }
  if (finalPoints !== ticket.points) data.points = finalPoints;

  // ----- PR -----
  let nextPrStatus = ticket.prStatus;
  if (input.prStatus !== undefined) {
    if (input.prStatus !== null && input.prStatus !== "" && !PR_STATUSES.includes(input.prStatus)) {
      throw new DomainError("Trạng thái PR không hợp lệ", 400);
    }
    nextPrStatus = input.prStatus || null;
    data.prStatus = nextPrStatus;
  }
  let nextPrUrl = ticket.prUrl;
  if (input.prUrl !== undefined) {
    nextPrUrl = input.prUrl?.trim() || null;
    data.prUrl = nextPrUrl;
  }
  let nextPrOpenedAt = ticket.prOpenedAt;
  if (input.prOpenedAt !== undefined) {
    nextPrOpenedAt = input.prOpenedAt ? new Date(input.prOpenedAt) : null;
    data.prOpenedAt = nextPrOpenedAt;
  }
  if (nextPrStatus && !nextPrOpenedAt) {
    nextPrOpenedAt = new Date();
    data.prOpenedAt = nextPrOpenedAt;
  }
  if ((nextPrStatus === "APPROVED" || nextPrStatus === "MERGED") && !ticket.prReviewedAt) {
    data.prReviewedAt = new Date();
  }

  // ----- Cổng kiểm tra DONE -----
  if (finalStatus === "DONE") {
    if (!finalAcs.every((ac) => ac.passed)) {
      throw new DomainError("Chưa đạt hết Acceptance Criteria nên chưa thể chuyển DONE", 409);
    }
    if (ticket.requiresPr && nextPrStatus !== "MERGED") {
      throw new DomainError("PR chưa được merge nên chưa thể chuyển DONE", 409);
    }
  }

  if (nextSprintId !== ticket.sprintId) data.sprintId = nextSprintId;
  if (finalStatus !== ticket.status) {
    data.status = finalStatus;
    if (finalStatus === "DONE") data.doneAt = new Date();
    else if (ticket.status === "DONE") data.doneAt = null;
  }

  return prisma.$transaction(async (tx) => {
    if (replacement !== null) {
      const keptIds = new Set(finalAcs.map((ac) => ac.id).filter(Boolean) as string[]);
      const removedIds = ticket.acceptanceCriteria
        .filter((ac) => !keptIds.has(ac.id))
        .map((ac) => ac.id);
      if (removedIds.length > 0) {
        await tx.acceptanceCriterion.deleteMany({ where: { id: { in: removedIds } } });
      }
      for (let index = 0; index < finalAcs.length; index++) {
        const ac = finalAcs[index];
        if (ac.id) {
          const original = ticket.acceptanceCriteria.find((item) => item.id === ac.id);
          if (!original) throw new DomainError("Không tìm thấy tiêu chí nghiệm thu", 404);
          if (
            original.text !== ac.text ||
            original.passed !== ac.passed ||
            original.order !== index
          ) {
            await tx.acceptanceCriterion.update({
              where: { id: ac.id },
              data: { text: ac.text, passed: ac.passed, order: index },
            });
          }
        } else {
          await tx.acceptanceCriterion.create({
            data: { ticketId, text: ac.text, passed: ac.passed, order: index },
          });
        }
      }
    } else {
      if (input.addAc !== undefined && input.addAc !== null) {
        await tx.acceptanceCriterion.create({
          data: {
            ticketId,
            text: input.addAc.trim(),
            passed: false,
            order: ticket.acceptanceCriteria.length,
          },
        });
      }
      if (input.passedAcId) {
        await tx.acceptanceCriterion.update({
          where: { id: input.passedAcId },
          data: { passed: Boolean(input.passed) },
        });
      }
    }

    const updatedTicket =
      Object.keys(data).length === 0
        ? await tx.ticket.findUniqueOrThrow({
            where: { id: ticketId },
            include: { acceptanceCriteria: true },
          })
        : await tx.ticket.update({
            where: { id: ticketId },
            data,
            include: { acceptanceCriteria: true },
          });

    // Đồng bộ người làm sang DailyCommitment đang hoạt động khi đổi assignee của ticket
    if (assigneeChanged && nextAssigneeId) {
      const newMember = await tx.projectMember.findUnique({
        where: {
          projectId_userId: { projectId: ticket.projectId, userId: nextAssigneeId },
        },
      });
      if (newMember && newMember.role !== "PRODUCT_OWNER") {
        const linkedCommitments = await tx.dailyCommitment.findMany({
          where: { ticketId, status: "PLANNED" },
          include: { dailyEntry: { select: { sessionId: true } } },
        });
        for (const commitment of linkedCommitments) {
          if (commitment.ownerId === nextAssigneeId) continue;
          const newEntry = await tx.dailyEntry.upsert({
            where: {
              sessionId_memberId: {
                sessionId: commitment.dailyEntry.sessionId,
                memberId: nextAssigneeId,
              },
            },
            update: {},
            create: {
              sessionId: commitment.dailyEntry.sessionId,
              memberId: nextAssigneeId,
            },
          });
          await tx.dailyCommitment.update({
            where: { id: commitment.id },
            data: {
              ownerId: nextAssigneeId,
              dailyEntryId: newEntry.id,
              acceptanceStatus: "PENDING_ACCEPT",
              acceptedAt: null,
              requestedDueDate: null,
              negotiationNote: null,
            },
          });
        }
      }
    }

    return updatedTicket;
  });
}

/** Xóa ticket (Leader/PO). Dữ liệu Risk/Issue/Commitment liên kết chỉ mất tham chiếu ticket. */
export async function deleteTicket(ticketId: string, actorId: string) {
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) throw new DomainError("Không tìm thấy ticket", 404);
  const membership = await getMembership(actorId, ticket.projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);
  if (membership.role !== "LEADER" && membership.role !== "PRODUCT_OWNER") {
    throw new DomainError("Chỉ Leader hoặc Product Owner được xóa ticket", 403);
  }
  await prisma.ticket.delete({ where: { id: ticketId } });
  return { ok: true };
}

/** Kéo thả thẻ trên Sprint Board: cập nhật trạng thái (kèm AC/PR gate nếu vào DONE) và thứ tự trong cột. */
export async function reorderBoardTickets(input: {
  projectId: string;
  sprintId: string;
  actorId: string;
  ticketId: string;
  targetStatus: string;
  orderedTicketIds: string[];
}) {
  const membership = await getMembership(input.actorId, input.projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);

  if (!(TICKET_STATUSES as readonly string[]).includes(input.targetStatus)) {
    throw new DomainError("Trạng thái cột không hợp lệ", 400);
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id: input.ticketId },
    include: { acceptanceCriteria: true },
  });
  if (!ticket || ticket.projectId !== input.projectId || ticket.sprintId !== input.sprintId) {
    throw new DomainError("Không tìm thấy ticket trong sprint đang chạy", 404);
  }

  if (input.targetStatus === "DONE") {
    if (!ticket.acceptanceCriteria.every((ac) => ac.passed)) {
      throw new DomainError("Chưa đạt hết Acceptance Criteria nên chưa thể chuyển DONE", 409);
    }
    if (ticket.requiresPr && ticket.prStatus !== "MERGED") {
      throw new DomainError("PR chưa được merge nên chưa thể chuyển DONE", 409);
    }
  }

  const uniqueOrderedIds = Array.from(new Set(input.orderedTicketIds));
  if (!uniqueOrderedIds.includes(ticket.id)) {
    uniqueOrderedIds.push(ticket.id);
  }

  return prisma.$transaction(async (tx) => {
    const statusData: { status: string; doneAt?: Date | null } = {
      status: input.targetStatus,
    };
    if (input.targetStatus === "DONE" && ticket.status !== "DONE") {
      statusData.doneAt = new Date();
    } else if (input.targetStatus !== "DONE" && ticket.status === "DONE") {
      statusData.doneAt = null;
    }

    await tx.ticket.update({
      where: { id: ticket.id },
      data: statusData,
    });

    for (let index = 0; index < uniqueOrderedIds.length; index++) {
      await tx.ticket.updateMany({
        where: {
          id: uniqueOrderedIds[index],
          projectId: input.projectId,
          sprintId: input.sprintId,
        },
        data: { order: index },
      });
    }

    return { ok: true, ticketId: ticket.id, status: input.targetStatus };
  });
}
