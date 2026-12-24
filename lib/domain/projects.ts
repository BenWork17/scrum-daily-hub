import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/domain/errors";
import { getMembership } from "@/lib/domain/rbac";
import { addDays, currentWorkDate, formatDate, parseDate } from "@/lib/working-time";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  return formatDate(parseDate(value)) === value;
}

function validTime(value: string, fallback: string): string {
  return TIME_RE.test(value) ? value : fallback;
}

/**
 * Leader tạo dự án mới: tự tạo các sprint theo tuần (sprint đầu ACTIVE) và gán người tạo làm Leader.
 * Không sinh dữ liệu mẫu — thành viên và công việc do Leader thêm sau.
 */
export async function createProject(input: {
  actorId: string;
  name?: string | null;
  startDate?: string | null;
  weeks?: number | string | null;
  dailyTime?: string | null;
  weeklyTime?: string | null;
  sprintGoal?: string | null;
}) {
  const name = (input.name ?? "").trim();
  if (name.length < 2) throw new DomainError("Tên dự án cần ít nhất 2 ký tự", 400);
  if (name.length > 80) throw new DomainError("Tên dự án tối đa 80 ký tự", 400);

  const startDate = (input.startDate ?? "").trim() || currentWorkDate(new Date(), new Set());
  if (!validDate(startDate)) throw new DomainError("Ngày bắt đầu không hợp lệ (YYYY-MM-DD)", 400);

  const weeks = Number(input.weeks ?? 6);
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 26) {
    throw new DomainError("Số tuần phải là số nguyên từ 1 đến 26", 400);
  }

  const dailyTime = validTime((input.dailyTime ?? "").trim(), "08:30");
  const weeklyTime = validTime((input.weeklyTime ?? "").trim(), "16:00");
  const goal = (input.sprintGoal ?? "").trim();

  const project = await prisma.project.create({
    data: {
      name,
      startDate,
      endDate: addDays(startDate, weeks * 7 - 1),
      dailyTime,
      weeklyTime,
    },
  });

  await prisma.projectMember.create({
    data: { projectId: project.id, userId: input.actorId, role: "LEADER", sortOrder: 0 },
  });

  for (let index = 0; index < weeks; index++) {
    const sprintStart = addDays(startDate, index * 7);
    await prisma.sprint.create({
      data: {
        projectId: project.id,
        name: `Sprint ${index + 1}`,
        goal: index === 0 ? goal || "Mục tiêu sprint đầu tiên" : "Chưa đặt mục tiêu",
        startDate: sprintStart,
        endDate: addDays(sprintStart, 6),
        status: index === 0 ? "ACTIVE" : "PLANNED",
      },
    });
  }

  return project;
}

async function assertProjectManager(projectId: string, actorId: string) {
  const membership = await getMembership(actorId, projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);
  if (membership.role !== "LEADER" && membership.role !== "PRODUCT_OWNER") {
    throw new DomainError("Chỉ Leader hoặc Product Owner được sửa/xóa dự án", 403);
  }
}

/** Leader/PO sửa thông tin dự án. */
export async function updateProject(
  projectId: string,
  actorId: string,
  input: {
    name?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    dailyTime?: string | null;
    weeklyTime?: string | null;
  },
) {
  await assertProjectManager(projectId, actorId);
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw new DomainError("Không tìm thấy dự án", 404);

  const data: {
    name?: string;
    startDate?: string;
    endDate?: string;
    dailyTime?: string;
    weeklyTime?: string;
  } = {};

  if (input.name !== undefined && input.name !== null) {
    const name = input.name.trim();
    if (name.length < 2) throw new DomainError("Tên dự án cần ít nhất 2 ký tự", 400);
    if (name.length > 80) throw new DomainError("Tên dự án tối đa 80 ký tự", 400);
    data.name = name;
  }

  const startDate = input.startDate !== undefined && input.startDate !== null ? input.startDate.trim() : project.startDate;
  const endDate = input.endDate !== undefined && input.endDate !== null ? input.endDate.trim() : project.endDate;
  if (!validDate(startDate) || !validDate(endDate)) {
    throw new DomainError("Ngày dự án không hợp lệ (YYYY-MM-DD)", 400);
  }
  if (startDate > endDate) throw new DomainError("Ngày bắt đầu phải trước ngày kết thúc", 400);
  if (startDate !== project.startDate) data.startDate = startDate;
  if (endDate !== project.endDate) data.endDate = endDate;

  if (input.dailyTime !== undefined && input.dailyTime !== null) {
    if (!TIME_RE.test(input.dailyTime)) throw new DomainError("Giờ họp Daily không hợp lệ (HH:mm)", 400);
    data.dailyTime = input.dailyTime;
  }
  if (input.weeklyTime !== undefined && input.weeklyTime !== null) {
    if (!TIME_RE.test(input.weeklyTime)) throw new DomainError("Giờ họp cuối tuần không hợp lệ (HH:mm)", 400);
    data.weeklyTime = input.weeklyTime;
  }

  if (Object.keys(data).length === 0) return project;
  return prisma.project.update({ where: { id: projectId }, data });
}

/** Leader/PO xóa dự án (xóa luôn dữ liệu thuộc dự án; tài khoản thành viên được giữ). */
export async function deleteProject(projectId: string, actorId: string) {
  await assertProjectManager(projectId, actorId);
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true } });
  if (!project) throw new DomainError("Không tìm thấy dự án", 404);
  await prisma.project.delete({ where: { id: projectId } });
  return { ok: true };
}
