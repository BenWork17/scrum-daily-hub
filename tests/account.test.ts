import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { changePassword, updateAccount } from "@/lib/domain/account";
import { hashPassword, verifyPassword } from "@/lib/password";
import { resetDatabase } from "./helpers";

beforeEach(async () => {
  await resetDatabase();
});

describe("Tài khoản cá nhân", () => {
  it("cập nhật tên/chức danh; không cho đổi email đăng nhập (tránh tạo tài khoản trùng)", async () => {
    const a = await prisma.user.create({
      data: { name: "A", email: "a@test.local", passwordHash: "x" },
    });

    const updated = await updateAccount(a.id, { name: "A Mới", jobTitle: "Developer" });
    expect(updated.name).toBe("A Mới");
    expect(updated.email).toBe("a@test.local");
    expect(updated.jobTitle).toBe("Developer");

    await expect(updateAccount(a.id, { email: "other@test.local" })).rejects.toMatchObject({
      status: 400,
    });
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: a.id } });
    expect(stored.email).toBe("a@test.local");
    expect(await prisma.user.count({ where: { email: "other@test.local" } })).toBe(0);
  });

  it("đổi mật khẩu: chặn mật khẩu hiện tại sai; đổi thành công thì hủy phiên khác", async () => {
    const user = await prisma.user.create({
      data: { name: "C", email: "c@test.local", passwordHash: hashPassword("OldPass1") },
    });
    await prisma.appSession.createMany({
      data: [
        { id: "keep-session", userId: user.id, expiresAt: new Date(Date.now() + 600_000) },
        { id: "other-session", userId: user.id, expiresAt: new Date(Date.now() + 600_000) },
      ],
    });

    await expect(
      changePassword(user.id, { currentPassword: "WrongPass", newPassword: "NewPass1" }),
    ).rejects.toMatchObject({ status: 400 });

    await changePassword(user.id, {
      currentPassword: "OldPass1",
      newPassword: "NewPass1",
      keepSessionId: "keep-session",
    });

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(verifyPassword("NewPass1", updated.passwordHash)).toBe(true);
    expect(verifyPassword("OldPass1", updated.passwordHash)).toBe(false);
    expect(await prisma.appSession.findUnique({ where: { id: "other-session" } })).toBeNull();
    expect(await prisma.appSession.findUnique({ where: { id: "keep-session" } })).not.toBeNull();
  });
});
