import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { pad2, scheduleOf, toMinutes, workingMinutesBetween, type WorkSchedule } from "@/lib/working-time";

function localDateTimeInTz(date: Date, timeZone: string): { dateStr: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const h = Number(get("hour")) % 24;
  const m = Number(get("minute"));
  return {
    dateStr: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: h * 60 + m,
  };
}

export type RolloverResult = {
  workDate: string;
  createdIssues: number;
  evaluated: number;
  alreadyRan: boolean;
};

/**
 * Chuyển các cam kết chưa hoàn thành của ngày làm việc trước (hoặc đã quá giờ mục tiêu trong ngày hôm nay)
 * và ticket quá hạn chót thành Issue; đồng thời cập nhật SLA 1h / 4h cho Issue đang mở.
 * Idempotent: mỗi cam kết/ticket chỉ sinh tối đa 1 Issue nhờ khóa unique.
 */
export async function runDayRollover(
  projectId: string,
  today: string,
  nowOverride?: Date,
): Promise<RolloverResult> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { holidays: true },
  });
  if (!project) throw new Error("Không tìm thấy dự án");

  const holidays = new Set(project.holidays.map((h) => h.date));
  const schedule = scheduleOf(project);
  const now = nowOverride ?? new Date();
  const tz = process.env.APP_TIMEZONE || "Asia/Ho_Chi_Minh";
  const localNow = localDateTimeInTz(now, tz);

  return prisma.$transaction(
    async (tx) => {
      const existingRun = await tx.rolloverRun.findUnique({
        where: { projectId_workDate: { projectId, workDate: today } },
      });
      const activeSprint = await tx.sprint.findFirst({
        where: { projectId, status: "ACTIVE" },
        orderBy: { startDate: "asc" },
      });
      let createdIssues = 0;

      const candidateCommitments = await tx.dailyCommitment.findMany({
        where: {
          workDate: { lte: today },
          status: "PLANNED",
          dailyEntry: { session: { sprint: { projectId } } },
        },
        include: { dailyEntry: { include: { session: true } }, ticket: true },
      });

      const overdueCommitments = candidateCommitments.filter((commitment) => {
        const effectiveDue = commitment.dueDate ?? commitment.workDate;
        // Nếu Dev đang xin gia hạn (NEGOTIATING) và vẫn trong hạn đề xuất thì chưa tự động phạt quá hạn
        if (commitment.acceptanceStatus === "NEGOTIATING") {
          const graceDate = commitment.requestedDueDate ?? effectiveDue;
          return graceDate < today;
        }
        if (effectiveDue < today) return true;
        if (
          effectiveDue === today &&
          commitment.targetTime &&
          localNow.dateStr === today &&
          localNow.minutes > toMinutes(commitment.targetTime)
        ) {
          return true;
        }
        return false;
      });

      for (const commitment of overdueCommitments) {
        const effectiveDue = commitment.dueDate ?? commitment.workDate;
        await tx.dailyCommitment.update({
          where: { id: commitment.id },
          data: { status: "MISSED_CARRIED_OVER" },
        });
        const existingIssue = await tx.issue.findUnique({
          where: { sourceCommitmentId: commitment.id },
        });
        if (existingIssue) continue;

        const isSameDayTimeMissed = effectiveDue === today && Boolean(commitment.targetTime);
        const sprintId = activeSprint?.id ?? commitment.dailyEntry.session.sprintId;
        const issue = await tx.issue.create({
          data: {
            projectId,
            sprintId,
            ownerId: commitment.ownerId,
            ticketId: commitment.ticketId,
            sourceCommitmentId: commitment.id,
            originType: "AUTO_OVERDUE_COMMITMENT",
            wasAnticipated: false,
            severity: "MAJOR",
            status: "OPEN",
            title: isSameDayTimeMissed
              ? `[Quá hạn ${commitment.targetTime} hôm nay] ${commitment.title}`
              : `[Quá hạn từ ${effectiveDue}] ${commitment.title}`,
            occurredAt: now,
          },
        });
        await tx.issueEvent.create({
          data: {
            issueId: issue.id,
            eventType: "AUTO_CREATED_OVERDUE",
            note: isSameDayTimeMissed
              ? `Cam kết đến hạn lúc ${commitment.targetTime} (${effectiveDue}) nhưng đã quá ${pad2(Math.floor(localNow.minutes / 60))}:${pad2(localNow.minutes % 60)} chưa hoàn thành. Tự động chuyển thành Issue.`
              : `Cam kết có hạn ${effectiveDue} chưa hoàn thành khi bước sang ngày ${today}. Tự động chuyển thành Issue.`,
          },
        });
        createdIssues++;
      }

      const overdueTickets = await tx.ticket.findMany({
        where: {
          projectId,
          AND: [{ targetDueDate: { not: null } }, { targetDueDate: { lt: today } }],
          status: { not: "DONE" },
        },
      });
      for (const ticket of overdueTickets) {
        if (!ticket.assigneeId) continue;
        const existingIssue = await tx.issue.findUnique({
          where: { sourceTicketId: ticket.id },
        });
        if (existingIssue) continue;
        const sprintId = activeSprint?.id ?? ticket.sprintId;
        if (!sprintId) continue;

        const issue = await tx.issue.create({
          data: {
            projectId,
            sprintId,
            ownerId: ticket.assigneeId,
            ticketId: ticket.id,
            sourceTicketId: ticket.id,
            originType: "AUTO_OVERDUE_TICKET",
            wasAnticipated: false,
            severity: "MAJOR",
            status: "OPEN",
            title: `[Quá hạn từ ${ticket.targetDueDate}] ${ticket.title}`,
            occurredAt: now,
          },
        });
        await tx.issueEvent.create({
          data: {
            issueId: issue.id,
            eventType: "AUTO_CREATED_OVERDUE_TICKET",
            note: `Ticket ${ticket.code} quá hạn ngày ${ticket.targetDueDate} nhưng chưa DONE. Tự động chuyển thành Issue.`,
          },
        });
        createdIssues++;
      }

      const evaluated = await evaluateOpenIssues(tx, projectId, now, holidays, schedule);

      await tx.rolloverRun.upsert({
        where: { projectId_workDate: { projectId, workDate: today } },
        create: { projectId, workDate: today, createdIssuesCount: createdIssues },
        update: {
          createdIssuesCount: (existingRun?.createdIssuesCount ?? 0) + createdIssues,
        },
      });

      return {
        workDate: today,
        createdIssues,
        evaluated,
        alreadyRan: Boolean(existingRun),
      };
    },
    { timeout: 20000 },
  );
}

