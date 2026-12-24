import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/domain/errors";
import { canManageDaily, getMembership } from "@/lib/domain/rbac";
import { formatDate, parseDate } from "@/lib/working-time";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  return formatDate(parseDate(value)) === value;
}

function normalizeName(name?: string | null): string {
  const value = (name ?? "").trim();
  if (value.length < 2) throw new DomainError("Tên sprint cần ít nhất 2 ký tự", 400);
  if (value.length > 80) throw new DomainError("Tên sprint tối đa 80 ký tự", 400);
  return value;
}

function normalizeGoal(goal?: string | null): string {
  const value = (goal ?? "").trim();
  if (value.length > 300) throw new DomainError("Mục tiêu sprint tối đa 300 ký tự", 400);
  return value || "Chưa đặt mục tiêu";
}

function assertDates(startDate: string, endDate: string) {
  if (!validDate(startDate) || !validDate(endDate)) {
    throw new DomainError("Ngày sprint không hợp lệ (YYYY-MM-DD)", 400);
  }
  if (startDate > endDate) throw new DomainError("Ngày bắt đầu phải trước ngày kết thúc", 400);
}

async function assertCanManageSprints(projectId: string, actorId: string) {
  const membership = await getMembership(actorId, projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);
  if (membership.role === "LEADER" || membership.role === "PRODUCT_OWNER") return membership;
  const active = await prisma.sprint.findFirst({
    where: { projectId, status: "ACTIVE" },
    orderBy: { startDate: "asc" },
  });
  if (active && (await canManageDaily(actorId, projectId, active.id))) return membership;
  throw new DomainError("Chỉ Leader, Product Owner hoặc Scrum Master được quản lý sprint", 403);
}

async function assertUniqueName(projectId: string, name: string, excludeId?: string) {
  const rows = await prisma.sprint.findMany({ where: { projectId }, select: { id: true, name: true } });
  const conflict = rows.find(
    (row) => row.id !== excludeId && row.name.trim().toLowerCase() === name.toLowerCase(),
  );
  if (conflict) throw new DomainError(`Đã có sprint tên "${conflict.name}"`, 409);
}

async function assertNoOverlap(projectId: string, startDate: string, endDate: string, excludeId?: string) {
  const conflict = await prisma.sprint.findFirst({
    where: {
      projectId,
      ...(excludeId ? { id: { not: excludeId } } : {}),
      AND: [{ startDate: { lte: endDate } }, { endDate: { gte: startDate } }],
    },
    orderBy: { startDate: "asc" },
  });
  if (conflict) {
    throw new DomainError(`Thời gian sprint bị trùng với ${conflict.name} (${conflict.startDate} – ${conflict.endDate})`, 409);
  }
}

export async function getActiveSprint(projectId: string, today: string) {
  const byStatus = await prisma.sprint.findFirst({
    where: { projectId, status: "ACTIVE" },
    orderBy: { startDate: "asc" },
  });
  if (byStatus) return byStatus;
  const byDate = await prisma.sprint.findFirst({
    where: { projectId, startDate: { lte: today }, endDate: { gte: today } },
    orderBy: { startDate: "asc" },
  });
  if (byDate) return byDate;
  return prisma.sprint.findFirst({
    where: { projectId },
    orderBy: { startDate: "desc" },
  });
}

export async function getPreviousSprint(projectId: string, startDate: string) {
  return prisma.sprint.findFirst({
    where: { projectId, startDate: { lt: startDate } },
    orderBy: { startDate: "desc" },
  });
}

export async function getNextSprint(projectId: string, startDate: string) {
  return prisma.sprint.findFirst({
    where: { projectId, startDate: { gt: startDate } },
    orderBy: { startDate: "asc" },
  });
}

/** Leader/PO tạo sprint mới. Sprint đầu tiên (nếu dự án chưa có active) sẽ tự ACTIVE. */
export async function createSprint(input: {
  projectId: string;
  actorId: string;
  name?: string | null;
  goal?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}) {
  await assertCanManageSprints(input.projectId, input.actorId);
  const name = normalizeName(input.name);
  const startDate = (input.startDate ?? "").trim();
  const endDate = (input.endDate ?? "").trim();
  assertDates(startDate, endDate);
  await assertUniqueName(input.projectId, name);
  await assertNoOverlap(input.projectId, startDate, endDate);

  const active = await prisma.sprint.findFirst({
    where: { projectId: input.projectId, status: "ACTIVE" },
    select: { id: true },
  });

  return prisma.sprint.create({
    data: {
      projectId: input.projectId,
      name,
      goal: normalizeGoal(input.goal),
      startDate,
      endDate,
      status: active ? "PLANNED" : "ACTIVE",
    },
  });
}

