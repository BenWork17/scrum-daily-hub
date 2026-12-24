import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createCommitment, deleteCommitment } from "@/lib/domain/commitments";
import { addProjectMember } from "@/lib/domain/members";
import { createProject } from "@/lib/domain/projects";
import { verifyPassword } from "@/lib/password";
import { createBaseProject, resetDatabase } from "./helpers";

beforeEach(async () => {
  await resetDatabase();
});

describe("Tạo dự án (onboarding)", () => {
  it("người tạo thành Leader, tự sinh sprint theo tuần, Sprint 1 ACTIVE, không có dữ liệu mẫu", async () => {
    const user = await prisma.user.create({
      data: { name: "Leader Mới", email: "leader-new@test.local", passwordHash: "x" },
    });

    const project = await createProject({
      actorId: user.id,
      name: "Dự án Alpha",
      startDate: "2026-02-02",
      weeks: 3,
      sprintGoal: "Mục tiêu đầu tiên",
    });

    const membership = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: project.id, userId: user.id } },
    });
    expect(membership?.role).toBe("LEADER");

    const sprints = await prisma.sprint.findMany({
      where: { projectId: project.id },
      orderBy: { startDate: "asc" },
    });
    expect(sprints.map((s) => s.name)).toEqual(["Sprint 1", "Sprint 2", "Sprint 3"]);
    expect(sprints[0].status).toBe("ACTIVE");
    expect(sprints[1].status).toBe("PLANNED");
    expect(sprints[0].goal).toBe("Mục tiêu đầu tiên");
    expect(project.endDate).toBe("2026-02-22");

    expect(await prisma.ticket.count({ where: { projectId: project.id } })).toBe(0);
    expect(await prisma.risk.count({ where: { projectId: project.id } })).toBe(0);
    expect(await prisma.issue.count({ where: { projectId: project.id } })).toBe(0);
  });
});

describe("Thành viên dự án", () => {
  it("Leader thêm thành viên mới: tạo tài khoản với mật khẩu tạm; người không phải Leader/PO bị 403", async () => {
    const { leader, dev, project } = await createBaseProject();

    const result = await addProjectMember({
      projectId: project.id,
      actorId: leader.id,
      email: "newmember@test.local",
      name: "Thành Viên Mới",
      role: "DEVELOPER",
    });
    expect(result.createdUser).toBe(true);
    expect(result.temporaryPassword).toBeTruthy();

    const created = await prisma.user.findUniqueOrThrow({ where: { email: "newmember@test.local" } });
    expect(verifyPassword(result.temporaryPassword as string, created.passwordHash)).toBe(true);
    const membership = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: project.id, userId: created.id } },
    });
    expect(membership?.role).toBe("DEVELOPER");

    await expect(
      addProjectMember({
        projectId: project.id,
        actorId: dev.id,
        email: "another@test.local",
        name: "Người Khác",
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("thêm email đã có tài khoản thì chỉ tạo membership", async () => {
    const { po, leader, project } = await createBaseProject();
    const outsider = await prisma.user.create({
      data: { name: "Người Ngoài", email: "outsider@test.local", passwordHash: "x" },
    });

    const result = await addProjectMember({
      projectId: project.id,
      actorId: leader.id,
      email: outsider.email,
      role: "PRODUCT_OWNER",
    });
    expect(result.createdUser).toBe(false);
    expect(result.temporaryPassword).toBeNull();
    const membership = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: project.id, userId: outsider.id } },
    });
    expect(membership?.role).toBe("PRODUCT_OWNER");

    await expect(
      addProjectMember({ projectId: project.id, actorId: leader.id, email: po.email }),
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe("Leader giao việc Daily", () => {
  it("Leader giao việc cho Developer; Developer không được giao cho người khác nhưng tự thêm cho mình được", async () => {
    const { leader, dev, project, sprint } = await createBaseProject();

    const created = await createCommitment({
      projectId: project.id,
      actorId: leader.id,
      ownerId: dev.id,
      title: "Hoàn thành API đăng nhập",
      targetTime: "16:00",
    });
    expect(created.status).toBe("PLANNED");
    expect(created.targetTime).toBe("16:00");
    expect(created.ownerId).toBe(dev.id);

    const session = await prisma.dailySession.findFirst({
      where: { sprintId: sprint.id, date: created.workDate },
    });
    expect(session).not.toBeNull();

    await expect(
      createCommitment({
        projectId: project.id,
        actorId: dev.id,
        ownerId: leader.id,
        title: "Giao nhầm cho người khác",
      }),
    ).rejects.toMatchObject({ status: 403 });

    const selfAssigned = await createCommitment({
      projectId: project.id,
      actorId: dev.id,
      ownerId: dev.id,
      title: "Tự thêm việc cho mình",
    });
    expect(selfAssigned.ownerId).toBe(dev.id);
  });

  it("xóa được cam kết khi chưa sinh Issue", async () => {
    const { leader, dev, project } = await createBaseProject();
    const created = await createCommitment({
      projectId: project.id,
      actorId: leader.id,
      ownerId: dev.id,
      title: "Việc giao nhầm",
    });

    await deleteCommitment(created.id, leader.id);
    expect(await prisma.dailyCommitment.findUnique({ where: { id: created.id } })).toBeNull();
  });
});
