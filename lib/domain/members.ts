import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/domain/errors";
import { getMembership } from "@/lib/domain/rbac";
import { hashPassword } from "@/lib/password";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PROJECT_ROLES = ["LEADER", "DEVELOPER", "PRODUCT_OWNER"] as const;

/**
 * Leader/Product Owner thêm thành viên vào dự án.
 * Nếu email chưa có tài khoản, tạo tài khoản mới với mật khẩu tạm và trả về mật khẩu đó.
 */
export async function addProjectMember(input: {
  projectId: string;
  actorId: string;
  email?: string | null;
  name?: string | null;
  role?: string | null;
  password?: string | null;
}) {
  const actorMembership = await getMembership(input.actorId, input.projectId);
  if (!actorMembership) throw new DomainError("Bạn không phải thành viên dự án", 403);
  if (actorMembership.role !== "LEADER" && actorMembership.role !== "PRODUCT_OWNER") {
    throw new DomainError("Chỉ Leader hoặc Product Owner được thêm thành viên", 403);
  }

  const email = (input.email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) throw new DomainError("Email không hợp lệ", 400);

  const role = input.role && (PROJECT_ROLES as readonly string[]).includes(input.role) ? input.role : "DEVELOPER";

  const project = await prisma.project.findUnique({ where: { id: input.projectId } });
  if (!project) throw new DomainError("Không tìm thấy dự án", 404);

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    const existingMembership = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: input.projectId, userId: existingUser.id } },
    });
    if (existingMembership) {
      throw new DomainError("Người dùng này đã ở trong dự án", 409);
    }
    const count = await prisma.projectMember.count({ where: { projectId: input.projectId } });
    await prisma.projectMember.create({
      data: {
        projectId: input.projectId,
        userId: existingUser.id,
        role,
        sortOrder: count,
      },
    });
    return {
      user: { id: existingUser.id, name: existingUser.name, email: existingUser.email },
      createdUser: false,
      temporaryPassword: null,
    };
  }

  const name = (input.name ?? "").trim();
  if (name.length < 2) throw new DomainError("Cần nhập tên người dùng mới", 400);
  const password = (input.password ?? "").trim();
  if (password && password.length < 6) {
    throw new DomainError("Mật khẩu tạm cần ít nhất 6 ký tự", 400);
  }
  const temporaryPassword = password || randomBytes(6).toString("base64url");

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name,
        email,
        passwordHash: hashPassword(temporaryPassword),
      },
    });
    const count = await tx.projectMember.count({ where: { projectId: input.projectId } });
    await tx.projectMember.create({
      data: {
        projectId: input.projectId,
        userId: created.id,
        role,
        sortOrder: count,
      },
    });
    return created;
  });

  return {
    user: { id: user.id, name: user.name, email: user.email },
    createdUser: true,
    temporaryPassword,
  };
}

/** Leader/PO đổi vai trò thành viên trong dự án (không tự đổi vai trò của chính mình). */
export async function updateMemberRole(input: {
  projectId: string;
  actorId: string;
  memberId: string;
  role?: string | null;
}) {
  const actorMembership = await getMembership(input.actorId, input.projectId);
  if (!actorMembership) throw new DomainError("Bạn không phải thành viên dự án", 403);
  if (actorMembership.role !== "LEADER" && actorMembership.role !== "PRODUCT_OWNER") {
    throw new DomainError("Chỉ Leader hoặc Product Owner được đổi vai trò thành viên", 403);
  }
  if (input.actorId === input.memberId) {
    throw new DomainError("Không thể tự đổi vai trò của chính mình", 400);
  }
  if (!input.role || !(PROJECT_ROLES as readonly string[]).includes(input.role)) {
    throw new DomainError("Vai trò không hợp lệ", 400);
  }
  const target = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: input.projectId, userId: input.memberId } },
  });
  if (!target) throw new DomainError("Thành viên không thuộc dự án này", 404);
  if (target.role === input.role) return target;

  return prisma.projectMember.update({
    where: { id: target.id },
    data: { role: input.role },
  });
}

/**
 * Leader/PO xóa thành viên khỏi dự án. Tài khoản được giữ nguyên (không tạo trùng email
 * nếu thêm lại sau); dữ liệu lịch sử trong dự án vẫn còn, chỉ hủy phân công vai trò sprint của dự án này.
 */
export async function removeProjectMember(input: {
  projectId: string;
  actorId: string;
  memberId: string;
}) {
  const actorMembership = await getMembership(input.actorId, input.projectId);
  if (!actorMembership) throw new DomainError("Bạn không phải thành viên dự án", 403);
  if (actorMembership.role !== "LEADER" && actorMembership.role !== "PRODUCT_OWNER") {
    throw new DomainError("Chỉ Leader hoặc Product Owner được xóa thành viên", 403);
  }
  if (input.actorId === input.memberId) {
    throw new DomainError("Bạn không thể tự xóa mình khỏi dự án; hãy nhờ Leader/PO khác", 400);
  }

  const target = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: input.projectId, userId: input.memberId } },
  });
  if (!target) throw new DomainError("Thành viên không thuộc dự án này", 404);

  const sprints = await prisma.sprint.findMany({
    where: { projectId: input.projectId },
    select: { id: true },
  });
  const sprintIds = sprints.map((sprint) => sprint.id);

  await prisma.$transaction(async (tx) => {
    if (sprintIds.length > 0) {
      await tx.sprintRoleAssignment.deleteMany({
        where: { userId: input.memberId, sprintId: { in: sprintIds } },
      });
    }
    await tx.projectMember.delete({ where: { id: target.id } });
  });

  return { removedUserId: target.userId };
}

/**
 * Leader/PO cấp lại mật khẩu tạm cho một thành viên của dự án.
 * Các phiên đăng nhập cũ của thành viên đó bị hủy (trừ phiên hiện tại nếu tự cấp lại cho mình).
 */
export async function resetMemberPassword(input: {
  projectId: string;
  actorId: string;
  memberId: string;
  keepSessionId?: string | null;
}) {
  const actorMembership = await getMembership(input.actorId, input.projectId);
  if (!actorMembership) throw new DomainError("Bạn không phải thành viên dự án", 403);
  if (actorMembership.role !== "LEADER" && actorMembership.role !== "PRODUCT_OWNER") {
    throw new DomainError("Chỉ Leader hoặc Product Owner được cấp lại mật khẩu", 403);
  }

  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: input.projectId, userId: input.memberId } },
    include: { user: true },
  });
  if (!membership) {
    throw new DomainError("Thành viên không thuộc dự án này", 404);
  }

  const temporaryPassword = randomBytes(6).toString("base64url");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: input.memberId },
      data: { passwordHash: hashPassword(temporaryPassword) },
    });
    await tx.appSession.deleteMany({
      where: {
        userId: input.memberId,
        ...(input.keepSessionId ? { id: { not: input.keepSessionId } } : {}),
      },
    });
  });

  return {
    user: {
      id: membership.user.id,
      name: membership.user.name,
      email: membership.user.email,
    },
    temporaryPassword,
  };
}