/** Leader/PO/SM sửa thông tin sprint (không đổi trạng thái tại đây). */
export async function updateSprint(input: {
  projectId: string;
  sprintId: string;
  actorId: string;
  name?: string | null;
  goal?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}) {
  await assertCanManageSprints(input.projectId, input.actorId);
  const sprint = await prisma.sprint.findUnique({ where: { id: input.sprintId } });
  if (!sprint || sprint.projectId !== input.projectId) {
    throw new DomainError("Không tìm thấy sprint trong dự án", 404);
  }

  const data: { name?: string; goal?: string; startDate?: string; endDate?: string } = {};
  if (input.name !== undefined && input.name !== null) {
    const name = normalizeName(input.name);
    await assertUniqueName(input.projectId, name, sprint.id);
    data.name = name;
  }
  if (input.goal !== undefined && input.goal !== null) data.goal = normalizeGoal(input.goal);
  const startDate = input.startDate !== undefined && input.startDate !== null ? input.startDate.trim() : sprint.startDate;
  const endDate = input.endDate !== undefined && input.endDate !== null ? input.endDate.trim() : sprint.endDate;
  if (startDate !== sprint.startDate || endDate !== sprint.endDate) {
    assertDates(startDate, endDate);
    await assertNoOverlap(input.projectId, startDate, endDate, sprint.id);
    data.startDate = startDate;
    data.endDate = endDate;
  }

  if (Object.keys(data).length === 0) return sprint;
  return prisma.sprint.update({ where: { id: sprint.id }, data });
}

/** Xóa sprint chưa có dữ liệu (không xóa sprint đang chạy để tránh mất Daily/Board hiện tại). */
export async function deleteSprint(input: { projectId: string; sprintId: string; actorId: string }) {
  await assertCanManageSprints(input.projectId, input.actorId);
  const sprint = await prisma.sprint.findUnique({ where: { id: input.sprintId } });
  if (!sprint || sprint.projectId !== input.projectId) {
    throw new DomainError("Không tìm thấy sprint trong dự án", 404);
  }
  if (sprint.status === "ACTIVE") {
    throw new DomainError("Không thể xóa sprint đang chạy. Hãy kích hoạt sprint khác trước", 409);
  }

  const [tickets, sessions, risks, issues, retros, actions] = await Promise.all([
    prisma.ticket.count({ where: { sprintId: sprint.id } }),
    prisma.dailySession.count({ where: { sprintId: sprint.id } }),
    prisma.risk.count({ where: { sprintId: sprint.id } }),
    prisma.issue.count({ where: { sprintId: sprint.id } }),
    prisma.retroSession.count({ where: { sprintId: sprint.id } }),
    prisma.retroActionItem.count({ where: { sprintId: sprint.id } }),
  ]);
  const total = tickets + sessions + risks + issues + retros + actions;
  if (total > 0) {
    throw new DomainError("Sprint đang có dữ liệu (ticket/Daily/Risk/Issue/Retro). Hãy chuyển hoặc xóa dữ liệu trước", 409);
  }

  await prisma.sprint.delete({ where: { id: sprint.id } });
  return { ok: true };
}

/** Kích hoạt một sprint dự kiến; sprint đang chạy trước đó chuyển thành đã kết thúc. */
export async function activateSprint(input: { projectId: string; sprintId: string; actorId: string }) {
  await assertCanManageSprints(input.projectId, input.actorId);
  const sprint = await prisma.sprint.findUnique({ where: { id: input.sprintId } });
  if (!sprint || sprint.projectId !== input.projectId) {
    throw new DomainError("Không tìm thấy sprint trong dự án", 404);
  }
  if (sprint.status === "ACTIVE") return sprint;
  if (sprint.status !== "PLANNED") {
    throw new DomainError("Chỉ có thể kích hoạt sprint đang ở trạng thái dự kiến", 409);
  }

  return prisma.$transaction(async (tx) => {
    await tx.sprint.updateMany({
      where: { projectId: input.projectId, status: "ACTIVE" },
      data: { status: "COMPLETED" },
    });
    return tx.sprint.update({ where: { id: sprint.id }, data: { status: "ACTIVE" } });
  });
}

/** Leader/PO/SM kết thúc sprint đang chạy và kích hoạt sprint kế tiếp (PLANNED → ACTIVE). */
export async function advanceSprint(projectId: string, actorId: string) {
  const membership = await getMembership(actorId, projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);

  const active = await prisma.sprint.findFirst({
    where: { projectId, status: "ACTIVE" },
    orderBy: { startDate: "asc" },
  });
  if (!active) throw new DomainError("Không có sprint đang chạy", 400);

  const allowed = await canManageDaily(actorId, projectId, active.id);
  if (!allowed) {
    throw new DomainError("Chỉ Leader, Product Owner hoặc Scrum Master được chuyển sprint", 403);
  }

  const next = await prisma.sprint.findFirst({
    where: { projectId, status: "PLANNED", startDate: { gt: active.startDate } },
    orderBy: { startDate: "asc" },
  });
  if (!next) throw new DomainError("Không còn sprint kế tiếp để chuyển sang", 409);

  const [completed, started] = await prisma.$transaction([
    prisma.sprint.update({ where: { id: active.id }, data: { status: "COMPLETED" } }),
    prisma.sprint.update({ where: { id: next.id }, data: { status: "ACTIVE" } }),
  ]);

  return {
    completed: { id: completed.id, name: completed.name },
    started: { id: started.id, name: started.name },
  };
}
