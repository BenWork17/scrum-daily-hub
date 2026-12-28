import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createCommitment } from "@/lib/domain/commitments";
import { getDailyBoardData, getDailyShareBoardData } from "@/lib/domain/daily-data";
import {
  createDailyShareToken,
  formatMentorDailySummary,
  isValidDateParam,
  verifyDailyShareToken,
} from "@/lib/domain/daily-share";
import { createRisk, updateRiskStatus } from "@/lib/domain/risks";
import type { WorkspaceContext } from "@/lib/domain/workspace";
import { createBaseProject, resetDatabase } from "./helpers";

function makeCtx(
  userId: string,
  membershipRole: string,
  project: { id: string; name: string; startDate: string; endDate: string },
  sprint: { id: string; name: string; goal: string; startDate: string; endDate: string; status: string },
  today: string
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

describe("daily share & mentor summary", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("validates date params and HMAC share tokens", () => {
    expect(isValidDateParam("2026-12-25")).toBe(true);
    expect(isValidDateParam("2026-02-30")).toBe(false);
    expect(isValidDateParam("25-12-2026")).toBe(false);

    const token = createDailyShareToken("proj-1");
    expect(verifyDailyShareToken("proj-1", token)).toBe(true);
    expect(verifyDailyShareToken("proj-2", token)).toBe(false);
    expect(verifyDailyShareToken("proj-1", "invalid-token")).toBe(false);
  });

  it("exposes shareToken and mentor summary only to LEADER role", async () => {
    const { project, sprint, po, leader, dev } = await createBaseProject();
    const today = sprint.startDate;

    const session = await prisma.dailySession.create({
      data: { sprintId: sprint.id, date: today },
    });
    const devEntry = await prisma.dailyEntry.create({
      data: { sessionId: session.id, memberId: dev.id },
    });
    await prisma.dailyCommitment.create({
      data: {
        dailyEntryId: devEntry.id,
        ownerId: dev.id,
        workDate: today,
        dueDate: today,
        title: "Việc chưa nhận từ Lead",
        status: "PLANNED",
        acceptanceStatus: "PENDING_ACCEPT",
      },
    });
    await prisma.dailyCommitment.create({
      data: {
        dailyEntryId: devEntry.id,
        ownerId: dev.id,
        workDate: today,
        dueDate: today,
        title: "Việc Dev đã nhận và chưa xong",
        status: "PLANNED",
        acceptanceStatus: "ACCEPTED",
        acceptedAt: new Date(),
      },
    });
    await prisma.dailyCommitment.create({
      data: {
        dailyEntryId: devEntry.id,
        ownerId: dev.id,
        workDate: today,
        dueDate: today,
        title: "Việc Dev đã nhận và đã xong",
        status: "COMPLETED",
        acceptanceStatus: "ACCEPTED",
        acceptedAt: new Date(),
        completedAt: new Date(),
      },
    });

    const [leaderBoard, devBoard, poBoard] = await Promise.all([
      getDailyBoardData(makeCtx(leader.id, "LEADER", project, sprint, today)),
      getDailyBoardData(makeCtx(dev.id, "DEVELOPER", project, sprint, today)),
      getDailyBoardData(makeCtx(po.id, "PRODUCT_OWNER", project, sprint, today)),
    ]);

    expect(leaderBoard.isLeader).toBe(true);
    expect(leaderBoard.shareToken).toBeTruthy();

    expect(devBoard.isLeader).toBe(false);
    expect(devBoard.shareToken).toBeNull();

    expect(poBoard.isLeader).toBe(false);
    expect(poBoard.shareToken).toBeNull();

    const summary = formatMentorDailySummary(
      leaderBoard,
      `https://scrum-daily-hub.vercel.app/share/daily?project=${project.id}&date=${leaderBoard.today}&token=${leaderBoard.shareToken}`
    );
    expect(summary).toContain("📋 [DAILY] Test Project");
    expect(summary).toContain("🔗 Xem chi tiết: https://scrum-daily-hub.vercel.app/share/daily");
    expect(summary).toContain("1️⃣ Tổng quan hôm nay");
    expect(summary).toContain("2️⃣ Việc của team hôm nay");
    expect(summary).toContain("3️⃣ Rủi ro (chưa xảy ra — đang theo dõi)");
    expect(summary).toContain("4️⃣ Vấn đề / Blocker (đã xảy ra — cần lưu ý hoặc nhờ mentor hỗ trợ)");
    expect(summary).toContain("Việc Dev đã nhận hôm nay: 2 việc (1 xong, 1 chưa xong)");
    expect(summary).toContain("[Chưa xong] Việc Dev đã nhận và chưa xong");
    expect(summary).toContain("[Đã xong] Việc Dev đã nhận và đã xong");
    expect(summary).not.toContain("Việc chưa nhận từ Lead");

    const shared = await getDailyShareBoardData(project.id, leaderBoard.today);
    expect(shared).not.toBeNull();
    expect(shared?.isLeader).toBe(false);
    expect(shared?.canManage).toBe(false);
    expect(shared?.shareToken).toBeNull();
  });

  it("syncs Daily commitment to Sprint Board when createBoardTask=true and supports closing risks", async () => {
    const { leader, dev, project, sprint } = await createBaseProject();

    const commitment = await createCommitment({
      projectId: project.id,
      actorId: leader.id,
      ownerId: dev.id,
      title: "Hoàn thành màn hình báo cáo",
      createBoardTask: true,
    });
    expect(commitment.ticketId).toBeTruthy();

    const boardTicket = await prisma.ticket.findUnique({ where: { id: commitment.ticketId! } });
    expect(boardTicket).not.toBeNull();
    expect(boardTicket?.sprintId).toBe(sprint.id);
    expect(boardTicket?.assigneeId).toBe(dev.id);
    expect(boardTicket?.status).toBe("TODO");

    const risk = await createRisk({
      projectId: project.id,
      sprintId: sprint.id,
      actorId: dev.id,
      ownerId: dev.id,
      title: "Chậm API bên thứ 3",
      mitigationPlan: "Chuẩn bị mock trước",
    });

    const closed = await updateRiskStatus(risk.id, dev.id, "MITIGATED");
    expect(closed.status).toBe("MITIGATED");
  });
});
