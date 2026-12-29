import { prisma } from "@/lib/prisma";
import type { WorkspaceContext } from "@/lib/domain/workspace";
import { addDays, dateLabelVi, parseDate, weekdayLabelVi } from "@/lib/working-time";

export type ScheduleTicket = {
  id: string;
  code: string;
  title: string;
  type: string;
  status: string;
  statusLabel: string;
  statusTone: "amber" | "indigo" | "emerald" | "rose";
  assignees: { id: string; name: string }[];
  acPassed: number;
  acTotal: number;
  targetDueDate: string | null;
};

export type ScheduleDay = {
  date: string;
  dateLabel: string;
  weekday: string;
  isToday: boolean;
  isWeekend: boolean;
  isHoliday: boolean;
  tasks: ScheduleTicket[];
};

export type ScheduleSprint = {
  id: string;
  name: string;
  goal: string;
  startDate: string;
  endDate: string;
  status: string;
  statusLabel: string;
  ticketCount: number;
  doneCount: number;
  isActive: boolean;
};

export type ScheduleData = {
  projectName: string;
  today: string;
  activeSprintName: string;
  sprints: ScheduleSprint[];
  days: ScheduleDay[];
  unscheduled: ScheduleTicket[];
  totalTickets: number;
  doneTickets: number;
};

const STATUS_META: Record<string, { label: string; tone: ScheduleTicket["statusTone"] }> = {
  TODO: { label: "Cần làm", tone: "amber" },
  IN_PROGRESS: { label: "Đang làm", tone: "indigo" },
  IN_REVIEW: { label: "Chờ review", tone: "amber" },
  DONE: { label: "Hoàn tất", tone: "emerald" },
  BACKLOG: { label: "Backlog", tone: "amber" },
};

const SPRINT_STATUS_META: Record<string, string> = {
  PLANNED: "Dự kiến",
  ACTIVE: "Đang chạy",
  COMPLETED: "Đã kết thúc",
};

function daysBetween(startDate: string, endDate: string): string[] {
  const out: string[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= endDate && guard < 120) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
    guard++;
  }
  return out;
}

export async function getScheduleData(ctx: WorkspaceContext): Promise<ScheduleData> {
  const [sprints, tickets] = await Promise.all([
    prisma.sprint.findMany({
      where: { projectId: ctx.project.id },
      include: {
        tickets: { select: { status: true } },
      },
      orderBy: { startDate: "asc" },
    }),
    prisma.ticket.findMany({
      where: { projectId: ctx.project.id, sprintId: ctx.sprint.id },
      include: {
        acceptanceCriteria: { select: { passed: true } },
        assignees: { include: { user: true }, orderBy: { createdAt: "asc" } },
        assignee: true,
      },
      orderBy: [{ targetDueDate: "asc" }, { code: "asc" }],
    }),
  ]);

  const holidays = new Set(ctx.holidays);

  const sprintViews: ScheduleSprint[] = sprints.map((sprint) => ({
    id: sprint.id,
    name: sprint.name,
    goal: sprint.goal,
    startDate: sprint.startDate,
    endDate: sprint.endDate,
    status: sprint.status,
    statusLabel: SPRINT_STATUS_META[sprint.status] ?? sprint.status,
    ticketCount: sprint.tickets.length,
    doneCount: sprint.tickets.filter((ticket) => ticket.status === "DONE").length,
    isActive: sprint.id === ctx.sprint.id,
  }));

  const tasks: ScheduleTicket[] = tickets.map((ticket) => {
    const meta = STATUS_META[ticket.status] ?? { label: ticket.status, tone: "amber" as const };
    const assignees =
      ticket.assignees.length > 0
        ? ticket.assignees.map((item) => ({ id: item.userId, name: item.user.name }))
        : ticket.assignee
          ? [{ id: ticket.assignee.id, name: ticket.assignee.name }]
          : [];
    return {
      id: ticket.id,
      code: ticket.code,
      title: ticket.title,
      type: ticket.type,
      status: ticket.status,
      statusLabel: meta.label,
      statusTone: meta.tone,
      assignees,
      acPassed: ticket.acceptanceCriteria.filter((ac) => ac.passed).length,
      acTotal: ticket.acceptanceCriteria.length,
      targetDueDate: ticket.targetDueDate,
    };
  });

  const tasksByDate = new Map<string, ScheduleTicket[]>();
  const unscheduled: ScheduleTicket[] = [];
  for (const task of tasks) {
    if (!task.targetDueDate) {
      unscheduled.push(task);
      continue;
    }
    const list = tasksByDate.get(task.targetDueDate) ?? [];
    list.push(task);
    tasksByDate.set(task.targetDueDate, list);
  }

  const sprintStart = ctx.sprint.startDate;
  const sprintEnd = ctx.sprint.endDate;
  const dayDates = daysBetween(sprintStart, sprintEnd);
  const dateSet = new Set(dayDates);
  for (const dueDate of tasksByDate.keys()) {
    if (!dateSet.has(dueDate)) {
      dayDates.push(dueDate);
      dateSet.add(dueDate);
    }
  }
  dayDates.sort();

  const days: ScheduleDay[] = dayDates.map((date) => {
    const d = parseDate(date);
    const weekdayNum = d.getDay();
    return {
      date,
      dateLabel: dateLabelVi(date),
      weekday: weekdayLabelVi(date),
      isToday: date === ctx.today,
      isWeekend: weekdayNum === 0 || weekdayNum === 6,
      isHoliday: holidays.has(date),
      tasks: tasksByDate.get(date) ?? [],
    };
  });

  return {
    projectName: ctx.project.name,
    today: ctx.today,
    activeSprintName: ctx.sprint.name,
    sprints: sprintViews,
    days,
    unscheduled,
    totalTickets: tickets.length,
    doneTickets: tickets.filter((ticket) => ticket.status === "DONE").length,
  };
}
