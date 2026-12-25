import { prisma } from "@/lib/prisma";
import { canManageSprintScope, getMembership } from "@/lib/domain/rbac";
import { getPreviousSprint } from "@/lib/domain/sprints";
import type { WorkspaceContext } from "@/lib/domain/workspace";
import { pad2, parseDate } from "@/lib/working-time";

export type BacklogTicket = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  type: string;
  status: string;
  points: number;
  assigneeId: string | null;
  assigneeName: string | null;
  targetDueDate: string | null;
  sprintId: string | null;
  prStatus: string | null;
  prUrl: string | null;
  acPassed: number;
  acTotal: number;
  acceptanceCriteria: { id: string; text: string; passed: boolean }[];
  statusLabel: string;
  statusTone: "emerald" | "amber" | "indigo";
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
  rows: BacklogTicket[];
  sprintRows: BacklogTicket[];
  members: { id: string; name: string }[];
  currentUserId: string;
  canAssignSprint: boolean;
  canManageTickets: boolean;
};

const SPRINT_STATUS_LABELS: Record<string, { label: string; tone: BacklogTicket["statusTone"] }> = {
  TODO: { label: "Cần làm", tone: "amber" },
  IN_PROGRESS: { label: "Đang làm", tone: "indigo" },
  IN_REVIEW: { label: "Chờ review", tone: "amber" },
  DONE: { label: "Hoàn tất", tone: "emerald" },
  BACKLOG: { label: "Backlog", tone: "amber" },
};

function rangeLabel(startDate: string, endDate: string): string {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  return `${pad2(start.getDate())}/${pad2(start.getMonth() + 1)} – ${pad2(end.getDate())}/${pad2(end.getMonth() + 1)}`;
}

export async function getBacklogData(ctx: WorkspaceContext): Promise<BacklogData> {
  const previous = await getPreviousSprint(ctx.project.id, ctx.sprint.startDate);
  const membership = await getMembership(ctx.userId, ctx.project.id);

  const [backlog, sprintTickets, members, canAssignSprint] = await Promise.all([
    prisma.ticket.findMany({
      where: { projectId: ctx.project.id, sprintId: null, status: "BACKLOG" },
      include: { acceptanceCriteria: { orderBy: { order: "asc" } }, assignee: true },
      orderBy: { code: "asc" },
    }),
    prisma.ticket.findMany({
      where: {
        projectId: ctx.project.id,
        sprintId: ctx.sprint.id,
        status: { in: ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"] },
      },
      include: { acceptanceCriteria: { orderBy: { order: "asc" } }, assignee: true },
      orderBy: { code: "asc" },
    }),
    prisma.projectMember.findMany({
      where: { projectId: ctx.project.id },
      include: { user: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    canManageSprintScope(ctx.userId, ctx.project.id),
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

  type TicketRow = (typeof backlog)[number];

  function mapRow(ticket: TicketRow, isBacklog: boolean): BacklogTicket {
    const acPassed = ticket.acceptanceCriteria.filter((ac) => ac.passed).length;
    const acTotal = ticket.acceptanceCriteria.length;
    let statusLabel = "Sẵn sàng";
    let statusTone: BacklogTicket["statusTone"] = "emerald";
    if (isBacklog) {
      if (acTotal === 0) {
        statusLabel = "Thiếu AC";
        statusTone = "amber";
      } else if (ticket.points >= 5) {
        statusLabel = "Nên tách nhỏ";
        statusTone = "amber";
      }
    } else {
      const meta = SPRINT_STATUS_LABELS[ticket.status] ?? { label: ticket.status, tone: "amber" as const };
      statusLabel = meta.label;
      statusTone = meta.tone;
    }
    return {
      id: ticket.id,
      code: ticket.code,
      title: ticket.title,
      description: ticket.description,
      type: ticket.type,
      status: ticket.status,
      points: ticket.points,
      assigneeId: ticket.assigneeId,
      assigneeName: ticket.assignee?.name ?? null,
      targetDueDate: ticket.targetDueDate,
      sprintId: ticket.sprintId,
      prStatus: ticket.prStatus,
      prUrl: ticket.prUrl,
      acPassed,
      acTotal,
      acceptanceCriteria: ticket.acceptanceCriteria.map((ac) => ({
        id: ac.id,
        text: ac.text,
        passed: ac.passed,
      })),
      statusLabel,
      statusTone,
    };
  }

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
    rows: backlog.map((ticket) => mapRow(ticket, true)),
    sprintRows: sprintTickets.map((ticket) => mapRow(ticket, false)),
    members: members.map((member) => ({ id: member.userId, name: member.user.name })),
    currentUserId: ctx.userId,
    canAssignSprint,
    canManageTickets:
      membership?.role === "LEADER" || membership?.role === "PRODUCT_OWNER",
  };
}
