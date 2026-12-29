import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createCommitment } from "@/lib/domain/commitments";
import { createUnplannedIssue, materializeRisk, updateCommitment } from "@/lib/domain/issues";
import { createRisk } from "@/lib/domain/risks";
import { runDayRollover } from "@/lib/domain/rollover";
import { createTicket, updateTicket } from "@/lib/domain/tickets";
import { addDays, currentWorkDate } from "@/lib/working-time";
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

  it("cam kết quá ngày hạn mới tự động nhảy sang Issue (giữ liên kết Task)", async () => {
    const { leader, dev, project, sprint } = await createBaseProject();
    const ticket = await createTicket({
      projectId: project.id,
      actorId: leader.id,
      title: "API thanh toán",
      type: "TASK",
      sprintId: sprint.id,
      assigneeId: dev.id,
    });
    const session = await prisma.dailySession.create({
      data: { sprintId: sprint.id, date: "2026-01-07" },
    });
    const entry = await prisma.dailyEntry.create({
      data: { sessionId: session.id, memberId: dev.id },
    });
    const dueToday = await prisma.dailyCommitment.create({
      data: {
        dailyEntryId: entry.id,
        ticketId: ticket.id,
        ownerId: dev.id,
        workDate: "2026-01-07",
        dueDate: "2026-01-07",
        title: "Xong webhook thanh toán",
        status: "PLANNED",
      },
    });

    // Trong chính ngày hạn (chưa quá ngày) chưa chuyển thành Issue
    const sameDay = await runDayRollover(project.id, "2026-01-07");
    expect(sameDay.createdIssues).toBe(0);

    // Sang ngày hôm sau quá ngày hạn -> tự động chuyển thành Issue
    const nextDay = await runDayRollover(project.id, "2026-01-08");
    expect(nextDay.createdIssues).toBe(1);

    const updated = await prisma.dailyCommitment.findUnique({ where: { id: dueToday.id } });
    expect(updated?.status).toBe("MISSED_CARRIED_OVER");
    const issues = await prisma.issue.findMany({ where: { sourceCommitmentId: dueToday.id } });
    expect(issues).toHaveLength(1);
    expect(issues[0].ticketId).toBe(ticket.id);
    expect(issues[0].title).toContain("2026-01-07");

    // Báo rủi ro gắn với cam kết -> tự kế thừa ticketId; tạo Issue gắn trực tiếp với Task
    const risk = await createRisk({
      projectId: project.id,
      sprintId: sprint.id,
      actorId: dev.id,
      ownerId: dev.id,
      commitmentId: dueToday.id,
      title: "Sandbox đối tác không ổn định",
      mitigationPlan: "Báo Tech Lead dùng mock trước",
    });
    expect(risk.commitmentId).toBe(dueToday.id);
    expect(risk.ticketId).toBe(ticket.id);

    const linkedIssue = await createUnplannedIssue({
      projectId: project.id,
      sprintId: sprint.id,
      actorId: dev.id,
      ownerId: dev.id,
      ticketId: ticket.id,
      title: "Lỗi ký HMAC webhook",
      severity: "BLOCKER",
    });
    expect(linkedIssue.ticketId).toBe(ticket.id);
  });

  it("đổi người làm ticket ở Backlog tự đồng bộ sang DailyCommitment và chờ người mới xác nhận", async () => {
    const { leader, dev, project, sprint } = await createBaseProject();
    const ticket = await createTicket({
      projectId: project.id,
      actorId: leader.id,
      title: "Task đồng bộ người làm",
      type: "TASK",
      sprintId: sprint.id,
      assigneeId: dev.id,
    });
    const commitment = await createCommitment({
      projectId: project.id,
      actorId: leader.id,
      ownerId: dev.id,
      title: "Task đồng bộ người làm",
      ticketId: ticket.id,
    });
    const before = await prisma.dailyCommitment.findUnique({
      where: { id: commitment.id },
      include: { dailyEntry: true },
    });
    const sessionId = before!.dailyEntry.sessionId;

    await updateTicket(ticket.id, leader.id, { assigneeId: leader.id });

    const moved = await prisma.dailyCommitment.findUnique({
      where: { id: commitment.id },
      include: { dailyEntry: true },
    });
    expect(moved?.ownerId).toBe(leader.id);
    expect(moved?.dailyEntry.memberId).toBe(leader.id);
    expect(moved?.dailyEntry.sessionId).toBe(sessionId);
    expect(moved?.acceptanceStatus).toBe("PENDING_ACCEPT");
    expect(moved?.acceptedAt).toBeNull();
  });

  it("việc nhiều ngày + xác nhận nhận việc + báo rủi ro xin gia hạn + Lead duyệt hạn mới", async () => {
    const { leader, dev, project, sprint } = await createBaseProject();
    const today = currentWorkDate(new Date(), new Set());
    const duePlus2 = addDays(today, 2);
    const duePlus3 = addDays(today, 3);

    // 1. Lead giao việc kéo dài 3 ngày (kèm tạo Task Board) -> trạng thái PENDING_ACCEPT
    const c = await createCommitment({
      projectId: project.id,
      actorId: leader.id,
      ownerId: dev.id,
      title: "Xây dựng module đồng bộ thanh toán",
      dueDate: duePlus2,
      createBoardTask: true,
    });
    expect(c.acceptanceStatus).toBe("PENDING_ACCEPT");
    expect(c.dueDate).toBe(duePlus2);
    expect(c.ticketId).toBeTruthy();

    // Sang ngày tiếp theo (chưa tới duePlus2) -> KHÔNG bị tự động chuyển sang Issue
    const midRollover = await runDayRollover(project.id, addDays(today, 1));
    expect(midRollover.createdIssues).toBe(0);

    // Lead không được tự bấm ACCEPT thay Dev
    await expect(updateCommitment(c.id, leader.id, { action: "ACCEPT" })).rejects.toMatchObject({
      status: 403,
    });

    // 2. Dev thấy rủi ro trước khi nhận -> báo Risk kèm xin gia hạn thêm 1 ngày (duePlus3)
    const risk = await createRisk({
      projectId: project.id,
      sprintId: sprint.id,
      actorId: dev.id,
      ownerId: dev.id,
      commitmentId: c.id,
      requestedDueDate: duePlus3,
      title: "Chưa rõ spec webhook nên cần thêm 1 ngày",
      mitigationPlan: "Chốt spec với Tech Lead sáng nay",
    });
    expect(risk.commitmentId).toBe(c.id);

    const negotiating = await prisma.dailyCommitment.findUnique({ where: { id: c.id } });
    expect(negotiating?.acceptanceStatus).toBe("NEGOTIATING");
    expect(negotiating?.requestedDueDate).toBe(duePlus3);

    // 3. Lead duyệt gia hạn -> dueDate & Ticket.targetDueDate nâng lên duePlus3, trạng thái thành ACCEPTED
    const approved = await updateCommitment(c.id, leader.id, { action: "APPROVE_EXTENSION" });
    expect(approved.acceptanceStatus).toBe("ACCEPTED");
    expect(approved.dueDate).toBe(duePlus3);
    expect(approved.requestedDueDate).toBeNull();

    const syncedTicket = await prisma.ticket.findUnique({ where: { id: c.ticketId! } });
    expect(syncedTicket?.targetDueDate).toBe(duePlus3);

    // 4. Quá hẳn hạn mới (duePlus3 + 1) mà vẫn chưa xong -> tự động nhảy sang Issue
    const lateRollover = await runDayRollover(project.id, addDays(duePlus3, 1));
    expect(lateRollover.createdIssues).toBeGreaterThanOrEqual(1);
    const afterLate = await prisma.dailyCommitment.findUnique({ where: { id: c.id } });
    expect(afterLate?.status).toBe("MISSED_CARRIED_OVER");

    // 5. Dev bấm xác nhận nhận việc trực tiếp trên 1 việc khác
    const c2 = await createCommitment({
      projectId: project.id,
      actorId: leader.id,
      ownerId: dev.id,
      title: "Fix bug CSS bảng",
    });
    expect(c2.acceptanceStatus).toBe("PENDING_ACCEPT");
    const accepted = await updateCommitment(c2.id, dev.id, { action: "ACCEPT" });
    expect(accepted.acceptanceStatus).toBe("ACCEPTED");
    expect(accepted.acceptedAt).not.toBeNull();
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
        sprintId: sprint.id,
      }),
    ).rejects.toMatchObject({ status: 403 });

    const created = await createTicket({
      projectId: project.id,
      actorId: po.id,
      title: "Ticket PO thêm",
      sprintId: sprint.id,
      acceptanceCriteria: ["Tiêu chí 1"],
    });
    expect(created.status).toBe("TODO");
    expect(created.code).toBe("SDH-01");
  });

  it("một task giao cho nhiều người: lưu TicketAssignee và đồng bộ DailyCommitment khi thêm/bớt người", async () => {
    const { leader, dev, project, sprint } = await createBaseProject();
    const ticket = await createTicket({
      projectId: project.id,
      actorId: leader.id,
      title: "Task chia nhiều người",
      sprintId: sprint.id,
      assigneeIds: [dev.id],
    });
    const commitment = await createCommitment({
      projectId: project.id,
      actorId: leader.id,
      ownerId: dev.id,
      title: "Task chia nhiều người",
      ticketId: ticket.id,
    });

    // Thêm Leader làm người thứ 2 -> có 2 assignee và tự tạo thêm commitment cho Leader
    const withTwo = await updateTicket(ticket.id, leader.id, { assigneeIds: [dev.id, leader.id] });
    expect(withTwo.assignees.map((a) => a.userId).sort()).toEqual([dev.id, leader.id].sort());
    const commitmentsTwo = await prisma.dailyCommitment.findMany({
      where: { ticketId: ticket.id, status: "PLANNED" },
      orderBy: { createdAt: "asc" },
    });
    expect(commitmentsTwo.map((item) => item.ownerId).sort()).toEqual([dev.id, leader.id].sort());

    // Bỏ Dev, chỉ còn Leader -> xóa commitment đang chờ của Dev
    const withOne = await updateTicket(ticket.id, leader.id, { assigneeIds: [leader.id] });
    expect(withOne.assignees.map((a) => a.userId)).toEqual([leader.id]);
    const commitmentsOne = await prisma.dailyCommitment.findMany({
      where: { ticketId: ticket.id, status: "PLANNED" },
    });
    expect(commitmentsOne).toHaveLength(1);
    expect(commitmentsOne[0].ownerId).toBe(leader.id);
    expect(commitmentsOne[0].id).not.toBe(commitment.id);
  });
});

describe("Cổng kiểm tra DONE của ticket", () => {
  it("chặn DONE khi AC chưa đạt hoặc PR chưa merge", async () => {
    const { po, project, sprint } = await createBaseProject();
    const ticket = await createTicket({
      projectId: project.id,
      actorId: po.id,
      title: "Ticket có AC",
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