/** Cập nhật trạng thái SLA: >= 1h -> TEAM_ALERT (MAJOR/BLOCKER), >= 4h -> ESCALATED_TO_MENTOR. */
export async function evaluateOpenIssues(
  tx: Prisma.TransactionClient,
  projectId: string,
  now: Date,
  holidays: Set<string>,
  schedule: WorkSchedule,
): Promise<number> {
  const issues = await tx.issue.findMany({
    where: {
      projectId,
      status: { in: ["OPEN", "IN_PROGRESS", "TEAM_ALERT", "ESCALATED_TO_MENTOR"] },
    },
  });
  let changed = 0;

  for (const issue of issues) {
    const minutes = workingMinutesBetween(issue.occurredAt, now, holidays, schedule);
    let nextStatus = issue.status;
    let eventType: string | null = null;

    if (minutes >= 240) {
      if (issue.status !== "ESCALATED_TO_MENTOR") {
        nextStatus = "ESCALATED_TO_MENTOR";
        eventType = "SLA_ESCALATED_MENTOR";
      }
    } else if (
      minutes >= 60 &&
      (issue.severity === "MAJOR" || issue.severity === "BLOCKER") &&
      (issue.status === "OPEN" || issue.status === "IN_PROGRESS")
    ) {
      nextStatus = "TEAM_ALERT";
      eventType = "SLA_TEAM_ALERT";
    } else if (minutes >= 60 && issue.status === "OPEN" && issue.severity === "BLOCKER") {
      nextStatus = "TEAM_ALERT";
      eventType = "SLA_TEAM_ALERT";
    }

    if (eventType && nextStatus !== issue.status) {
      await tx.issue.update({ where: { id: issue.id }, data: { status: nextStatus } });
      await tx.issueEvent.create({
        data: {
          issueId: issue.id,
          eventType,
          note:
            nextStatus === "ESCALATED_TO_MENTOR"
              ? "Vấn đề vượt 4 giờ làm việc — cần Leader báo Mentor/Product Owner."
              : "Vấn đề vượt 1 giờ làm việc — nhóm cần hỗ trợ.",
        },
      });
      changed++;
    }
  }
  return changed;
}
