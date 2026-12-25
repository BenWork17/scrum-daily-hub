import { prisma } from "@/lib/prisma";
import { canManageDaily } from "@/lib/domain/rbac";
import { issueChips, LEVEL_LABELS, splitOverdueTitle, type DailyChip } from "@/lib/domain/daily-data";
import { runDayRollover } from "@/lib/domain/rollover";
import type { WorkspaceContext } from "@/lib/domain/workspace";
import { scheduleOf, workingMinutesBetween } from "@/lib/working-time";

export type RiskRow = {
  id: string;
  title: string;
  mitigationPlan: string;
  ownerName: string;
  ticketCode: string | null;
  commitmentTitle: string | null;
  levelLabel: string;
  probability: string;
  impact: string;
  openedLabel: string;
  canClose: boolean;
};

export type IssueRow = {
  id: string;
  title: string;
  ownerName: string;
  helperName: string | null;
  ticketCode: string | null;
  rootCause: string | null;
  actionPlan: string | null;
  severity: string;
  chips: DailyChip[];
  openedLabel: string;
  canResolve: boolean;
};

export type RisksData = {
  projectId: string;
  sprintId: string;
  currentUserId: string;
  risks: RiskRow[];
  issues: IssueRow[];
  membersForSelect: { id: string; name: string }[];
  sprintTickets: { id: string; code: string; title: string }[];
  counts: { risks: number; issues: number };
};

function hhmm(date: Date): string {
  const h = date.getHours();
  const m = date.getMinutes();
  return `${h < 10 ? "0" : ""}${h}:${m < 10 ? "0" : ""}${m}`;
}

export async function getRisksData(ctx: WorkspaceContext): Promise<RisksData> {
  await runDayRollover(ctx.project.id, ctx.today);

  const [risks, issues, members, sprintTickets, canManage] = await Promise.all([
    prisma.risk.findMany({
      where: { projectId: ctx.project.id, sprintId: ctx.sprint.id, status: "OPEN" },
      include: {
        owner: true,
        ticket: { select: { code: true } },
        commitment: { select: { title: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.issue.findMany({
      where: {
        projectId: ctx.project.id,
        sprintId: ctx.sprint.id,
        status: { in: ["OPEN", "IN_PROGRESS", "TEAM_ALERT", "ESCALATED_TO_MENTOR"] },
      },
      include: {
        owner: true,
        helper: true,
        ticket: { select: { code: true } },
      },
      orderBy: { occurredAt: "asc" },
    }),
    prisma.projectMember.findMany({
      where: { projectId: ctx.project.id },
      include: { user: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    prisma.ticket.findMany({
      where: { projectId: ctx.project.id, sprintId: ctx.sprint.id },
      select: { id: true, code: true, title: true },
      orderBy: { code: "asc" },
    }),
    canManageDaily(ctx.userId, ctx.project.id, ctx.sprint.id),
  ]);

  const now = new Date();
  const holidays = new Set(ctx.holidays);
  const schedule = scheduleOf(ctx.project);

  return {
    projectId: ctx.project.id,
    sprintId: ctx.sprint.id,
    currentUserId: ctx.userId,
    risks: risks.map((risk) => ({
      id: risk.id,
      title: risk.title,
      mitigationPlan: risk.mitigationPlan,
      ownerName: risk.owner.name,
      ticketCode: risk.ticket?.code ?? null,
      commitmentTitle: risk.commitment?.title ?? null,
      levelLabel: LEVEL_LABELS[risk.probability] ?? "Trung bình",
      probability: risk.probability,
      impact: risk.impact,
      openedLabel: hhmm(risk.createdAt),
      canClose: risk.ownerId === ctx.userId || canManage,
    })),
    issues: issues.map((issue) => ({
      id: issue.id,
      title: splitOverdueTitle(issue.title).displayTitle,
      ownerName: issue.owner.name,
      helperName: issue.helper?.name ?? null,
      ticketCode: issue.ticket?.code ?? null,
      rootCause: issue.rootCause,
      actionPlan: issue.actionPlan,
      severity: issue.severity,
      chips: issueChips(issue, workingMinutesBetween(issue.occurredAt, now, holidays, schedule)),
      openedLabel: hhmm(issue.occurredAt),
      canResolve: issue.ownerId === ctx.userId || issue.helperId === ctx.userId || canManage,
    })),
    membersForSelect: members.map((member) => ({ id: member.userId, name: member.user.name })),
    sprintTickets,
    counts: { risks: risks.length, issues: issues.length },
  };
}
