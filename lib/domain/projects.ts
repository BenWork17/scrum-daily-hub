import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/domain/errors";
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
