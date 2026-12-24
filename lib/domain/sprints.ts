import { prisma } from "@/lib/prisma";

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
