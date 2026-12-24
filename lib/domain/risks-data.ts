import { prisma } from "@/lib/prisma";
import { issueChips, LEVEL_LABELS, splitOverdueTitle, type DailyChip } from "@/lib/domain/daily-data";
import { runDayRollover } from "@/lib/domain/rollover";
import type { WorkspaceContext } from "@/lib/domain/workspace";
import { scheduleOf, workingMinutesBetween } from "@/lib/working-time";

export type RiskRow = {
  id: string;
  title: string;
  mitigationPlan: string;
  ownerName: string;
  levelLabel: string;
  probability: string;
  impact: string;
  openedLabel: string;
};

export type IssueRow = {
  id: string;
  title: string;
  ownerName: string;
  helperName: string | null;
  severity: string;
  chips: DailyChip[];
  openedLabel: string;
};

export type RisksData = {
  projectId: string;
  sprintId: string;
  currentUserId: string;
  risks: RiskRow[];
  issues: IssueRow[];
  membersForSelect: { id: string; name: string }[];
  counts: { risks: number; issues: number };
};

function hhmm(date: Date): string {
  const h = date.getHours();
  const m = date.getMinutes();
  return `${h < 10 ? "0" : ""}${h}:${m < 10 ? "0" : ""}${m}`;
}

export async function getRisksData(ctx: WorkspaceContext): Promise<RisksData> {
  await runDayRollover(ctx.project.id, ctx.today);

  const [risks, issues, members] = await Promise.all([
    prisma.risk.findMany({
      where: { projectId: ctx.project.id, sprintId: ctx.sprint.id, status: "OPEN" },
      include: { owner: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.issue.findMany({
      where: {
        projectId: ctx.project.id,
        sprintId: ctx.sprint.id,
        status: { in: ["OPEN", "IN_PROGRESS", "TEAM_ALERT", "ESCALATED_TO_MENTOR"] },
      },
      include: { owner: true, helper: true },
      orderBy: { occurredAt: "asc" },
    }),
    prisma.projectMember.findMany({
      where: { projectId: ctx.project.id },
      include: { user: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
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
      levelLabel: LEVEL_LABELS[risk.probability] ?? "Trung bình",
      probability: risk.probability,
      impact: risk.impact,
      openedLabel: hhmm(risk.createdAt),
    })),
    issues: issues.map((issue) => ({
      id: issue.id,
      title: splitOverdueTitle(issue.title).displayTitle,
      ownerName: issue.owner.name,
      helperName: issue.helper?.name ?? null,
      severity: issue.severity,
      chips: issueChips(issue, workingMinutesBetween(issue.occurredAt, now, holidays, schedule)),
      openedLabel: hhmm(issue.occurredAt),
    })),
    membersForSelect: members.map((member) => ({ id: member.userId, name: member.user.name })),
    counts: { risks: risks.length, issues: issues.length },
  };
}
