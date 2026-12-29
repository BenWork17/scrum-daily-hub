import { prisma } from "@/lib/prisma";
import { canManageDaily, getMembership } from "@/lib/domain/rbac";
import { DomainError } from "@/lib/domain/errors";
import { formatDate, nextWorkingDay, parseDate } from "@/lib/working-time";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const SEVERITIES = ["MINOR", "MAJOR", "BLOCKER"] as const;
const MANUAL_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;

function normalizeSeverity(value?: string | null): string {
  return value && (SEVERITIES as readonly string[]).includes(value) ? value : "MAJOR";
}

async function assertProjectMember(userId: string, projectId: string) {
  const membership = await getMembership(userId, projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);
  return membership;
}

async function assertProjectUser(projectId: string, userId: string, label: string) {
  const row = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
  });
  if (!row) throw new DomainError(`${label} không thuộc dự án`, 400);
}

/** FR-16: đánh dấu rủi ro đã xảy ra, sinh Issue kế thừa ngữ cảnh. Không có đường lùi Issue -> Risk. */
export async function materializeRisk(input: {
  riskId: string;
  actorId: string;
  severity?: string | null;
  helperId?: string | null;
  actionPlan?: string | null;
}) {
  const risk = await prisma.risk.findUnique({ where: { id: input.riskId } });
  if (!risk) throw new DomainError("Không tìm thấy rủi ro", 404);
  await assertProjectMember(input.actorId, risk.projectId);
  if (risk.status !== "OPEN") throw new DomainError("Rủi ro này đã được chuyển thành vấn đề hoặc đã đóng", 409);

  const actionPlan = (input.actionPlan ?? "").trim();
  if (!actionPlan) throw new DomainError("Cần nhập hành động khắc phục", 400);
  if (input.helperId) await assertProjectUser(risk.projectId, input.helperId, "Người hỗ trợ");

  const severity = normalizeSeverity(input.severity);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.risk.updateMany({
      where: { id: risk.id, status: "OPEN" },
      data: { status: "MATERIALIZED" },
    });
    if (updated.count === 0) throw new DomainError("Rủi ro này đã được chuyển thành vấn đề hoặc đã đóng", 409);

    const issue = await tx.issue.create({
      data: {
        projectId: risk.projectId,
        sprintId: risk.sprintId,
        ownerId: risk.ownerId,
        helperId: input.helperId ?? null,
        ticketId: risk.ticketId,
        sourceRiskId: risk.id,
        originType: "ESCALATED_FROM_RISK",
        wasAnticipated: true,
        severity,
        status: "OPEN",
        title: risk.title,
        actionPlan,
        occurredAt: new Date(),
      },
    });
    await tx.issueEvent.create({
      data: {
        issueId: issue.id,
        eventType: "MATERIALIZED_FROM_RISK",
        note: `Rủi ro đã xảy ra thực tế. Hành động khắc phục: ${actionPlan}`,
        actorId: input.actorId,
      },
    });
    return issue;
  });
}

/** Tạo Issue đột xuất (không qua cột Rủi ro). */
export async function createUnplannedIssue(input: {
  projectId: string;
  sprintId?: string | null;
  actorId: string;
  ownerId?: string | null;
  ticketId?: string | null;
  title?: string | null;
  severity?: string | null;
  helperId?: string | null;
  actionPlan?: string | null;
  rootCause?: string | null;
}) {
  await assertProjectMember(input.actorId, input.projectId);
  const title = (input.title ?? "").trim();
  if (!title) throw new DomainError("Cần nhập mô tả vấn đề", 400);

  const ownerId = input.ownerId || input.actorId;
  await assertProjectUser(input.projectId, ownerId, "Người gặp vấn đề");
  if (input.helperId) await assertProjectUser(input.projectId, input.helperId, "Người hỗ trợ");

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

  let linkedTicketId: string | null = input.ticketId || null;
  if (linkedTicketId) {
    const ticket = await prisma.ticket.findFirst({
      where: { id: linkedTicketId, projectId: input.projectId },
      select: { id: true },
    });
    if (!ticket) throw new DomainError("Task / Ticket liên kết không thuộc dự án", 400);
  }

  const issue = await prisma.issue.create({
    data: {
      projectId: input.projectId,
      sprintId,
      ownerId,
      helperId: input.helperId || null,
      ticketId: linkedTicketId,
      originType: "UNPLANNED_ISSUE",
      wasAnticipated: false,
      severity: normalizeSeverity(input.severity),
      status: "OPEN",
      title,
      rootCause: input.rootCause?.trim() || null,
      actionPlan: input.actionPlan?.trim() || null,
      occurredAt: new Date(),
    },
  });
  await prisma.issueEvent.create({
    data: {
      issueId: issue.id,
      eventType: "UNPLANNED_ISSUE_CREATED",
      note: "Vấn đề phát sinh ngoài danh sách rủi ro đã khai báo.",
      actorId: input.actorId,
    },
  });
  return issue;
}

