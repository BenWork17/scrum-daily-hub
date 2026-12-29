import { prisma } from "@/lib/prisma";
import {
  canManageDaily,
  canManageSprintScope,
  SPRINT_ROLE_QA,
  SPRINT_ROLE_SM,
} from "@/lib/domain/rbac";
import { runDayRollover } from "@/lib/domain/rollover";
import { roleLabelFor, type WorkspaceContext } from "@/lib/domain/workspace";
import {
  currentWorkDate,
  dateLabelVi,
  formatTimeInAppTz,
  minutesToLabel,
  nextWorkingDay,
  previousWorkingDay,
  scheduleOf,
  startOfDateInAppTz,
  workingMinutesBetween,
  type WorkSchedule,
} from "@/lib/working-time";
import { getActiveSprint } from "@/lib/domain/sprints";
import { createDailyShareToken, isValidDateParam } from "@/lib/domain/daily-share";

export type ChipTone = "rose" | "amber" | "emerald" | "indigo" | "neutral";
export type DailyChip = { label: string; tone: ChipTone };

export type DailyRisk = {
  id: string;
  title: string;
  mitigationPlan: string;
  levelLabel: string;
  ticketCode: string | null;
  commitmentTitle: string | null;
  canClose: boolean;
};

export type DailyIssue = {
  id: string;
  title: string;
  originType: string;
  severity: string;
  ticketCode: string | null;
  chips: DailyChip[];
  helperName: string | null;
  rootCause: string | null;
  needsRootCause: boolean;
  canEditRootCause: boolean;
  canResolve: boolean;
  actionPlan: string | null;
};

export type DailyCommitment = {
  id: string;
  ticketId: string | null;
  title: string;
  code: string | null;
  workDate: string;
  dueDate: string;
  isMultiDay: boolean;
  suggestedExtensionDate: string;
  status: string;
  acceptanceStatus: "PENDING_ACCEPT" | "ACCEPTED" | "NEGOTIATING";
  requestedDueDate: string | null;
  negotiationNote: string | null;
  canAccept: boolean;
  canRevertAccept: boolean;
  canReviewExtension: boolean;
  canToggle: boolean;
  canDelete: boolean;
};

export type DailyDoneItem = {
  key: string;
  title: string;
  code: string | null;
};

export type DailyMember = {
  id: string;
  name: string;
  initials: string;
  roleLabel: string;
  roleTone: "leader" | "sm" | "qa" | "dev";
  checkedInLabel: string | null;
  done: DailyDoneItem[];
  commitments: DailyCommitment[];
  risks: DailyRisk[];
  issues: DailyIssue[];
};

export type DailyBoardData = {
  projectId: string;
  projectName: string;
  sprintId: string;
  sprintName: string;
  sprintGoal: string;
  dateLabel: string;
  today: string;
  isToday: boolean;
  currentUserId: string;
  canManage: boolean;
  canSelfAdd: boolean;
  canCreateBoardTask: boolean;
  isLeader: boolean;
  shareToken: string | null;
  mentorName: string | null;
  mentorTitle: string | null;
  stats: {
    attendance: number;
    memberCount: number;
    commitments: number;
    risks: number;
    issues: number;
  };
  members: DailyMember[];
  membersForSelect: { id: string; name: string }[];
  sprintTickets: { id: string; code: string; title: string; assigneeId: string | null }[];
  parking: { id: string; title: string; participants: string | null }[];
  rolloverCreated: number;
};

export const LEVEL_LABELS: Record<string, string> = { HIGH: "Cao", MEDIUM: "Trung bình", LOW: "Thấp" };

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export function splitOverdueTitle(title: string): { displayTitle: string; overdueLabel: string | null } {
  const byDate = /^\[Quá hạn từ (\d{4}-\d{2}-\d{2})\]\s*(.*)$/.exec(title);
  if (byDate) {
    return {
      displayTitle: byDate[2] || title,
      overdueLabel: `${byDate[1].slice(8, 10)}/${byDate[1].slice(5, 7)}`,
    };
  }
  const byTime = /^\[Quá hạn (\d{2}:\d{2}) hôm nay\]\s*(.*)$/.exec(title);
  if (byTime) {
    return {
      displayTitle: byTime[2] || title,
      overdueLabel: `${byTime[1]} hôm nay`,
    };
  }
  return { displayTitle: title, overdueLabel: null };
}

