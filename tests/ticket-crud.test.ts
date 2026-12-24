import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createTicket, deleteTicket, updateTicket } from "@/lib/domain/tickets";
import { createBaseProject, resetDatabase } from "./helpers";

beforeEach(async () => {
  await resetDatabase();
});

describe("CRUD Ticket (UI/Leader)", () => {
  it("sửa nội dung, điểm, người làm, AC (thêm/xóa/tick đạt), PR; DONE khi AC/PR đủ", async () => {
    const { po, leader, dev, project, sprint } = await createBaseProject();
    const ticket = await createTicket({
      projectId: project.id,
      actorId: po.id,
      title: "Ticket gốc",
      points: 3,
      sprintId: sprint.id,
      assigneeId: dev.id,
      acceptanceCriteria: ["Tiêu chí A", "Tiêu chí B"],
    });
    const acA = ticket.acceptanceCriteria.find((ac) => ac.text === "Tiêu chí A")!;

    const updated = await updateTicket(ticket.id, po.id, {
      title: "Ticket đã sửa",
      description: "Mô tả mới",
      type: "TASK",
      points: 5,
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
    expect(updated.points).toBe(5);
    expect(updated.assigneeId).toBe(leader.id);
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

  it("khóa phạm vi sprint: Developer không được đưa ticket vào/ra sprint đang chạy; PO thì được", async () => {
    const { po, dev, project, sprint } = await createBaseProject();
    const backlogTicket = await createTicket({
      projectId: project.id,
      actorId: po.id,
      title: "Ticket Backlog",
      points: 2,
    });

    await expect(
      updateTicket(backlogTicket.id, dev.id, { sprintId: sprint.id }),
    ).rejects.toMatchObject({ status: 403 });

    const movedIn = await updateTicket(backlogTicket.id, po.id, { sprintId: sprint.id });
    expect(movedIn.sprintId).toBe(sprint.id);
    expect(movedIn.status).toBe("TODO");

    await expect(
      updateTicket(movedIn.id, dev.id, { sprintId: null }),
    ).rejects.toMatchObject({ status: 403 });

    const movedOut = await updateTicket(movedIn.id, po.id, { sprintId: null });
    expect(movedOut.sprintId).toBeNull();
    expect(movedOut.status).toBe("BACKLOG");
  });

  it("xóa ticket: chỉ Leader/PO; ticket biến mất khỏi DB", async () => {
    const { leader, dev, project } = await createBaseProject();
    const ticket = await createTicket({
      projectId: project.id,
      actorId: leader.id,
      title: "Ticket để xóa",
      points: 1,
    });

    await expect(deleteTicket(ticket.id, dev.id)).rejects.toMatchObject({ status: 403 });
    await deleteTicket(ticket.id, leader.id);
    expect(await prisma.ticket.findUnique({ where: { id: ticket.id } })).toBeNull();
  });
});