/** Cập nhật Issue: nguyên nhân gốc, hành động, người hỗ trợ, mức, trạng thái xử lý thủ công. */
export async function updateIssue(
  issueId: string,
  actorId: string,
  data: {
    rootCause?: string | null;
    actionPlan?: string | null;
    helperId?: string | null;
    severity?: string | null;
    status?: string | null;
  },
) {
  const issue = await prisma.issue.findUnique({ where: { id: issueId } });
  if (!issue) throw new DomainError("Không tìm thấy vấn đề", 404);
  await assertProjectMember(actorId, issue.projectId);

  const manager = await canManageDaily(actorId, issue.projectId, issue.sprintId);
  if (actorId !== issue.ownerId && actorId !== issue.helperId && !manager) {
    throw new DomainError("Chỉ người phụ trách hoặc Scrum Master/Leader được cập nhật vấn đề", 403);
  }

  const update: Record<string, unknown> = {};
  const notes: string[] = [];

  if (data.rootCause !== undefined) {
    const value = (data.rootCause ?? "").trim();
    if (!value && issue.originType.startsWith("AUTO_OVERDUE")) {
      throw new DomainError("Issue quá hạn bắt buộc phải có nguyên nhân gốc", 400);
    }
    update.rootCause = value || null;
    notes.push("Bổ sung nguyên nhân gốc");
  }
  if (data.actionPlan !== undefined) {
    update.actionPlan = (data.actionPlan ?? "").trim() || null;
    notes.push("Cập nhật hành động khắc phục");
  }
  if (data.helperId !== undefined) {
    if (data.helperId) await assertProjectUser(issue.projectId, data.helperId, "Người hỗ trợ");
    update.helperId = data.helperId || null;
    notes.push("Cập nhật người hỗ trợ");
  }
  if (data.severity !== undefined) {
    update.severity = normalizeSeverity(data.severity);
    notes.push("Cập nhật mức độ");
  }
  if (data.status !== undefined && data.status !== null) {
    const nextStatus = data.status;
    if (!(MANUAL_STATUSES as readonly string[]).includes(nextStatus)) {
      throw new DomainError("Trạng thái không hợp lệ", 400);
    }
    update.status = nextStatus;
    update.resolvedAt = nextStatus === "RESOLVED" || nextStatus === "CLOSED" ? new Date() : null;
    notes.push(`Chuyển trạng thái sang ${nextStatus}`);
  }

  if (Object.keys(update).length === 0) return issue;

  const resolving = data.status === "RESOLVED" || data.status === "CLOSED";

  return prisma.$transaction(async (tx) => {
    const updated = await tx.issue.update({ where: { id: issueId }, data: update });
    if (notes.length > 0) {
      await tx.issueEvent.create({
        data: { issueId, eventType: "ISSUE_UPDATED", note: notes.join("; "), actorId },
      });
    }

    // Khi đánh dấu đã xử lý Issue quá hạn: đưa công việc nguồn về trạng thái hoàn thành (cột "Đã xong")
    if (resolving && issue.originType.startsWith("AUTO_OVERDUE")) {
      const now = new Date();
      let ticketIdToComplete: string | null = issue.sourceTicketId ?? issue.ticketId ?? null;

      if (issue.sourceCommitmentId) {
        const commitment = await tx.dailyCommitment.findUnique({
          where: { id: issue.sourceCommitmentId },
          select: { id: true, ticketId: true, acceptedAt: true },
        });
        if (commitment) {
          await tx.dailyCommitment.update({
            where: { id: commitment.id },
            data: {
              status: "COMPLETED",
              completedAt: now,
              acceptanceStatus: "ACCEPTED",
              acceptedAt: commitment.acceptedAt ?? now,
              requestedDueDate: null,
              negotiationNote: null,
            },
          });
          if (!ticketIdToComplete && commitment.ticketId) {
            ticketIdToComplete = commitment.ticketId;
          }
        }
      }

      if (ticketIdToComplete) {
        const sourceTicket = await tx.ticket.findUnique({
          where: { id: ticketIdToComplete },
          include: { acceptanceCriteria: true },
        });
        if (
          sourceTicket &&
          sourceTicket.status !== "DONE" &&
          !sourceTicket.requiresPr &&
          sourceTicket.acceptanceCriteria.every((ac) => ac.passed)
        ) {
          await tx.ticket.update({
            where: { id: sourceTicket.id },
            data: { status: "DONE", doneAt: now },
          });
        }
      }
    }

    return updated;
  });
}

