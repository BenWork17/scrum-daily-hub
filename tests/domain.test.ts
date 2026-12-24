import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { materializeRisk } from "@/lib/domain/issues";
import { runDayRollover } from "@/lib/domain/rollover";
import { createTicket, updateTicket } from "@/lib/domain/tickets";
import { createBaseProject, resetDatabase } from "./helpers";

beforeEach(async () => {
  await resetDatabase();
});

describe("Rollover qua ngày", () => {
  it("chuyển cam kết chưa xong thành đúng 1 Issue và chạy lại không tạo trùng", async () => {
    const { dev, project, sprint } = await createBaseProject();
    const session = await prisma.dailySession.create({
      data: { sprintId: sprint.id, date: "2026-01-06" },
    });
    const entry = await prisma.dailyEntry.create({
      data: { sessionId: session.id, memberId: dev.id },
    });
    await prisma.dailyCommitment.create({
      data: {
        dailyEntryId: entry.id,
        ownerId: dev.id,
        workDate: "2026-01-06",
        title: "Cam kết chưa xong",
        status: "PLANNED",
      },
    });
    await prisma.dailyCommitment.create({
      data: {
        dailyEntryId: entry.id,
        ownerId: dev.id,
        workDate: "2026-01-06",
        title: "Cam kết đã xong",
        status: "COMPLETED",
      },
    });

    const first = await runDayRollover(project.id, "2026-01-07");
    expect(first.createdIssues).toBe(1);

    const second = await runDayRollover(project.id, "2026-01-07");
    expect(second.createdIssues).toBe(0);

    const issues = await prisma.issue.findMany({ where: { projectId: project.id } });
    expect(issues).toHaveLength(1);
    expect(issues[0].originType).toBe("AUTO_OVERDUE_COMMITMENT");
    expect(issues[0].sourceCommitmentId).not.toBeNull();

    const commitments = await prisma.dailyCommitment.findMany({ orderBy: { title: "asc" } });
    expect(commitments.find((c) => c.title === "Cam kết chưa xong")?.status).toBe("MISSED_CARRIED_OVER");
    expect(commitments.find((c) => c.title === "Cam kết đã xong")?.status).toBe("COMPLETED");

    const run = await prisma.rolloverRun.findUnique({
      where: { projectId_workDate: { projectId: project.id, workDate: "2026-01-07" } },
    });
    expect(run?.createdIssuesCount).toBe(1);
  });
});

describe("Risk → Issue", () => {
  it("đánh dấu rủi ro MATERIALIZED và sinh Issue wasAnticipated; không chuyển lần 2", async () => {
    const { po, dev, project, sprint } = await createBaseProject();
    const risk = await prisma.risk.create({
      data: {
        projectId: project.id,
        sprintId: sprint.id,
        ownerId: dev.id,
        title: "Rủi ro thử",
        mitigationPlan: "Kế hoạch",
        probability: "HIGH",
        impact: "HIGH",
      },
    });

    const issue = await materializeRisk({
      riskId: risk.id,
      actorId: dev.id,
      severity: "BLOCKER",
      helperId: po.id,
      actionPlan: "Hành động khắc phục",
    });

    expect(issue.originType).toBe("ESCALATED_FROM_RISK");
    expect(issue.wasAnticipated).toBe(true);
    expect(issue.sourceRiskId).toBe(risk.id);

    const updatedRisk = await prisma.risk.findUnique({ where: { id: risk.id } });
    expect(updatedRisk?.status).toBe("MATERIALIZED");

    await expect(
      materializeRisk({ riskId: risk.id, actorId: dev.id, actionPlan: "Lần 2" }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("bắt buộc nhập hành động khắc phục", async () => {
    const { dev, project, sprint } = await createBaseProject();
    const risk = await prisma.risk.create({
      data: {
        projectId: project.id,
        sprintId: sprint.id,
        ownerId: dev.id,
        title: "Rủi ro thử",
        mitigationPlan: "Kế hoạch",
      },
    });
    await expect(materializeRisk({ riskId: risk.id, actorId: dev.id, actionPlan: "  " })).rejects.toMatchObject({
      status: 400,
    });
  });
});

describe("RBAC và khóa phạm vi sprint", () => {
  it("Developer nhận 403 khi thêm ticket vào sprint đang chạy; PO thì được", async () => {
    const { po, dev, project, sprint } = await createBaseProject();

    await expect(
      createTicket({
        projectId: project.id,
        actorId: dev.id,
        title: "Ticket lén thêm",
        points: 2,
        sprintId: sprint.id,
      }),
    ).rejects.toMatchObject({ status: 403 });

    const created = await createTicket({
      projectId: project.id,
      actorId: po.id,
      title: "Ticket PO thêm",
      points: 2,
      sprintId: sprint.id,
      acceptanceCriteria: ["Tiêu chí 1"],
    });
    expect(created.status).toBe("TODO");
    expect(created.code).toBe("SDH-01");
  });

  it("Ticket 8 điểm không được đưa trực tiếp vào sprint", async () => {
    const { po, project, sprint } = await createBaseProject();
    await expect(
      createTicket({
        projectId: project.id,
        actorId: po.id,
        title: "Ticket quá lớn",
        points: 8,
        sprintId: sprint.id,
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("Cổng kiểm tra DONE của ticket", () => {
  it("chặn DONE khi AC chưa đạt hoặc PR chưa merge", async () => {
    const { po, project, sprint } = await createBaseProject();
    const ticket = await createTicket({
      projectId: project.id,
      actorId: po.id,
      title: "Ticket có AC",
      points: 2,
      sprintId: sprint.id,
      acceptanceCriteria: ["Tiêu chí A"],
    });
    const ac = await prisma.acceptanceCriterion.findFirstOrThrow({ where: { ticketId: ticket.id } });

    await expect(updateTicket(ticket.id, po.id, { status: "DONE" })).rejects.toMatchObject({ status: 409 });

    await updateTicket(ticket.id, po.id, { prStatus: "MERGED" });
    await expect(updateTicket(ticket.id, po.id, { status: "DONE" })).rejects.toMatchObject({ status: 409 });

    await updateTicket(ticket.id, po.id, { passedAcId: ac.id, passed: true });
    const done = await updateTicket(ticket.id, po.id, { status: "DONE" });
    expect(done.status).toBe("DONE");
  });
});
