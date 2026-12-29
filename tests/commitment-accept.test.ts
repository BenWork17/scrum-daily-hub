import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createCommitment } from "@/lib/domain/commitments";
import { checkInMember } from "@/lib/domain/daily";
import { getDailyBoardData } from "@/lib/domain/daily-data";
import { updateCommitment } from "@/lib/domain/issues";
import { currentWorkDate } from "@/lib/working-time";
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

describe("Dev xác nhận nhận việc, hoàn tác và khóa ô tick hoàn thành", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("khóa ô tick cho tới khi Dev nhận việc và cho phép hoàn tác về PENDING_ACCEPT", async () => {
    const { leader, dev, project, sprint } = await createBaseProject();
    const today = currentWorkDate(new Date(), new Set());

    const c = await createCommitment({
      projectId: project.id,
      actorId: leader.id,
      ownerId: dev.id,
      title: "Việc giao từ Leader",
    });
    expect(c.acceptanceStatus).toBe("PENDING_ACCEPT");

    // Khi chưa nhận việc: không được tick hoàn thành và không có nút hoàn tác nhận việc
    const pendingBoard = await getDailyBoardData(
      makeCtx(dev.id, "DEVELOPER", project, sprint, today),
      today
    );
    const pendingDev = pendingBoard.members.find((m) => m.id === dev.id);
    const pendingItem = pendingDev?.commitments.find((item) => item.id === c.id);
    expect(pendingItem?.canAccept).toBe(true);
    expect(pendingItem?.canToggle).toBe(false);
    expect(pendingItem?.canRevertAccept).toBe(false);

    await expect(
      updateCommitment(c.id, dev.id, { status: "COMPLETED" })
    ).rejects.toMatchObject({ status: 409 });

    // Dev bấm nhận việc -> ACCEPTED -> ô tick hiện và được phép tick; nút hoàn tác cũng khả dụng
    const accepted = await updateCommitment(c.id, dev.id, { action: "ACCEPT" });
    expect(accepted.acceptanceStatus).toBe("ACCEPTED");
    expect(accepted.acceptedAt).not.toBeNull();

    const acceptedBoard = await getDailyBoardData(
      makeCtx(dev.id, "DEVELOPER", project, sprint, today),
      today
    );
    const acceptedDev = acceptedBoard.members.find((m) => m.id === dev.id);
    const acceptedItem = acceptedDev?.commitments.find((item) => item.id === c.id);
    expect(acceptedItem?.canToggle).toBe(true);
    expect(acceptedItem?.canRevertAccept).toBe(true);

    // Bấm nhầm nhận việc -> UNACCEPT đưa về PENDING_ACCEPT ban đầu
    const reverted = await updateCommitment(c.id, dev.id, { action: "UNACCEPT" });
    expect(reverted.acceptanceStatus).toBe("PENDING_ACCEPT");
    expect(reverted.acceptedAt).toBeNull();

    // Sau khi nhận lại và tick hoàn thành thì không cho UNACCEPT nữa
    await updateCommitment(c.id, dev.id, { action: "ACCEPT" });
    const completed = await updateCommitment(c.id, dev.id, { status: "COMPLETED" });
    expect(completed.status).toBe("COMPLETED");
    await expect(
      updateCommitment(c.id, dev.id, { action: "UNACCEPT" })
    ).rejects.toMatchObject({ status: 409 });
  });

  it("dev tự check-in chỉ đánh dấu đúng 1 người, không lan sang thành viên khác", async () => {
    const { leader, dev, project, sprint } = await createBaseProject();
    const today = currentWorkDate(new Date(), new Set());

    await checkInMember({ projectId: project.id, actorId: dev.id, memberId: dev.id });

    const board = await getDailyBoardData(
      makeCtx(leader.id, "LEADER", project, sprint, today),
      today,
    );
    expect(board.stats.attendance).toBe(1);
    expect(board.members.find((m) => m.id === dev.id)?.checkedInLabel).not.toBeNull();
    expect(board.members.find((m) => m.id === leader.id)?.checkedInLabel).toBeNull();
  });
});