/**
 * Cập nhật cam kết:
 * - action="ACCEPT": Dev xác nhận nhận việc Lead giao (PENDING_ACCEPT -> ACCEPTED).
 * - action="UNACCEPT": Hoàn tác nhận việc khi bấm nhầm, đưa cam kết về lại PENDING_ACCEPT (chưa hoàn thành).
 * - action="APPROVE_EXTENSION": Lead/PO/SM duyệt gia hạn theo ngày Dev xin (hoặc ngày Lead chốt) & đồng bộ Ticket.targetDueDate.
 * - action="REJECT_EXTENSION": Lead/PO/SM giữ hạn cũ (hoặc đặt hạn mới) và gửi lại cho Dev xác nhận.
 * - status/title/dueDate: cập nhật thông thường.
 */
export async function updateCommitment(
  commitmentId: string,
  actorId: string,
  input: {
    action?: "ACCEPT" | "UNACCEPT" | "APPROVE_EXTENSION" | "REJECT_EXTENSION" | null;
    status?: string | null;
    title?: string | null;
    dueDate?: string | null;
  },
) {
  const commitment = await prisma.dailyCommitment.findUnique({
    where: { id: commitmentId },
    include: {
      dailyEntry: {
        include: {
          session: {
            include: { sprint: { include: { project: { include: { holidays: true } } } } },
          },
        },
      },
    },
  });
  if (!commitment) throw new DomainError("Không tìm thấy cam kết", 404);

  const project = commitment.dailyEntry.session.sprint.project;
  const projectId = project.id;
  const sprintId = commitment.dailyEntry.session.sprint.id;
  await assertProjectMember(actorId, projectId);

  const manager = await canManageDaily(actorId, projectId, sprintId);
  if (actorId !== commitment.ownerId && !manager) {
    throw new DomainError("Chỉ chủ cam kết hoặc Scrum Master/Leader được cập nhật", 403);
  }
  if (commitment.status === "MISSED_CARRIED_OVER") {
    throw new DomainError("Cam kết đã quá hạn và chuyển thành vấn đề, không thể đổi trạng thái", 409);
  }

  const validateDueDate = (raw?: string | null): string | null => {
    const val = (raw ?? "").trim();
    if (!val) return null;
    if (!DATE_RE.test(val) || formatDate(parseDate(val)) !== val) {
      throw new DomainError("Hạn hoàn thành không hợp lệ (YYYY-MM-DD)", 400);
    }
    if (val < commitment.workDate) {
      throw new DomainError("Hạn hoàn thành không được trước ngày giao việc", 400);
    }
    return val;
  };

  if (input.action === "ACCEPT") {
    if (actorId !== commitment.ownerId) {
      throw new DomainError("Chỉ người được giao việc mới được bấm xác nhận nhận việc", 403);
    }
    return prisma.dailyCommitment.update({
      where: { id: commitmentId },
      data: {
        acceptanceStatus: "ACCEPTED",
        acceptedAt: new Date(),
        requestedDueDate: null,
        negotiationNote: null,
      },
    });
  }

  if (input.action === "UNACCEPT") {
    if (commitment.status !== "PLANNED") {
      throw new DomainError("Chỉ hoàn tác nhận việc khi cam kết chưa hoàn thành", 409);
    }
    return prisma.dailyCommitment.update({
      where: { id: commitmentId },
      data: {
        acceptanceStatus: "PENDING_ACCEPT",
        acceptedAt: null,
        requestedDueDate: null,
        negotiationNote: null,
      },
    });
  }

  if (input.action === "APPROVE_EXTENSION") {
    if (!manager) {
      throw new DomainError("Chỉ Leader, Product Owner hoặc Scrum Master được duyệt gia hạn", 403);
    }
    const holidays = new Set(project.holidays.map((h) => h.date));
    const currentDue = commitment.dueDate ?? commitment.workDate;
    const nextDue =
      validateDueDate(input.dueDate) ??
      commitment.requestedDueDate ??
      nextWorkingDay(currentDue, holidays);

    return prisma.$transaction(async (tx) => {
      const updated = await tx.dailyCommitment.update({
        where: { id: commitmentId },
        data: {
          dueDate: nextDue,
          acceptanceStatus: "ACCEPTED",
          acceptedAt: commitment.acceptedAt ?? new Date(),
          requestedDueDate: null,
          negotiationNote: null,
        },
      });
      if (commitment.ticketId) {
        const linkedTicket = await tx.ticket.findUnique({
          where: { id: commitment.ticketId },
          select: { id: true, targetDueDate: true },
        });
        if (linkedTicket && (!linkedTicket.targetDueDate || linkedTicket.targetDueDate < nextDue)) {
          await tx.ticket.update({
            where: { id: linkedTicket.id },
            data: { targetDueDate: nextDue },
          });
        }
      }
      return updated;
    });
  }

  if (input.action === "REJECT_EXTENSION") {
    if (!manager) {
      throw new DomainError("Chỉ Leader, Product Owner hoặc Scrum Master được chốt lại hạn", 403);
    }
    const customDue = validateDueDate(input.dueDate);
    return prisma.dailyCommitment.update({
      where: { id: commitmentId },
      data: {
        ...(customDue ? { dueDate: customDue } : {}),
        acceptanceStatus: "PENDING_ACCEPT",
        requestedDueDate: null,
        negotiationNote: null,
      },
    });
  }

  const data: Record<string, unknown> = {};
  if (input.status !== undefined) {
    if (input.status !== "PLANNED" && input.status !== "COMPLETED" && input.status !== "OPEN") {
      throw new DomainError("Trạng thái cam kết không hợp lệ", 400);
    }
    if (input.status === "OPEN") {
      throw new DomainError("Trạng thái không hợp lệ", 400);
    }
    if (input.status === "COMPLETED" && commitment.acceptanceStatus !== "ACCEPTED") {
      throw new DomainError("Cần Dev xác nhận nhận việc trước khi đánh dấu hoàn thành", 409);
    }
    data.status = input.status;
    data.completedAt = input.status === "COMPLETED" ? new Date() : null;
    if (input.status === "COMPLETED") {
      data.acceptanceStatus = "ACCEPTED";
      data.acceptedAt = commitment.acceptedAt ?? new Date();
      data.requestedDueDate = null;
      data.negotiationNote = null;
    }
  }
  if (input.title !== undefined) {
    const value = (input.title ?? "").trim();
    if (!value) throw new DomainError("Nội dung cam kết không được rỗng", 400);
    data.title = value;
  }
  if (input.dueDate !== undefined) {
    if (!manager) {
      throw new DomainError("Chỉ Leader/PO/SM được sửa hạn hoàn thành trực tiếp", 403);
    }
    data.dueDate = validateDueDate(input.dueDate) ?? commitment.workDate;
  }

  if (Object.keys(data).length === 0) return commitment;
  return prisma.dailyCommitment.update({ where: { id: commitmentId }, data });
}