export function issueChips(
  issue: { originType: string; severity: string; title: string },
  minutes: number,
): DailyChip[] {
  const chips: DailyChip[] = [];
  if (issue.originType === "ESCALATED_FROM_RISK") chips.push({ label: "Từ rủi ro", tone: "rose" });
  else if (issue.originType === "UNPLANNED_ISSUE") chips.push({ label: "Ngoài dự kiến", tone: "neutral" });
  else chips.push({ label: "Tự động", tone: "rose" });

  const overdue = splitOverdueTitle(issue.title).overdueLabel;
  if (overdue) chips.push({ label: `Quá hạn ${overdue}`, tone: "neutral" });
  if (issue.severity === "BLOCKER") chips.push({ label: "BLOCKER", tone: "rose" });

  if (minutes >= 240) chips.push({ label: "Đã báo Mentor", tone: "rose" });
  else if (minutes >= 60) chips.push({ label: `Vướng ${minutesToLabel(minutes)}`, tone: "rose" });
  else if (minutes >= 1) chips.push({ label: `Vướng ${minutesToLabel(minutes)}`, tone: "neutral" });

  return chips;
}

function formatTime(value: Date): string {
  return formatTimeInAppTz(value);
}

export async function getDailyBoardData(
  user: WorkspaceContext,
  requestedDate?: string | null,
  options?: { readOnly?: boolean }
): Promise<DailyBoardData> {
  const readOnly = options?.readOnly === true;
  const targetDate = isValidDateParam(requestedDate) ? requestedDate : user.today;
  const isToday = !readOnly && targetDate === user.today;
  const { project } = user;
  const holidays = new Set(user.holidays);
  const schedule: WorkSchedule = scheduleOf(project);

  const matchedSprint = await prisma.sprint.findFirst({
    where: {
      projectId: project.id,
      startDate: { lte: targetDate },
      endDate: { gte: targetDate },
    },
    orderBy: { startDate: "asc" },
  });
  const sprint = matchedSprint ?? user.sprint;

  const rollover = isToday ? await runDayRollover(project.id, targetDate) : { createdIssues: 0 };

  let session = await prisma.dailySession.findUnique({
    where: { sprintId_date: { sprintId: sprint.id, date: targetDate } },
  });
  if (!session && isToday) {
    session = await prisma.dailySession.upsert({
      where: { sprintId_date: { sprintId: sprint.id, date: targetDate } },
      update: {},
      create: { sprintId: sprint.id, date: targetDate },
    });
  }

  const memberRows = await prisma.projectMember.findMany({
    where: { projectId: project.id, role: { in: ["LEADER", "DEVELOPER"] } },
    include: { user: true },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  });
  const memberIds = memberRows.map((m) => m.userId);

  if (session && isToday) {
    for (const member of memberRows) {
      await prisma.dailyEntry.upsert({
        where: { sessionId_memberId: { sessionId: session.id, memberId: member.userId } },
        update: {},
        create: { sessionId: session.id, memberId: member.userId },
      });
    }
  }

  const previousDay = previousWorkingDay(targetDate, holidays);
  const targetDayStart = startOfDateInAppTz(targetDate);
  const [
    entries,
    multiDayCommitments,
    roleRows,
    doneTickets,
    openSprintTickets,
    openSprintRisks,
    previousDoneCommitments,
    issues,
    parking,
    allMembers,
    membership,
  ] = await Promise.all([
    session
      ? prisma.dailyEntry.findMany({
          where: { sessionId: session.id },
          include: {
            commitments: { include: { ticket: true }, orderBy: { createdAt: "asc" } },
            risks: {
              where: { status: "OPEN" },
              include: { ticket: { select: { code: true } }, commitment: { select: { title: true } } },
              orderBy: { createdAt: "asc" },
            },
          },
        })
      : Promise.resolve([]),
    prisma.dailyCommitment.findMany({
      where: {
        ownerId: { in: memberIds },
        workDate: { lt: targetDate },
        status: "PLANNED",
        dailyEntry: { session: { sprint: { projectId: project.id } } },
        OR: [
          { dueDate: { gte: targetDate } },
          { acceptanceStatus: "NEGOTIATING" },
        ],
      },
      include: { ticket: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.sprintRoleAssignment.findMany({ where: { sprintId: sprint.id } }),
    prisma.ticket.findMany({
      where: {
        sprintId: sprint.id,
        status: "DONE",
        OR: [
          { assigneeId: { in: memberIds } },
          { assignees: { some: { userId: { in: memberIds } } } },
        ],
      },
      select: {
        id: true,
        code: true,
        title: true,
        assigneeId: true,
        assignees: { select: { userId: true } },
      },
      orderBy: { code: "asc" },
    }),
    isToday
      ? prisma.ticket.findMany({
          where: {
            projectId: project.id,
            sprintId: sprint.id,
            status: { in: ["TODO", "IN_PROGRESS", "IN_REVIEW"] },
          },
          select: { id: true, code: true, title: true, assigneeId: true },
          orderBy: { code: "asc" },
        })
      : Promise.resolve([]),
    isToday
      ? prisma.risk.findMany({
          where: { sprintId: sprint.id, ownerId: { in: memberIds }, status: "OPEN" },
          include: { ticket: { select: { code: true } }, commitment: { select: { title: true } } },
          orderBy: { createdAt: "asc" },
        })
      : Promise.resolve([]),
    prisma.dailyCommitment.findMany({
      where: {
        status: "COMPLETED",
        ownerId: { in: memberIds },
        dailyEntry: { session: { sprint: { projectId: project.id } } },
        OR: [
          { workDate: previousDay },
          { dueDate: previousDay },
          { AND: [{ workDate: { lt: targetDate } }, { completedAt: { gte: targetDayStart } }] },
        ],
      },
      include: { ticket: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.issue.findMany({
      where: {
        sprintId: sprint.id,
        ownerId: { in: memberIds },
        status: { in: ["OPEN", "IN_PROGRESS", "TEAM_ALERT", "ESCALATED_TO_MENTOR"] },
      },
      include: { helper: true, ticket: { select: { code: true } } },
      orderBy: { occurredAt: "asc" },
    }),
    session
      ? prisma.parkingLotItem.findMany({ where: { sessionId: session.id }, orderBy: { createdAt: "asc" } })
      : Promise.resolve([]),
    prisma.projectMember.findMany({
      where: { projectId: project.id },
      include: { user: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: project.id, userId: user.userId } },
    }),
  ]);

  const isLeader = !readOnly && membership?.role === "LEADER";
  const canManage =
    !readOnly && membership && isToday
      ? await canManageDaily(user.userId, project.id, sprint.id)
      : false;
  const canCreateBoardTask =
    !readOnly && membership && isToday
      ? await canManageSprintScope(user.userId, project.id)
      : false;
  const canSelfAdd =
    !readOnly &&
    isToday &&
    Boolean(membership && (membership.role === "LEADER" || membership.role === "DEVELOPER"));

  const rolesByMember = new Map<string, string[]>();
  for (const row of roleRows) {
    const list = rolesByMember.get(row.userId) ?? [];
    list.push(row.role);
    rolesByMember.set(row.userId, list);
  }

  const entryByMember = new Map(entries.map((entry) => [entry.memberId, entry]));
  const now = new Date();

  const members: DailyMember[] = memberRows.map((member) => {
    const entry = entryByMember.get(member.userId);
    const sprintRoles = rolesByMember.get(member.userId) ?? [];

    const memberDoneTickets = doneTickets.filter(
      (ticket) =>
        ticket.assigneeId === member.userId ||
        ticket.assignees.some((assignee) => assignee.userId === member.userId),
    );
    const memberDoneTicketIds = new Set(memberDoneTickets.map((ticket) => ticket.id));
    const done: DailyDoneItem[] = [
      ...memberDoneTickets.map((ticket) => ({
        key: `ticket-${ticket.id}`,
        title: ticket.title,
        code: ticket.code,
      })),
      ...previousDoneCommitments
        .filter(
          (commitment) =>
            commitment.ownerId === member.userId &&
            !(commitment.ticketId && memberDoneTicketIds.has(commitment.ticketId)),
        )
        .map((commitment) => ({
          key: `commitment-${commitment.id}`,
          title: commitment.title,
          code: commitment.ticket?.code ?? null,
        })),
    ];

    const dayCommitments = entry?.commitments ?? [];
    const seenIds = new Set(dayCommitments.map((c) => c.id));
    const carriedActive = multiDayCommitments.filter(
      (c) => c.ownerId === member.userId && !seenIds.has(c.id),
    );
    const mergedCommitments = [...carriedActive, ...dayCommitments];

    const commitments: DailyCommitment[] = mergedCommitments.map((commitment) => {
      const canChange = isToday && (member.userId === user.userId || canManage);
      const resolvedDue = commitment.dueDate ?? commitment.workDate;
      const acceptanceStatus =
        commitment.acceptanceStatus === "PENDING_ACCEPT" ||
        commitment.acceptanceStatus === "NEGOTIATING"
          ? commitment.acceptanceStatus
          : "ACCEPTED";
      return {
        id: commitment.id,
        ticketId: commitment.ticketId,
        title: commitment.title,
        code: commitment.ticket?.code ?? null,
        workDate: commitment.workDate,
        dueDate: resolvedDue,
        isMultiDay: resolvedDue > commitment.workDate,
        suggestedExtensionDate: nextWorkingDay(resolvedDue, holidays),
        status: commitment.status,
        acceptanceStatus,
        requestedDueDate: commitment.requestedDueDate,
        negotiationNote: commitment.negotiationNote,
        canAccept:
          isToday &&
          commitment.status === "PLANNED" &&
          acceptanceStatus === "PENDING_ACCEPT" &&
          member.userId === user.userId,
        canRevertAccept:
          isToday &&
          commitment.status === "PLANNED" &&
          acceptanceStatus === "ACCEPTED" &&
          (member.userId === user.userId || canManage),
        canReviewExtension:
          isToday &&
          commitment.status === "PLANNED" &&
          acceptanceStatus === "NEGOTIATING" &&
          canManage,
        canToggle:
          canChange &&
          acceptanceStatus === "ACCEPTED" &&
          (commitment.status === "PLANNED" || commitment.status === "COMPLETED"),
        canDelete: canChange && commitment.status !== "MISSED_CARRIED_OVER",
      };
    });

    const memberRisksSource = isToday
      ? openSprintRisks.filter((risk) => risk.ownerId === member.userId)
      : (entry?.risks ?? []);
    const risks: DailyRisk[] = memberRisksSource.map((risk) => ({
      id: risk.id,
      title: risk.title,
      mitigationPlan: risk.mitigationPlan,
      levelLabel: LEVEL_LABELS[risk.probability] ?? "Trung bình",
      ticketCode: risk.ticket?.code ?? null,
      commitmentTitle: risk.commitment?.title ?? null,
      canClose: isToday && (risk.ownerId === user.userId || canManage),
    }));

    const memberIssues: DailyIssue[] = issues
      .filter((issue) => issue.ownerId === member.userId)
      .map((issue) => {
        const minutes = workingMinutesBetween(issue.occurredAt, now, holidays, schedule);
        const { displayTitle } = splitOverdueTitle(issue.title);
        const autoIssue =
          issue.originType === "AUTO_OVERDUE_COMMITMENT" || issue.originType === "AUTO_OVERDUE_TICKET";
        const needsRootCause = autoIssue && !issue.rootCause;
        const canTouch = isToday && (issue.ownerId === user.userId || issue.helperId === user.userId || canManage);
        return {
          id: issue.id,
          title: displayTitle,
          originType: issue.originType,
          severity: issue.severity,
          ticketCode: issue.ticket?.code ?? null,
          chips: issueChips(issue, minutes),
          helperName: issue.helper?.name ?? null,
          rootCause: issue.rootCause,
          needsRootCause,
          canEditRootCause: needsRootCause && canTouch,
          canResolve: canTouch,
          actionPlan: issue.actionPlan,
        };
      });

    let roleTone: DailyMember["roleTone"] = "dev";
    if (sprintRoles.includes(SPRINT_ROLE_SM)) roleTone = "sm";
    else if (sprintRoles.includes(SPRINT_ROLE_QA)) roleTone = "qa";
    else if (member.role === "LEADER") roleTone = "leader";

    return {
      id: member.userId,
      name: member.user.name,
      initials: initialsOf(member.user.name),
      roleLabel: roleLabelFor(member.role, sprintRoles),
      roleTone,
      checkedInLabel: entry?.checkedInAt ? formatTime(entry.checkedInAt) : null,
      done,
      commitments,
      risks,
      issues: memberIssues,
    };
  });

  const allIssues = issues;
  const poMember = allMembers.find((m) => m.role === "PRODUCT_OWNER");
  return {
    projectId: project.id,
    projectName: project.name,
    sprintId: sprint.id,
    sprintName: sprint.name,
    sprintGoal: sprint.goal,
    dateLabel: dateLabelVi(targetDate),
    today: targetDate,
    isToday,
    currentUserId: user.userId,
    canManage,
    canSelfAdd,
    canCreateBoardTask,
    isLeader,
    shareToken: isLeader ? createDailyShareToken(project.id) : null,
    mentorName: poMember?.user.name ?? null,
    mentorTitle: poMember?.user.jobTitle ?? null,
    stats: {
      attendance: members.filter((m) => m.checkedInLabel !== null).length,
      memberCount: members.length,
      commitments: members.reduce((sum, m) => sum + m.commitments.length, 0),
      risks: members.reduce((sum, m) => sum + m.risks.length, 0),
      issues: allIssues.length,
    },
    members,
    membersForSelect: allMembers.map((m) => ({ id: m.userId, name: m.user.name })),
    sprintTickets: openSprintTickets,
    parking: parking.map((item) => ({
      id: item.id,
      title: item.title,
      participants: item.participants,
    })),
    rolloverCreated: rollover.createdIssues,
  };
}

export async function getDailyShareBoardData(
  projectId: string,
  requestedDate?: string | null
): Promise<DailyBoardData | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { holidays: true },
  });
  if (!project) return null;

  const holidays = project.holidays.map((h) => h.date);
  const today = currentWorkDate(new Date(), new Set(holidays));
  const targetDate = isValidDateParam(requestedDate) ? requestedDate : today;
  const sprint =
    (await prisma.sprint.findFirst({
      where: {
        projectId: project.id,
        startDate: { lte: targetDate },
        endDate: { gte: targetDate },
      },
      orderBy: { startDate: "asc" },
    })) ?? (await getActiveSprint(project.id, targetDate));

  if (!sprint) return null;

  const context: WorkspaceContext = {
    userId: "",
    project: {
      id: project.id,
      name: project.name,
      startDate: project.startDate,
      endDate: project.endDate,
      dailyTime: project.dailyTime,
      weeklyTime: project.weeklyTime,
      workStart: project.workStart,
      lunchStart: project.lunchStart,
      lunchEnd: project.lunchEnd,
      workEnd: project.workEnd,
    },
    sprint: {
      id: sprint.id,
      name: sprint.name,
      goal: sprint.goal,
      startDate: sprint.startDate,
      endDate: sprint.endDate,
      status: sprint.status,
    },
    membershipRole: "GUEST",
    roleLabel: "Mentor (Chỉ xem)",
    today: targetDate,
    holidays,
    sprintDay: 1,
    sprintLength: 1,
    scrumMasterName: null,
    qualityOwnerName: null,
  };

  return getDailyBoardData(context, targetDate, { readOnly: true });
}
