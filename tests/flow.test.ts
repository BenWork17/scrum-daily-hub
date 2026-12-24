import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { checkInMember } from "@/lib/domain/daily";
import { advanceSprint } from "@/lib/domain/sprints";
import { createBaseProject, resetDatabase } from "./helpers";

beforeEach(async () => {
  await resetDatabase();
});

describe("Chuyển sprint", () => {
  it("Leader chuyển sang sprint kế tiếp; Developer bị 403", async () => {
    const { leader, dev, project, sprint } = await createBaseProject();
    await prisma.sprint.create({
      data: {
        projectId: project.id,
        name: "Sprint 2",
        goal: "Mục tiêu 2",
        startDate: "2026-01-12",
        endDate: "2026-01-18",
        status: "PLANNED",
      },
    });

    await expect(advanceSprint(project.id, dev.id)).rejects.toMatchObject({ status: 403 });

    const result = await advanceSprint(project.id, leader.id);
    expect(result.started.name).toBe("Sprint 2");

    const sprints = await prisma.sprint.findMany({
      where: { projectId: project.id },
      orderBy: { startDate: "asc" },
    });
    expect(sprints.find((s) => s.id === sprint.id)?.status).toBe("COMPLETED");
    expect(sprints.find((s) => s.name === "Sprint 2")?.status).toBe("ACTIVE");
  });
});

describe("Check-in Daily", () => {
  it("thành viên tự check-in được; Developer không check-in thay người khác; Leader thì được", async () => {
    const { leader, dev, project } = await createBaseProject();

    const entry = await checkInMember({ projectId: project.id, actorId: dev.id });
    expect(entry.checkedInAt).not.toBeNull();
    expect(entry.attendance).toBe("ON_TIME");

    await expect(
      checkInMember({ projectId: project.id, actorId: dev.id, memberId: leader.id }),
    ).rejects.toMatchObject({ status: 403 });

    const viaLeader = await checkInMember({
      projectId: project.id,
      actorId: leader.id,
      memberId: dev.id,
    });
    expect(viaLeader.checkedInAt).not.toBeNull();
  });
});
