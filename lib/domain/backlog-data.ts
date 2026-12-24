import { prisma } from "@/lib/prisma";
import { isProductOwner } from "@/lib/domain/rbac";
import { getPreviousSprint } from "@/lib/domain/sprints";
import type { WorkspaceContext } from "@/lib/domain/workspace";
import { pad2, parseDate } from "@/lib/working-time";

export type BacklogRow = {
  id: string;
  code: string;
  title: string;
  points: number;
  acPassed: number;
  acTotal: number;
  statusLabel: string;
  statusTone: "emerald" | "amber";
};

export type BacklogData = {
  projectId: string;
  projectName: string;
  sprintId: string;
  sprintName: string;
  sprintGoal: string;
  sprintRangeLabel: string;
  committedPoints: number;
  donePoints: number;
  daysLeft: number;
  velocityHint: number | null;
  rows: BacklogRow[];
  members: { id: string; name: string }[];
  currentUserId: string;
  canAssignSprint: boolean;
};

function rangeLabel(startDate: string, endDate: string): string {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  return `${pad2(start.getDate())}/${pad2(start.getMonth() + 1)} – ${pad2(end.getDate())}/${pad2(end.getMonth() + 1)}`;
}

export async function getBacklogData(ctx: WorkspaceContext): Promise<BacklogData> {
  const previous = await getPreviousSprint(ctx.project.id, ctx.sprint.startDate);

  const [backlog, sprintTickets, members, canAssignSprint] = await Promise.all([
    prisma.ticket.findMany({
      where: { projectId: ctx.project.id, sprintId: null, status: "BACKLOG" },
      include: { acceptanceCriteria: true },
      orderBy: { code: "asc" },
    }),
    prisma.ticket.findMany({
      where: { projectId: ctx.project.id, sprintId: ctx.sprint.id },
      select: { points: true, status: true },
    }),
    prisma.projectMember.findMany({
      where: { projectId: ctx.project.id },
      include: { user: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    isProductOwner(ctx.userId, ctx.project.id),
  ]);

  let velocityHint: number | null = null;
  if (previous) {
    const done = await prisma.ticket.aggregate({
      where: { projectId: ctx.project.id, sprintId: previous.id, status: "DONE" },
      _sum: { points: true },
    });
    velocityHint = done._sum.points ?? 0;
  }

  const committedPoints = sprintTickets.reduce((sum, ticket) => sum + ticket.points, 0);
  const donePoints = sprintTickets
    .filter((ticket) => ticket.status === "DONE")
    .reduce((sum, ticket) => sum + ticket.points, 0);
  const daysLeft = Math.max(
    0,
    Math.floor((parseDate(ctx.sprint.endDate).getTime() - parseDate(ctx.today).getTime()) / 86400000),
  );

  return {
    projectId: ctx.project.id,
    projectName: ctx.project.name,
    sprintId: ctx.sprint.id,
    sprintName: ctx.sprint.name,
    sprintGoal: ctx.sprint.goal,
    sprintRangeLabel: rangeLabel(ctx.sprint.startDate, ctx.sprint.endDate),
    committedPoints,
    donePoints,
    daysLeft,
    velocityHint,
    rows: backlog.map((ticket) => {
      const acPassed = ticket.acceptanceCriteria.filter((ac) => ac.passed).length;
      const acTotal = ticket.acceptanceCriteria.length;
      let statusLabel = "Sẵn sàng";
      let statusTone: BacklogRow["statusTone"] = "emerald";
      if (acTotal === 0) {
        statusLabel = "Thiếu AC";
        statusTone = "amber";
      } else if (ticket.points >= 5) {
        statusLabel = "Nên tách nhỏ";
        statusTone = "amber";
      }
      return {
        id: ticket.id,
        code: ticket.code,
        title: ticket.title,
        points: ticket.points,
        acPassed,
        acTotal,
        statusLabel,
        statusTone,
      };
    }),
    members: members.map((member) => ({ id: member.userId, name: member.user.name })),
    currentUserId: ctx.userId,
    canAssignSprint,
  };
}
