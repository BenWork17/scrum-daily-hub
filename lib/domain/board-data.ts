import { prisma } from "@/lib/prisma";
import { canManageSprintScope } from "@/lib/domain/rbac";
import type { WorkspaceContext } from "@/lib/domain/workspace";
import { pad2, parseDate, scheduleOf, workingMinutesBetween } from "@/lib/working-time";

export type BoardTicket = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  type: string;
  status: string;
  points: number;
  assigneeId: string | null;
  assigneeName: string | null;
  assigneeInitials: string | null;
  targetDueDate: string | null;
  sprintId: string | null;
  order: number;
  prStatus: string | null;
  prUrl: string | null;
  acPassed: number;
  acTotal: number;
  acceptanceCriteria: { id: string; text: string; passed: boolean }[];
  prLabel: string | null;
  prTone: "indigo" | "emerald";
  prOverdue: boolean;
};

export type BoardColumn = {
  key: string;
  label: string;
  dotColor: string;
  tickets: BoardTicket[];
};

export type BoardData = {
  projectId: string;
  sprintId: string;
  sprintName: string;
  rangeLabel: string;
  totalPoints: number;
  donePoints: number;
  openTickets: number;
  overduePr: number;
  canAssignSprint: boolean;
  currentUserId: string;
  members: { id: string; name: string }[];
  columns: BoardColumn[];
};

const COLUMN_DEFS: Array<{ key: string; label: string; dotColor: string }> = [
  { key: "TODO", label: "Cần làm", dotColor: "#94a3b8" },
  { key: "IN_PROGRESS", label: "Đang làm", dotColor: "#6366f1" },
  { key: "IN_REVIEW", label: "Chờ review", dotColor: "#f59e0b" },
  { key: "DONE", label: "Hoàn tất", dotColor: "#10b981" },
];

function initialsOf(name: string | undefined | null): string | null {
  if (!name) return null;
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function rangeLabel(startDate: string, endDate: string): string {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  return `${pad2(start.getDate())}/${pad2(start.getMonth() + 1)} – ${pad2(end.getDate())}/${pad2(end.getMonth() + 1)}`;
}

export async function getBoardData(ctx: WorkspaceContext): Promise<BoardData> {
  const now = new Date();
  const holidays = new Set(ctx.holidays);
  const schedule = scheduleOf(ctx.project);

  const [tickets, members, canAssignSprint] = await Promise.all([
    prisma.ticket.findMany({
      where: {
        projectId: ctx.project.id,
        sprintId: ctx.sprint.id,
        status: { in: ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"] },
      },
      include: {
        acceptanceCriteria: { orderBy: { order: "asc" } },
        assignee: true,
      },
      orderBy: [{ order: "asc" }, { code: "asc" }],
    }),
    prisma.projectMember.findMany({
      where: { projectId: ctx.project.id },
      include: { user: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    canManageSprintScope(ctx.userId, ctx.project.id),
  ]);

  let overduePr = 0;
  const views: Record<string, BoardTicket[]> = { TODO: [], IN_PROGRESS: [], IN_REVIEW: [], DONE: [] };

  for (const ticket of tickets) {
    const acPassed = ticket.acceptanceCriteria.filter((ac) => ac.passed).length;
    const acTotal = ticket.acceptanceCriteria.length;

    const numberMatch = ticket.prUrl ? /\/pull\/(\d+)/.exec(ticket.prUrl) : null;
    const prOverdue =
      Boolean(ticket.prStatus) &&
      ticket.prStatus !== "MERGED" &&
      Boolean(ticket.prOpenedAt) &&
      workingMinutesBetween(ticket.prOpenedAt as Date, now, holidays, schedule) > 240;

    let prLabel: string | null = null;
    let prTone: BoardTicket["prTone"] = "indigo";
    if (ticket.prStatus === "MERGED") {
      prLabel = "Đã merge";
      prTone = "emerald";
    } else if (ticket.prStatus) {
      prLabel = numberMatch ? `PR #${numberMatch[1]}` : "PR";
      prTone = "indigo";
    }
    if (prOverdue) overduePr++;

    const view: BoardTicket = {
      id: ticket.id,
      code: ticket.code,
      title: ticket.title,
      description: ticket.description,
      type: ticket.type,
      status: ticket.status,
      points: ticket.points,
      assigneeId: ticket.assigneeId,
      assigneeName: ticket.assignee?.name ?? null,
      assigneeInitials: initialsOf(ticket.assignee?.name),
      targetDueDate: ticket.targetDueDate,
      sprintId: ticket.sprintId,
      order: ticket.order,
      prStatus: ticket.prStatus,
      prUrl: ticket.prUrl,
      acPassed,
      acTotal,
      acceptanceCriteria: ticket.acceptanceCriteria.map((ac) => ({
        id: ac.id,
        text: ac.text,
        passed: ac.passed,
      })),
      prLabel,
      prTone,
      prOverdue,
    };
    if (views[ticket.status]) views[ticket.status].push(view);
  }

  const totalPoints = tickets.reduce((sum, ticket) => sum + ticket.points, 0);
  const donePoints = tickets
    .filter((ticket) => ticket.status === "DONE")
    .reduce((sum, ticket) => sum + ticket.points, 0);

  return {
    projectId: ctx.project.id,
    sprintId: ctx.sprint.id,
    sprintName: ctx.sprint.name,
    rangeLabel: rangeLabel(ctx.sprint.startDate, ctx.sprint.endDate),
    totalPoints,
    donePoints,
    openTickets: tickets.filter((ticket) => ticket.status !== "DONE").length,
    overduePr,
    canAssignSprint,
    currentUserId: ctx.userId,
    members: members.map((m) => ({ id: m.userId, name: m.user.name })),
    columns: COLUMN_DEFS.map((def) => ({
      ...def,
      tickets: views[def.key] ?? [],
    })),
  };
}
