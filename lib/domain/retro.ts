import { prisma } from "@/lib/prisma";
import { canManageRetro, getMembership } from "@/lib/domain/rbac";
import { DomainError } from "@/lib/domain/errors";
import { getNextSprint } from "@/lib/domain/sprints";
import { nextTicketCode } from "@/lib/domain/tickets";

const COLUMNS = ["KEEP", "DROP", "TRY"];
const MAX_VOTES_PER_USER = 3;

export async function addRetroCard(input: {
  retroId: string;
  actorId: string;
  column?: string | null;
  text?: string | null;
}) {
  const retro = await prisma.retroSession.findUnique({
    where: { id: input.retroId },
    include: { sprint: true },
  });
  if (!retro) throw new DomainError("Không tìm thấy phiên Retro", 404);
  const membership = await getMembership(input.actorId, retro.sprint.projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);
  const text = (input.text ?? "").trim();
  if (!text) throw new DomainError("Nội dung thẻ không được rỗng", 400);
  if (!input.column || !COLUMNS.includes(input.column)) throw new DomainError("Cột Retro không hợp lệ", 400);

  return prisma.retroCard.create({
    data: { retroId: retro.id, column: input.column, text, authorId: input.actorId },
    include: { author: true },
  });
}

export async function toggleRetroVote(cardId: string, voterId: string) {
  const card = await prisma.retroCard.findUnique({
    where: { id: cardId },
    include: { retro: { include: { sprint: true } } },
  });
  if (!card) throw new DomainError("Không tìm thấy thẻ Retro", 404);
  const membership = await getMembership(voterId, card.retro.sprint.projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);

  const existing = await prisma.retroVote.findUnique({
    where: { cardId_voterId: { cardId, voterId } },
  });
  if (existing) {
    await prisma.retroVote.delete({ where: { id: existing.id } });
    return { voted: false };
  }

  const used = await prisma.retroVote.count({
    where: { voterId, card: { retroId: card.retroId } },
  });
  if (used >= MAX_VOTES_PER_USER) {
    throw new DomainError(`Mỗi thành viên chỉ có tối đa ${MAX_VOTES_PER_USER} phiếu`, 409);
  }
  await prisma.retroVote.create({ data: { cardId, voterId } });
  return { voted: true };
}

/** FR-22: chốt đúng 1 Action Item có người phụ trách và tiêu chí kiểm chứng; đưa thẻ cải tiến sang sprint kế tiếp. */
export async function finalizeActionItem(input: {
  sprintId: string;
  actorId: string;
  title?: string | null;
  ownerId?: string | null;
  verificationMetric?: string | null;
}) {
  const sprint = await prisma.sprint.findUnique({ where: { id: input.sprintId } });
  if (!sprint) throw new DomainError("Không tìm thấy sprint", 404);
  const membership = await getMembership(input.actorId, sprint.projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);
  const canManage = await canManageRetro(input.actorId, sprint.projectId, sprint.id);
  if (!canManage) throw new DomainError("Chỉ Scrum Master/Leader/PO được chốt Action Item", 403);

  const title = (input.title ?? "").trim();
  const verificationMetric = (input.verificationMetric ?? "").trim();
  if (!title) throw new DomainError("Cần nhập nội dung hành động", 400);
  if (!input.ownerId) throw new DomainError("Cần chọn người phụ trách", 400);
  if (!verificationMetric) throw new DomainError("Cần nhập tiêu chí kiểm tra Có/Không", 400);

  const owner = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: sprint.projectId, userId: input.ownerId } },
  });
  if (!owner) throw new DomainError("Người phụ trách không thuộc dự án", 400);

  const existing = await prisma.retroActionItem.findUnique({ where: { sprintId: sprint.id } });
  if (existing) throw new DomainError("Sprint này đã chốt Action Item", 409);

  return prisma.$transaction(async (tx) => {
    const actionItem = await tx.retroActionItem.create({
      data: {
        sprintId: sprint.id,
        title,
        ownerId: input.ownerId as string,
        verificationMetric,
      },
      include: { owner: true },
    });

    let improvementTicket = null;
    const nextSprint = await getNextSprint(sprint.projectId, sprint.startDate);
    if (nextSprint && nextSprint.status !== "COMPLETED") {
      const code = await nextTicketCode(sprint.projectId);
      improvementTicket = await tx.ticket.create({
        data: {
          projectId: sprint.projectId,
          sprintId: nextSprint.id,
          code,
          title: `[Cải tiến] ${title}`,
          description: `Action Item từ Retro ${sprint.name}. Tiêu chí kiểm chứng: ${verificationMetric}`,
          type: "IMPROVEMENT",
          status: "TODO",
          assigneeId: input.ownerId as string,
          assignees: { create: [{ userId: input.ownerId as string }] },
          requiresPr: false,
          acceptanceCriteria: {
            create: [{ text: verificationMetric, order: 0 }],
          },
        },
      });
    }

    return { actionItem, improvementTicket };
  });
}
