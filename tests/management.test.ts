import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { updateMemberRole } from "@/lib/domain/members";
import { deleteProject, updateProject } from "@/lib/domain/projects";
import { activateSprint, createSprint, deleteSprint, updateSprint } from "@/lib/domain/sprints";
import { createBaseProject, resetDatabase } from "./helpers";

beforeEach(async () => {
  await resetDatabase();
});

describe("CRUD Sprint", () => {
  it("tạo, sửa, chặn trùng tên/trùng thời gian; Developer bị 403", async () => {
    const { leader, dev, project } = await createBaseProject();

    const created = await createSprint({
      projectId: project.id,
      actorId: leader.id,
      name: "Sprint 2",
      goal: "Mục tiêu 2",
      startDate: "2026-01-12",
      endDate: "2026-01-18",
    });
    expect(created.status).toBe("PLANNED");
    expect(created.name).toBe("Sprint 2");

    await expect(
      createSprint({
        projectId: project.id,
        actorId: leader.id,
        name: "Sprint 3",
        startDate: "2026-01-10",
        endDate: "2026-01-12",
      }),
    ).rejects.toMatchObject({ status: 409 });

    await expect(
      createSprint({
        projectId: project.id,
        actorId: leader.id,
        name: "Sprint 1",
        startDate: "2026-02-01",
        endDate: "2026-02-07",
      }),
    ).rejects.toMatchObject({ status: 409 });

    const updated = await updateSprint({
      projectId: project.id,
      sprintId: created.id,
      actorId: leader.id,
      name: "Sprint 2 (sửa)",
      endDate: "2026-01-19",
    });
    expect(updated.name).toBe("Sprint 2 (sửa)");
    expect(updated.endDate).toBe("2026-01-19");

    await expect(
      createSprint({
        projectId: project.id,
        actorId: dev.id,
        name: "Sprint 4",
        startDate: "2026-03-01",
        endDate: "2026-03-07",
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("kích hoạt sprint, chặn xóa sprint đang chạy/có dữ liệu, xóa sprint trống", async () => {
    const { leader, dev, project, sprint } = await createBaseProject();
    const sprint2 = await createSprint({
      projectId: project.id,
      actorId: leader.id,
      name: "Sprint 2",
      startDate: "2026-01-12",
      endDate: "2026-01-18",
    });

    await expect(
      activateSprint({ projectId: project.id, sprintId: sprint2.id, actorId: dev.id }),
    ).rejects.toMatchObject({ status: 403 });

    const active = await activateSprint({
      projectId: project.id,
      sprintId: sprint2.id,
      actorId: leader.id,
    });
    expect(active.status).toBe("ACTIVE");
    expect((await prisma.sprint.findUniqueOrThrow({ where: { id: sprint.id } })).status).toBe("COMPLETED");

    await expect(
      deleteSprint({ projectId: project.id, sprintId: sprint2.id, actorId: leader.id }),
    ).rejects.toMatchObject({ status: 409 });

    const sprint3 = await createSprint({
      projectId: project.id,
      actorId: leader.id,
      name: "Sprint 3",
      startDate: "2026-01-19",
      endDate: "2026-01-25",
    });
    await prisma.ticket.create({
      data: {
        projectId: project.id,
        sprintId: sprint3.id,
        code: "T-1",
        title: "Ticket trong sprint",
        points: 2,
        status: "TODO",
      },
    });
    await expect(
      deleteSprint({ projectId: project.id, sprintId: sprint3.id, actorId: leader.id }),
    ).rejects.toMatchObject({ status: 409 });

    const sprint4 = await createSprint({
      projectId: project.id,
      actorId: leader.id,
      name: "Sprint 4",
      startDate: "2026-01-26",
      endDate: "2026-02-01",
    });
    await deleteSprint({ projectId: project.id, sprintId: sprint4.id, actorId: leader.id });
    expect(await prisma.sprint.findUnique({ where: { id: sprint4.id } })).toBeNull();
  });
});

describe("CRUD Dự án & vai trò thành viên", () => {
  it("sửa/xóa dự án: chỉ Leader/PO; xóa dự án vẫn giữ tài khoản", async () => {
    const { leader, dev, project } = await createBaseProject();

    const updated = await updateProject(project.id, leader.id, {
      name: "Dự án đổi tên",
      dailyTime: "09:00",
    });
    expect(updated.name).toBe("Dự án đổi tên");
    expect(updated.dailyTime).toBe("09:00");

    await expect(
      updateProject(project.id, dev.id, { name: "Không được sửa" }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(deleteProject(project.id, dev.id)).rejects.toMatchObject({ status: 403 });

    await deleteProject(project.id, leader.id);
    expect(await prisma.project.findUnique({ where: { id: project.id } })).toBeNull();
    expect(await prisma.user.findUnique({ where: { id: leader.id } })).not.toBeNull();
  });

  it("đổi vai trò thành viên: Leader/PO được; không tự đổi; Developer bị 403", async () => {
    const { leader, dev, project } = await createBaseProject();

    await expect(
      updateMemberRole({
        projectId: project.id,
        actorId: dev.id,
        memberId: leader.id,
        role: "DEVELOPER",
      }),
    ).rejects.toMatchObject({ status: 403 });

    const updated = await updateMemberRole({
      projectId: project.id,
      actorId: leader.id,
      memberId: dev.id,
      role: "PRODUCT_OWNER",
    });
    expect(updated.role).toBe("PRODUCT_OWNER");

    await expect(
      updateMemberRole({
        projectId: project.id,
        actorId: leader.id,
        memberId: leader.id,
        role: "DEVELOPER",
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
});
