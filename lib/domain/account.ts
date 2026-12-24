import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/domain/errors";
import { hashPassword, verifyPassword } from "@/lib/password";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Mỗi thành viên tự cập nhật thông tin cá nhân của tài khoản mình. */
export async function updateAccount(
  userId: string,
  input: { name?: string | null; email?: string | null; jobTitle?: string | null },
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new DomainError("Không tìm thấy tài khoản", 404);

  const data: { name?: string; jobTitle?: string | null } = {};

  if (input.name !== undefined && input.name !== null) {
    const name = input.name.trim();
    if (name.length < 2) throw new DomainError("Tên cần ít nhất 2 ký tự", 400);
    if (name.length > 80) throw new DomainError("Tên tối đa 80 ký tự", 400);
    data.name = name;
  }

  // Email đăng nhập là định danh cố định của tài khoản — không cho đổi để tránh trùng tài khoản.
  if (input.email !== undefined && input.email !== null) {
    const email = input.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw new DomainError("Email không hợp lệ", 400);
    if (email !== user.email) {
      throw new DomainError("Email đăng nhập được cố định, không thể thay đổi", 400);
    }
  }

  if (input.jobTitle !== undefined) {
    const jobTitle = (input.jobTitle ?? "").trim();
    if (jobTitle.length > 80) throw new DomainError("Chức danh tối đa 80 ký tự", 400);
    data.jobTitle = jobTitle || null;
  }

  if (Object.keys(data).length === 0) return user;
  return prisma.user.update({ where: { id: userId }, data });
}

/** Tự đổi mật khẩu: xác minh mật khẩu hiện tại, cập nhật và hủy các phiên đăng nhập khác. */
export async function changePassword(
  userId: string,
  input: {
    currentPassword?: string | null;
    newPassword?: string | null;
    keepSessionId?: string | null;
  },
) {
  const currentPassword = input.currentPassword ?? "";
  const newPassword = input.newPassword ?? "";

  if (!currentPassword) throw new DomainError("Cần nhập mật khẩu hiện tại", 400);
  if (newPassword.length < 6) throw new DomainError("Mật khẩu mới cần ít nhất 6 ký tự", 400);
  if (newPassword.length > 128) throw new DomainError("Mật khẩu mới tối đa 128 ký tự", 400);

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new DomainError("Không tìm thấy tài khoản", 404);

  if (!verifyPassword(currentPassword, user.passwordHash)) {
    throw new DomainError("Mật khẩu hiện tại không đúng", 400);
  }
  if (verifyPassword(newPassword, user.passwordHash)) {
    throw new DomainError("Mật khẩu mới cần khác mật khẩu hiện tại", 400);
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash: hashPassword(newPassword) },
    });
    await tx.appSession.deleteMany({
      where: {
        userId,
        ...(input.keepSessionId ? { id: { not: input.keepSessionId } } : {}),
      },
    });
  });

  return { ok: true };
}
