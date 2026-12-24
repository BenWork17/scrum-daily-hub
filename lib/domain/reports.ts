import { prisma } from "@/lib/prisma";
import { dateLabelVi, scheduleOf, workingMinutesBetween } from "@/lib/working-time";
import { runDayRollover } from "@/lib/domain/rollover";

export type ReportBar = { label: string; value: number; tone?: "indigo" | "amber" | "rose" | "emerald" };
export type ReportOriginBar = ReportBar & { pct: number };
export type ReportMemberRow = { name: string; pct: number; completed: number; total: number };

export type ReportData = {
  sprintName: string;
  updatedLabel: string;
  commitment: { rate: number; completed: number; missed: number };
  prReview: { rate: number; compliant: number; total: number };
  anticipation: { anticipated: number; total: number; rate: number };
  actionItems: { met: number; total: number };
  memberReliability: ReportMemberRow[];
  issueOrigins: ReportOriginBar[];
};

const ORIGIN_LABELS: Record<string, { label: string; tone: ReportBar["tone"] }> = {
  ESCALATED_FROM_RISK: { label: "Từ rủi ro", tone: "amber" },
  UNPLANNED_ISSUE: { label: "Ngoài dự kiến", tone: "rose" },
  AUTO_OVERDUE_COMMITMENT: { label: "Tự động quá hạn", tone: "indigo" },
  AUTO_OVERDUE_TICKET: { label: "Tự động quá hạn", tone: "indigo" },
};

/** Tổng hợp chỉ số sức khỏe quy trình cho sprint đang chạy. */
export async function getReportData(projectId: string, sprintId: string, today: string): Promise<ReportData> {
  await runDayRollover(projectId, today);

  const [project, sprint, members, commitments, tickets, issues, actionItems] = await Promise.all([
    prisma.project.findUniqueOrThrow({ where: { id: projectId }, include: { holidays: true } }),
    prisma.sprint.findUniqueOrThrow({ where: { id: sprintId } }),
    prisma.projectMember.findMany({
      where: { projectId, role: { not: "PRODUCT_OWNER" } },
      include: { user: true },
      orderBy: { id: "asc" },
    }),
    prisma.dailyCommitment.findMany({
      where: {
        workDate: { lte: today },
        status: { in: ["COMPLETED", "MISSED_CARRIED_OVER"] },
        dailyEntry: { session: { sprintId } },
      },
      include: { owner: true },
    }),
    prisma.ticket.findMany({
      where: { projectId, sprintId, prOpenedAt: { not: null } },
    }),
    prisma.issue.findMany({ where: { projectId, sprintId } }),
    prisma.retroActionItem.findMany({ where: { sprint: { projectId } } }),
  ]);

  const holidays = new Set(project.holidays.map((h) => h.date));
  const schedule = scheduleOf(project);

  const completed = commitments.filter((c) => c.status === "COMPLETED").length;
  const missed = commitments.filter((c) => c.status === "MISSED_CARRIED_OVER").length;
  const totalEval = completed + missed;
  const commitmentRate = totalEval > 0 ? Math.round((completed / totalEval) * 100) : 0;

  const prTotal = tickets.length;
  const prCompliant = tickets.filter((ticket) => {
    if (!ticket.prOpenedAt || !ticket.prReviewedAt) return false;
    return workingMinutesBetween(ticket.prOpenedAt, ticket.prReviewedAt, holidays, schedule) <= 240;
  }).length;
  const prRate = prTotal > 0 ? Math.round((prCompliant / prTotal) * 100) : 0;

  const anticipated = issues.filter((i) => i.wasAnticipated).length;
  const antRate = issues.length > 0 ? Math.round((anticipated / issues.length) * 100) : 0;

  const verified = actionItems.filter((a) => a.status === "MET" || a.status === "UNMET");
  const met = verified.filter((a) => a.status === "MET").length;

  const memberReliability = members.map((member) => {
    const mine = commitments.filter((c) => c.ownerId === member.userId);
    const done = mine.filter((c) => c.status === "COMPLETED").length;
    const total = mine.length;
    return {
      name: member.user.name,
      pct: total > 0 ? Math.round((done / total) * 100) : 0,
      completed: done,
      total,
    };
  });

  const originCounts = new Map<string, number>();
  for (const issue of issues) {
    const key = issue.originType === "AUTO_OVERDUE_TICKET" ? "AUTO_OVERDUE_COMMITMENT" : issue.originType;
    originCounts.set(key, (originCounts.get(key) ?? 0) + 1);
  }
  const issueOriginsBase: ReportBar[] = Array.from(originCounts.entries()).map(([key, count]) => ({
    label: ORIGIN_LABELS[key]?.label ?? key,
    value: count,
    tone: ORIGIN_LABELS[key]?.tone ?? "indigo",
  }));
  // Tỷ lệ hiển thị trên thanh — tự scale theo giá trị lớn nhất.
  const maxOrigin = Math.max(1, ...issueOriginsBase.map((o) => o.value));
  const issueOrigins: ReportOriginBar[] = issueOriginsBase.map((o) => ({
    ...o,
    pct: Math.round((o.value / maxOrigin) * 100),
  }));

  return {
    sprintName: sprint.name,
    updatedLabel: dateLabelVi(today),
    commitment: { rate: commitmentRate, completed, missed },
    prReview: { rate: prRate, compliant: prCompliant, total: prTotal },
    anticipation: { anticipated, total: issues.length, rate: antRate },
    actionItems: { met, total: verified.length },
    memberReliability,
    issueOrigins,
  };
}

export function reportToMarkdown(data: ReportData): string {
  const lines = [
    `# Báo cáo quy trình — ${data.sprintName}`,
    "",
    `Cập nhật: ${data.updatedLabel}`,
    "",
    "## Chỉ số chính",
    "",
    `- Tỷ lệ giữ cam kết ngày: **${data.commitment.rate}%** (${data.commitment.completed}/${data.commitment.completed + data.commitment.missed})`,
    `- PR được review trong 4 giờ: **${data.prReview.rate}%** (${data.prReview.compliant}/${data.prReview.total})`,
    `- Risk → Issue dự báo trước: **${data.anticipation.anticipated}/${data.anticipation.total}** (${data.anticipation.rate}%)`,
    `- Action Item Retro đã kiểm chứng: **${data.actionItems.met}/${data.actionItems.total}**`,
    "",
    "## Tỷ lệ giữ cam kết theo thành viên",
    "",
    ...data.memberReliability.map((m) => `- ${m.name}: ${m.pct}% (${m.completed}/${m.total})`),
    "",
    "## Nguồn gốc Issue",
    "",
    ...data.issueOrigins.map((o) => `- ${o.label}: ${o.value}`),
    "",
  ];
  return lines.join("\n");
}
