import { prisma } from "@/lib/prisma";
import { canManageRetro } from "@/lib/domain/rbac";
import { getPreviousSprint } from "@/lib/domain/sprints";
import type { WorkspaceContext } from "@/lib/domain/workspace";

export type RetroCardView = {
  id: string;
  column: string;
  text: string;
  authorName: string;
  authorInitials: string;
  votes: number;
  votedByMe: boolean;
};

export type ActionItemView = {
  id: string;
  title: string;
  ownerName: string;
  verificationMetric: string;
  status: string;
};

export type RetroDoneTicket = {
  id: string;
  code: string;
  title: string;
  acPassed: number;
  acTotal: number;
  assigneeName: string | null;
};

export type RetroData = {
  projectId: string;
  sprintId: string;
  sprintName: string;
  retroId: string;
  cards: RetroCardView[];
  previousActionItems: ActionItemView[];
  currentActionItem: ActionItemView | null;
  doneTickets: RetroDoneTicket[];
  members: { id: string; name: string }[];
  canManage: boolean;
  votesUsed: number;
  maxVotes: number;
};

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export async function getRetroData(ctx: WorkspaceContext): Promise<RetroData> {
  const retro = await prisma.retroSession.upsert({
    where: { sprintId: ctx.sprint.id },
    update: {},
    create: { sprintId: ctx.sprint.id },
  });

  const previous = await getPreviousSprint(ctx.project.id, ctx.sprint.startDate);

  const cards = await prisma.retroCard.findMany({
    where: { retroId: retro.id },
    include: { author: true, votes: { select: { voterId: true } } },
    orderBy: { createdAt: "asc" },
  });
  const previousActionItems = previous
    ? await prisma.retroActionItem.findMany({
        where: { sprintId: previous.id },
        include: { owner: true },
      })
    : [];
  const currentActionItem = await prisma.retroActionItem.findUnique({
    where: { sprintId: ctx.sprint.id },
    include: { owner: true },
  });
  const doneTickets = await prisma.ticket.findMany({
    where: { projectId: ctx.project.id, sprintId: ctx.sprint.id, status: "DONE" },
    include: {
      acceptanceCriteria: true,
      assignee: true,
      assignees: { include: { user: true }, orderBy: { createdAt: "asc" } },
    },
    orderBy: { code: "asc" },
  });
  const members = await prisma.projectMember.findMany({
    where: { projectId: ctx.project.id },
    include: { user: true },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  });
  const canManage = await canManageRetro(ctx.userId, ctx.project.id, ctx.sprint.id);

  const cardViews: RetroCardView[] = cards.map((card) => ({
    id: card.id,
    column: card.column,
    text: card.text,
    authorName: card.author.name,
    authorInitials: initialsOf(card.author.name),
    votes: card.votes.length,
    votedByMe: card.votes.some((vote) => vote.voterId === ctx.userId),
  }));

  const mapActionItem = (item: { id: string; title: string; verificationMetric: string; status: string; owner: { name: string } }): ActionItemView => ({
    id: item.id,
    title: item.title,
    ownerName: item.owner.name,
    verificationMetric: item.verificationMetric,
    status: item.status,
  });

  return {
    projectId: ctx.project.id,
    sprintId: ctx.sprint.id,
    sprintName: ctx.sprint.name,
    retroId: retro.id,
    cards: cardViews,
    previousActionItems: previousActionItems.map(mapActionItem),
    currentActionItem: currentActionItem ? mapActionItem(currentActionItem) : null,
    doneTickets: doneTickets.map((ticket) => ({
      id: ticket.id,
      code: ticket.code,
      title: ticket.title,
      acPassed: ticket.acceptanceCriteria.filter((ac) => ac.passed).length,
      acTotal: ticket.acceptanceCriteria.length,
      assigneeName:
        ticket.assignees.length > 0
          ? ticket.assignees.map((item) => item.user.name).join(", ")
          : ticket.assignee?.name ?? null,
    })),
    members: members.map((member) => ({ id: member.userId, name: member.user.name })),
    canManage,
    votesUsed: cardViews.filter((card) => card.votedByMe).length,
    maxVotes: 3,
  };
}
