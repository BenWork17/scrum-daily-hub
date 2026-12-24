import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { addProjectMember, removeProjectMember } from "@/lib/domain/members";
import { createBaseProject, resetDatabase } from "./helpers";

beforeEach(async () => {
  await resetDatabase();
});

describe("Xóa thành viên khỏi dự án", () => {
  it("Leader xóa được Developer khỏi dự án; tài khoản vẫn giữ; xóa luôn phân công vai trò sprint", async () => {
    const { leader, dev, project, sprint } = await createBaseProject();
    await prisma.sprintRoleAssignment.create({
      data: { sprintId: sprint.id, userId: dev.id, role: "SCRUM_MASTER" },
    });

    await removeProjectMember({ projectId: project.id, actorId: leader.id, memberId: dev.id });

    expect(
      await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: project.id, userId: dev.id } },
      }),
    ).toBeNull();
    expect(await prisma.user.findUnique({ where: { id: dev.id } })).not.toBeNull();
    expect(
      await prisma.sprintRoleAssignment.findMany({
        where: { sprintId: sprint.id, userId: dev.id },
      }),
    ).toHaveLength(0);
  });

  it("Developer không được xóa; Leader không tự xóa mình; thêm lại bằng email (khác hoa/thường) không tạo tài khoản trùng", async () => {
    const { leader, dev, project } = await createBaseProject();

    await expect(
      removeProjectMember({ projectId: project.id, actorId: dev.id, memberId: leader.id }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      removeProjectMember({ projectId: project.id, actorId: leader.id, memberId: leader.id }),
    ).rejects.toMatchObject({ status: 400 });

    await removeProjectMember({ projectId: project.id, actorId: leader.id, memberId: dev.id });
    const usersBefore = await prisma.user.count();

    const result = await addProjectMember({
      projectId: project.id,
      actorId: leader.id,
      email: dev.email.toUpperCase(),
      role: "DEVELOPER",
    });

    expect(result.createdUser).toBe(false);
    expect(result.user.id).toBe(dev.id);
    expect(await prisma.user.count()).toBe(usersBefore);
    expect(
      await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: project.id, userId: dev.id } },
      }),
    ).not.toBeNull();
  });
});
