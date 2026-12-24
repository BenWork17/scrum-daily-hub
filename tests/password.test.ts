import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { resetMemberPassword } from "@/lib/domain/members";
import { verifyPassword } from "@/lib/password";
import { createBaseProject, resetDatabase } from "./helpers";

beforeEach(async () => {
  await resetDatabase();
});

describe("Cấp lại mật khẩu thành viên", () => {
  it("Leader cấp lại mật khẩu mới, mật khẩu cũ không còn dùng được và phiên cũ bị hủy", async () => {
    const { leader, dev, project } = await createBaseProject();

    await prisma.appSession.create({
      data: { id: "dev-old-session", userId: dev.id, expiresAt: new Date(Date.now() + 60_000) },
    });

    await expect(
      resetMemberPassword({ projectId: project.id, actorId: dev.id, memberId: leader.id }),
    ).rejects.toMatchObject({ status: 403 });

    const result = await resetMemberPassword({
      projectId: project.id,
      actorId: leader.id,
      memberId: dev.id,
    });

    const user = await prisma.user.findUniqueOrThrow({ where: { id: dev.id } });
    expect(verifyPassword(result.temporaryPassword, user.passwordHash)).toBe(true);
    expect(await prisma.appSession.findUnique({ where: { id: "dev-old-session" } })).toBeNull();
  });
});
