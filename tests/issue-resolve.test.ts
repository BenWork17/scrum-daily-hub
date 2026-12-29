import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { getDailyBoardData } from "@/lib/domain/daily-data";
import { updateIssue } from "@/lib/domain/issues";
import { runDayRollover } from "@/lib/domain/rollover";
import { addDays, currentWorkDate } from "@/lib/working-time";
import type { WorkspaceContext } from "@/lib/domain/workspace";
import { createBaseProject, resetDatabase } from "./helpers";

function makeCtx(
  userId: string,
  membershipRole: string,
  project: { id: string; name: string; startDate: string; endDate: string },
  sprint: { id: string; name: string; goal: string; startDate: string; endDate: string; status: string },
  today: string,
): WorkspaceContext {
  return {
    userId,
    project: {
      ...project,
      dailyTime: "08:30",
      weeklyTime: "16:00",
      workStart: "08:30",
      lunchStart: "12:00",
      lunchEnd: "13:30",
      workEnd: "17:30",
    },
    sprint,
    membershipRole,
    roleLabel: membershipRole,
    today,
    holidays: [],
    sprintDay: 1,
    sprintLength: 7,
    scrumMasterName: null,
    qualityOwnerName: null,
  };
}

describe("Xử lý Issue quá hạn đưa công việc về Đã xong", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("bấm Đã xử lý Issue tự động hoàn thành cam kết nguồn và hiện ở cột Đã xong", async () => {
    const { project, sprint, dev } = await createBaseProject();
    const today = currentWorkDate(new Date(), new Set());
    const yesterday = addDays(today, -1);

    const session = await prisma.dailySession.create({
      data: { sprintId: sprint.id, date: yesterday },
    });
    const entry = await prisma.dailyEntry.create({
      data: { sessionId: session.id, memberId: dev.id },
    });
    const commitment = await prisma.dailyCommitment.create({
      data: {
        dailyEntryId: entry.id,
        ownerId: dev.id,
        workDate: yesterday,
        dueDate: yesterday,
        title: "[S1-01] Việc quá hạn",
        status: "PLANNED",
        acceptanceStatus: "ACCEPTED",
      },
    });

    const rollover = await runDayRollover(project.id, today);
    expect(rollover.createdIssues).toBeGreaterThanOrEqual(1);

    const issue = await prisma.issue.findUniqueOrThrow({
      where: { sourceCommitmentId: commitment.id },
    });
    const resolved = await updateIssue(issue.id, dev.id, { status: "RESOLVED" });
    expect(resolved.status).toBe("RESOLVED");

    const updatedCommitment = await prisma.dailyCommitment.findUniqueOrThrow({
      where: { id: commitment.id },
    });
    expect(updatedCommitment.status).toBe("COMPLETED");
    expect(updatedCommitment.completedAt).not.toBeNull();

    const board = await getDailyBoardData(
      makeCtx(dev.id, "DEVELOPER", project, sprint, today),
      today,
    );
    const devMember = board.members.find((member) => member.id === dev.id);
    expect(devMember?.done.some((item) => item.title.includes("Việc quá hạn"))).toBe(true);
    expect(devMember?.issues.some((item) => item.id === issue.id)).toBe(false);
  });
});
