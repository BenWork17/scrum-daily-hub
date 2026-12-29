import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createTicket, deleteTicket, reorderBoardTickets, updateTicket } from "@/lib/domain/tickets";
import { createBaseProject, resetDatabase } from "./helpers";

beforeEach(async () => {
  await resetDatabase();
});

describe("CRUD Ticket (UI/Leader)", () => {
  it("sửa nội dung, người làm, AC (thêm/xóa/tick đạt), PR; DONE khi AC/PR đủ", async () => {
    const { po, leader, dev, project, sprint } = await createBaseProject();
    const ticket = await createTicket({
      projectId: project.id,
      actorId: po.id,
      title: "Ticket gốc",
      sprintId: sprint.id,
      assigneeId: dev.id,
      acceptanceCriteria: ["Tiêu chí A", "Tiêu chí B"],
    });
    const acA = ticket.acceptanceCriteria.find((ac) => ac.text === "Tiêu chí A")!;

    const updated = await updateTicket(ticket.id, po.id, {
      title: "Ticket đã sửa",
      description: "Mô tả mới",
      type: "TASK",
      assigneeId: leader.id,
      targetDueDate: "2026-01-30",
      prUrl: "https://github.com/kaopiz/scrum-daily-hub/pull/99",
      prStatus: "MERGED",
      acceptanceCriteria: [
        { id: acA.id, text: "Tiêu chí A", passed: true },
        { text: "Tiêu chí C", passed: false },
      ],
    });

    expect(updated.title).toBe("Ticket đã sửa");
    expect(updated.description).toBe("Mô tả mới");
    expect(updated.type).toBe("TASK");
    expect(updated.assigneeId).toBe(leader.id);
    expect(updated.assignees.map((a) => a.userId)).toEqual([leader.id]);
    expect(updated.targetDueDate).toBe("2026-01-30");
    expect(updated.prStatus).toBe("MERGED");
    expect(updated.prOpenedAt).not.toBeNull();
    expect(updated.acceptanceCriteria.map((ac) => `${ac.text}:${ac.passed}`).sort()).toEqual([
      "Tiêu chí A:true",
      "Tiêu chí C:false",
    ]);

    await expect(updateTicket(ticket.id, po.id, { status: "DONE" })).rejects.toMatchObject({
      status: 409,
    });

    const acC = updated.acceptanceCriteria.find((ac) => ac.text === "Tiêu chí C")!;
    const done = await updateTicket(ticket.id, po.id, {
      status: "DONE",
      acceptanceCriteria: [
        { id: acA.id, text: "Tiêu chí A", passed: true },
        { id: acC.id, text: "Tiêu chí C", passed: true },
      ],
    });
    expect(done.status).toBe("DONE");
    expect(done.doneAt).not.toBeNull();
  });

  it("khóa phạm vi sprint: Developer không được đưa ticket vào/ra sprint đang chạy; Leader và PO thì được", async () => {
    const { po, leader, dev, project, sprint } = await createBaseProject();
    const backlogTicket = await createTicket({
      projectId: project.id,
      actorId: leader.id,
      title: "Ticket Backlog",
    });

    await expect(
      updateTicket(backlogTicket.id, dev.id, { sprintId: sprint.id }),
    ).rejects.toMatchObject({ status: 403 });

    const movedInByLeader = await updateTicket(backlogTicket.id, leader.id, { sprintId: sprint.id });
    expect(movedInByLeader.sprintId).toBe(sprint.id);
    expect(movedInByLeader.status).toBe("TODO");

    await expect(
      updateTicket(movedInByLeader.id, dev.id, { sprintId: null }),
    ).rejects.toMatchObject({ status: 403 });

    const movedOutByPo = await updateTicket(movedInByLeader.id, po.id, { sprintId: null });
    expect(movedOutByPo.sprintId).toBeNull();
    expect(movedOutByPo.status).toBe("BACKLOG");

    const createdInActiveByLeader = await createTicket({
      projectId: project.id,
      actorId: leader.id,
      title: "Ticket Leader thêm thẳng vào sprint đang chạy",
      sprintId: sprint.id,
    });
    expect(createdInActiveByLeader.sprintId).toBe(sprint.id);
    expect(createdInActiveByLeader.status).toBe("TODO");
  });

  it("giao ticket trong sprint đang chạy tự tạo DailyCommitment hôm nay cho Dev thấy ở Daily", async () => {
    const { leader, dev, project, sprint } = await createBaseProject();
    const ticket = await createTicket({
      projectId: project.id,
      actorId: leader.id,
      title: "Việc giao cho Dev hiện trên Daily",
      sprintId: sprint.id,
      assigneeIds: [dev.id],
    });

    const commitments = await prisma.dailyCommitment.findMany({
      where: { ticketId: ticket.id, ownerId: dev.id, status: "PLANNED" },
    });
    expect(commitments).toHaveLength(1);
    expect(commitments[0].acceptanceStatus).toBe("PENDING_ACCEPT");
  });

  it("xóa ticket: chỉ Leader/PO; ticket biến mất khỏi DB", async () => {
    const { leader, dev, project } = await createBaseProject();
    const ticket = await createTicket({
      projectId: project.id,
      actorId: leader.id,
      title: "Ticket để xóa",
    });

    await expect(deleteTicket(ticket.id, dev.id)).rejects.toMatchObject({ status: 403 });
    await deleteTicket(ticket.id, leader.id);
    expect(await prisma.ticket.findUnique({ where: { id: ticket.id } })).toBeNull();
  });

  it("kéo thả Sprint Board: lưu thứ tự order và chặn kéo sang DONE nếu thiếu AC/PR", async () => {
    const { leader, dev, project, sprint } = await createBaseProject();
    const t1 = await createTicket({
      projectId: project.id,
      actorId: leader.id,
      title: "Card 1",
      type: "TASK",
      sprintId: sprint.id,
      acceptanceCriteria: ["AC 1"],
    });
    const t2 = await createTicket({
      projectId: project.id,
      actorId: leader.id,
      title: "Card 2",
      type: "IMPROVEMENT",
      sprintId: sprint.id,
      acceptanceCriteria: ["AC 2"],
    });

    // Kéo t2 lên trên t1 trong cột IN_PROGRESS
    await reorderBoardTickets({
      projectId: project.id,
      sprintId: sprint.id,
      actorId: dev.id,
      ticketId: t1.id,
      targetStatus: "IN_PROGRESS",
      orderedTicketIds: [t1.id],
    });
    await reorderBoardTickets({
      projectId: project.id,
      sprintId: sprint.id,
      actorId: dev.id,
      ticketId: t2.id,
      targetStatus: "IN_PROGRESS",
      orderedTicketIds: [t2.id, t1.id],
    });

    const inProgress = await prisma.ticket.findMany({
      where: { projectId: project.id, sprintId: sprint.id, status: "IN_PROGRESS" },
      orderBy: [{ order: "asc" }, { code: "asc" }],
    });
    expect(inProgress.map((t) => t.id)).toEqual([t2.id, t1.id]);

    // Chặn kéo sang DONE khi AC chưa pass
    await expect(
      reorderBoardTickets({
        projectId: project.id,
        sprintId: sprint.id,
        actorId: dev.id,
        ticketId: t2.id,
        targetStatus: "DONE",
        orderedTicketIds: [t2.id],
      }),
    ).rejects.toMatchObject({ status: 409 });

    // Pass AC cho t2 (IMPROVEMENT không cần PR) -> kéo sang DONE thành công
    await updateTicket(t2.id, dev.id, {
      passedAcId: t2.acceptanceCriteria[0].id,
      passed: true,
    });
    const movedDone = await reorderBoardTickets({
      projectId: project.id,
      sprintId: sprint.id,
      actorId: dev.id,
      ticketId: t2.id,
      targetStatus: "DONE",
      orderedTicketIds: [t2.id],
    });
    expect(movedDone.status).toBe("DONE");
    const dbT2 = await prisma.ticket.findUnique({ where: { id: t2.id } });
    expect(dbT2?.status).toBe("DONE");
    expect(dbT2?.doneAt).not.toBeNull();
  });
});
