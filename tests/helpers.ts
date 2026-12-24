import { prisma } from "@/lib/prisma";

export async function resetDatabase() {
  await prisma.issueEvent.deleteMany();
  await prisma.retroVote.deleteMany();
  await prisma.retroCard.deleteMany();
  await prisma.retroSession.deleteMany();
  await prisma.retroActionItem.deleteMany();
  await prisma.issue.deleteMany();
  await prisma.risk.deleteMany();
  await prisma.parkingLotItem.deleteMany();
  await prisma.dailyCommitment.deleteMany();
  await prisma.dailyEntry.deleteMany();
  await prisma.dailySession.deleteMany();
  await prisma.rolloverRun.deleteMany();
  await prisma.acceptanceCriterion.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.sprintRoleAssignment.deleteMany();
  await prisma.sprint.deleteMany();
  await prisma.holiday.deleteMany();
  await prisma.projectMember.deleteMany();
  await prisma.project.deleteMany();
  await prisma.appSession.deleteMany();
  await prisma.user.deleteMany();
}

export async function createBaseProject() {
  const [po, leader, dev] = await Promise.all([
    prisma.user.create({ data: { name: "PO", email: "po@test.local", passwordHash: "x" } }),
    prisma.user.create({ data: { name: "Leader", email: "leader@test.local", passwordHash: "x" } }),
    prisma.user.create({ data: { name: "Dev", email: "dev@test.local", passwordHash: "x" } }),
  ]);

  const project = await prisma.project.create({
    data: {
      name: "Test Project",
      startDate: "2026-01-01",
      endDate: "2026-02-01",
    },
  });

  await prisma.projectMember.createMany({
    data: [
      { projectId: project.id, userId: po.id, role: "PRODUCT_OWNER", sortOrder: 0 },
      { projectId: project.id, userId: leader.id, role: "LEADER", sortOrder: 1 },
      { projectId: project.id, userId: dev.id, role: "DEVELOPER", sortOrder: 2 },
    ],
  });

  const sprint = await prisma.sprint.create({
    data: {
      projectId: project.id,
      name: "Sprint 1",
      goal: "Test goal",
      startDate: "2026-01-05",
      endDate: "2026-01-11",
      status: "ACTIVE",
    },
  });

  return { po, leader, dev, project, sprint };
}
