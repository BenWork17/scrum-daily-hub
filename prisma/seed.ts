import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../lib/password";
import {
  addDays,
  currentWorkDate,
  DEFAULT_SCHEDULE,
  isWorkingDay,
  parseDate,
  previousWorkingDay,
  subtractWorkingMinutes,
  weekdayOf,
} from "../lib/working-time";

const prisma = new PrismaClient();
const DEMO_PASSWORD = "123456";

function atTime(dateStr: string, time: string): Date {
  const [h, m] = time.split(":").map(Number);
  const d = parseDate(dateStr);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

async function clean() {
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

async function main() {
  await clean();

  const now = new Date();
  const holidayData = [{ date: "2027-01-01", name: "Tết Dương lịch" }];
  const holidays = new Set(holidayData.map((h) => h.date));

  // Mốc dữ liệu mẫu: tuần hiện tại là Sprint 1 (Thứ Hai → Chủ Nhật).
  const today = currentWorkDate(now, holidays);
  const monday = addDays(today, -(weekdayOf(today) - 1));
  const sprint1Start = monday;
  const sprint1End = addDays(monday, 6);
  const previousDay = previousWorkingDay(today, holidays);

  // ---------- Users ----------
  const passwordHash = hashPassword(DEMO_PASSWORD);
  const userSpec = [
    { key: "mentor", name: "Mentor (Product Owner)", email: "mentor@scrum.local", jobTitle: "Product Owner / Mentor" },
    { key: "bao", name: "Phan Gia Bảo", email: "bao@scrum.local", jobTitle: "Team Leader" },
    { key: "chuong", name: "Nguyễn Văn Chương", email: "chuong@scrum.local", jobTitle: "Developer" },
    { key: "huy", name: "Nguyễn Đình Huy", email: "huy@scrum.local", jobTitle: "Developer" },
    { key: "minh", name: "Lê Minh", email: "minh@scrum.local", jobTitle: "Developer" },
    { key: "nam", name: "Nguyễn Bá Nam", email: "nam@scrum.local", jobTitle: "Developer" },
  ] as const;

  const users: Record<string, { id: string; name: string }> = {};
  for (const spec of userSpec) {
    const user = await prisma.user.create({
      data: {
        name: spec.name,
        email: spec.email,
        passwordHash,
        jobTitle: spec.jobTitle,
      },
    });
    users[spec.key] = { id: user.id, name: user.name };
  }

  // ---------- Project & members ----------
  const projectStart = addDays(sprint1Start, -7);
  const projectEnd = addDays(sprint1Start, 34);
  const project = await prisma.project.create({
    data: {
      name: "Scrum Daily Hub",
      startDate: projectStart,
      endDate: projectEnd,
      dailyTime: "08:30",
      weeklyTime: "16:00",
      links: JSON.stringify({ git: "https://github.com/kaopiz/scrum-daily-hub", chat: "#scrum-daily" }),
      holidays: { create: holidayData },
    },
  });

  const memberSpec: Array<{ key: string; role: string; sortOrder: number }> = [
    { key: "mentor", role: "PRODUCT_OWNER", sortOrder: 0 },
    { key: "bao", role: "LEADER", sortOrder: 1 },
    { key: "chuong", role: "DEVELOPER", sortOrder: 2 },
    { key: "huy", role: "DEVELOPER", sortOrder: 3 },
    { key: "minh", role: "DEVELOPER", sortOrder: 4 },
    { key: "nam", role: "DEVELOPER", sortOrder: 5 },
  ];
  for (const m of memberSpec) {
    await prisma.projectMember.create({
      data: { projectId: project.id, userId: users[m.key].id, role: m.role, sortOrder: m.sortOrder },
    });
  }

  // ---------- Sprints ----------
  const sprintSpec = [
    { name: "Sprint 0", start: addDays(sprint1Start, -7), end: addDays(sprint1Start, -1), status: "COMPLETED", goal: "Chuẩn bị nền tảng kỹ thuật và quy trình Daily.", sm: "nam", qa: "minh" },
    { name: "Sprint 1", start: sprint1Start, end: sprint1End, status: "ACTIVE", goal: "Hoàn thành luồng Daily 5 cột và tự động chuyển Risk → Issue.", sm: "chuong", qa: "huy" },
    { name: "Sprint 2", start: addDays(sprint1Start, 7), end: addDays(sprint1Start, 13), status: "PLANNED", goal: "Ổn định luồng PR review và báo cáo quy trình.", sm: "huy", qa: "minh" },
    { name: "Sprint 3", start: addDays(sprint1Start, 14), end: addDays(sprint1Start, 20), status: "PLANNED", goal: "Hoàn thiện Backlog & Planning.", sm: "minh", qa: "nam" },
    { name: "Sprint 4", start: addDays(sprint1Start, 21), end: addDays(sprint1Start, 27), status: "PLANNED", goal: "Hoàn thiện Demo & Retro.", sm: "nam", qa: "chuong" },
    { name: "Sprint 5", start: addDays(sprint1Start, 28), end: addDays(sprint1Start, 34), status: "PLANNED", goal: "Chạy thử toàn bộ chu trình và chốt cải tiến.", sm: "chuong", qa: "huy" },
  ] as const;

  const sprints: Record<string, { id: string; startDate: string; endDate: string }> = {};
  for (const spec of sprintSpec) {
    const sprint = await prisma.sprint.create({
      data: {
        projectId: project.id,
        name: spec.name,
        goal: spec.goal,
        startDate: spec.start,
        endDate: spec.end,
        status: spec.status,
      },
    });
    sprints[spec.name] = { id: sprint.id, startDate: sprint.startDate, endDate: sprint.endDate };
    await prisma.sprintRoleAssignment.create({
      data: { sprintId: sprint.id, userId: users[spec.sm].id, role: "SCRUM_MASTER" },
    });
    await prisma.sprintRoleAssignment.create({
      data: { sprintId: sprint.id, userId: users[spec.qa].id, role: "QUALITY_OWNER" },
    });
  }
  const sprint0 = sprints["Sprint 0"];
  const sprint1 = sprints["Sprint 1"];

  // ---------- Tickets ----------
  const prOpened = (minutesAgo: number) => subtractWorkingMinutes(now, minutesAgo, holidays, DEFAULT_SCHEDULE);
  const doneYesterday = atTime(addDays(today, -1), "16:30");

  async function makeTicket(input: {
    code: string;
    title: string;
    sprintId?: string | null;
    status: string;
    points: number;
    assigneeId?: string | null;
    reviewerId?: string | null;
    type?: string;
    requiresPr?: boolean;
    prStatus?: string | null;
    prUrl?: string | null;
    prOpenedAt?: Date | null;
    prReviewedAt?: Date | null;
    targetDueDate?: string | null;
    description?: string | null;
    doneAt?: Date | null;
    ac?: Array<{ text: string; passed?: boolean }>;
  }) {
    const { ac = [], ...rest } = input;
    return prisma.ticket.create({
      data: {
        projectId: project.id,
        code: input.code,
        title: input.title,
        description: input.description ?? null,
        type: input.type ?? "STORY",
        status: input.status,
        points: input.points,
        sprintId: input.sprintId ?? null,
        assigneeId: input.assigneeId ?? null,
        reviewerId: input.reviewerId ?? null,
        requiresPr: input.requiresPr ?? true,
        prStatus: input.prStatus ?? null,
        prUrl: input.prUrl ?? null,
        prOpenedAt: input.prOpenedAt ?? null,
        prReviewedAt: input.prReviewedAt ?? null,
        targetDueDate: input.targetDueDate ?? null,
        doneAt: input.doneAt ?? null,
        acceptanceCriteria: {
          create: ac.map((item, index) => ({ text: item.text, passed: item.passed ?? false, order: index })),
        },
      },
    });
  }

  // Sprint 0 — đã hoàn thành
  await makeTicket({
    code: "SDH-05", title: "Thiết lập dự án Next.js + Prisma", sprintId: sprint0.id, status: "DONE", points: 3,
    assigneeId: users.bao.id, reviewerId: users.chuong.id, prStatus: "MERGED",
    prUrl: "https://github.com/kaopiz/scrum-daily-hub/pull/12", prOpenedAt: prOpened(520), prReviewedAt: prOpened(470),
    doneAt: atTime(sprint0.endDate, "16:00"),
    ac: [{ text: "Khởi tạo Next.js + TypeScript", passed: true }, { text: "Prisma kết nối SQLite", passed: true }, { text: "Lệnh dev và build chạy được", passed: true }],
  });
  await makeTicket({
    code: "SDH-07", title: "Kết nối SQLite + Prisma", sprintId: sprint0.id, status: "DONE", points: 2,
    assigneeId: users.nam.id, reviewerId: users.huy.id, prStatus: "MERGED",
    prUrl: "https://github.com/kaopiz/scrum-daily-hub/pull/14", prOpenedAt: prOpened(430), prReviewedAt: prOpened(400),
    doneAt: atTime(sprint0.endDate, "15:00"),
    ac: [{ text: "Schema Prisma chạy được", passed: true }, { text: "Seed dữ liệu mẫu", passed: true }],
  });
  await makeTicket({
    code: "SDH-08", title: "Dựng layout bảng Daily", sprintId: sprint0.id, status: "DONE", points: 2,
    assigneeId: users.chuong.id, reviewerId: users.bao.id, prStatus: "MERGED",
    prUrl: "https://github.com/kaopiz/scrum-daily-hub/pull/16", prOpenedAt: prOpened(380), prReviewedAt: prOpened(350),
    doneAt: atTime(sprint0.endDate, "14:00"),
    ac: [{ text: "Bố cục 5 cột", passed: true }, { text: "Cuộn ngang trên màn nhỏ", passed: true }],
  });

  // Sprint 1 — đang chạy
  await makeTicket({
    code: "SDH-09", title: "Chốt schema Risk/Issue", sprintId: sprint1.id, status: "DONE", points: 2,
    assigneeId: users.bao.id, reviewerId: users.chuong.id, prStatus: "MERGED",
    prUrl: "https://github.com/kaopiz/scrum-daily-hub/pull/15", prOpenedAt: prOpened(500), prReviewedAt: prOpened(470),
    doneAt: atTime(addDays(today, -1), "15:30"),
    ac: [{ text: "Risk và Issue tách riêng", passed: true }, { text: "Issue có originType", passed: true }, { text: "Không cho chuyển ngược Issue → Risk", passed: true }],
  });
  await makeTicket({
    code: "SDH-10", title: "Thiết kế sidebar & điều hướng", sprintId: sprint1.id, status: "DONE", points: 1,
    assigneeId: users.minh.id, reviewerId: users.bao.id, prStatus: "MERGED",
    prUrl: "https://github.com/kaopiz/scrum-daily-hub/pull/16", prOpenedAt: prOpened(400), prReviewedAt: prOpened(370),
    doneAt: atTime(addDays(today, -1), "11:00"),
    ac: [{ text: "Sidebar 5 mục chính", passed: true }, { text: "Responsive cơ bản", passed: true }],
  });
  await makeTicket({
    code: "SDH-12", title: "API chuyển Risk → Issue", sprintId: sprint1.id, status: "IN_PROGRESS", points: 3,
    assigneeId: users.bao.id, reviewerId: users.chuong.id, prStatus: "OPEN",
    prUrl: "https://github.com/kaopiz/scrum-daily-hub/pull/18", prOpenedAt: prOpened(90),
    targetDueDate: sprint1.endDate,
    ac: [{ text: "Chặn chuyển rủi ro đã đóng", passed: true }, { text: "Ghi IssueEvent", passed: true }, { text: "Kiểm tra quyền thành viên", passed: false }],
  });
  await makeTicket({
    code: "SDH-13", title: "Bảng Daily 5 cột responsive", sprintId: sprint1.id, status: "IN_REVIEW", points: 5,
    assigneeId: users.chuong.id, reviewerId: users.bao.id, prStatus: "OPEN",
    prUrl: "https://github.com/kaopiz/scrum-daily-hub/pull/21", prOpenedAt: prOpened(290),
    targetDueDate: sprint1.endDate,
    ac: [{ text: "Đủ 5 cột", passed: true }, { text: "Rủi ro và Vấn đề tách màu", passed: true }, { text: "Bộ lọc theo Issue/Risk", passed: true }, { text: "Cuộn ngang dưới 1100px", passed: true }],
  });
  await makeTicket({
    code: "SDH-14", title: "Tạo User Story kèm tiêu chí AC", sprintId: sprint1.id, status: "TODO", points: 2,
    assigneeId: users.minh.id, targetDueDate: sprint1.endDate,
    ac: [{ text: "Form tạo story", passed: false }, { text: "Danh sách AC", passed: false }, { text: "Cảnh báo thiếu AC", passed: false }],
  });
  await makeTicket({
    code: "SDH-16", title: "Seed dữ liệu 6 tuần", sprintId: sprint1.id, status: "IN_PROGRESS", points: 2,
    assigneeId: users.nam.id, targetDueDate: sprint1.endDate,
    ac: [{ text: "5 thành viên + Mentor", passed: true }, { text: "Lịch sprint 6 tuần", passed: false }],
  });
  await makeTicket({
    code: "SDH-17", title: "Retro 3 cột + bỏ phiếu", sprintId: sprint1.id, status: "TODO", points: 3,
    assigneeId: users.chuong.id, targetDueDate: sprint1.endDate,
    ac: [{ text: "3 cột Keep/Drop/Try", passed: false }, { text: "Bỏ phiếu tối đa 3", passed: false }, { text: "Chốt 1 Action Item", passed: false }, { text: "Đưa thẻ cải tiến sang sprint sau", passed: false }],
  });
  await makeTicket({
    code: "SDH-18", title: "Xuất biên bản Markdown", sprintId: sprint1.id, status: "TODO", points: 2,
    assigneeId: users.nam.id, targetDueDate: sprint1.endDate,
    ac: [{ text: "Xuất Daily", passed: false }, { text: "Xuất báo cáo sprint", passed: false }],
  });

  // Backlog
  const backlogSpec: Array<{ code: string; title: string; points: number; ac: string[] }> = [
    { code: "SDH-19", title: "Đăng nhập + phân quyền theo vai trò", points: 3, ac: ["Đăng nhập bằng email", "Phân quyền theo vai trò", "Đăng xuất"] },
    { code: "SDH-20", title: "Thông báo SLA trong ứng dụng", points: 2, ac: [] },
    { code: "SDH-21", title: "Xuất báo cáo Retro", points: 2, ac: ["Xuất Markdown", "Xuất CSV"] },
    { code: "SDH-22", title: "Lịch nghỉ lễ & rollover qua ngày", points: 5, ac: ["Cấu hình ngày lễ", "Bỏ qua cuối tuần", "Bỏ qua ngày lễ", "Không tạo Issue trùng"] },
    { code: "SDH-23", title: "Đồng hồ Daily 15 phút", points: 2, ac: ["Đếm ngược 15:00", "Bắt đầu / tạm dừng"] },
  ];
  for (const item of backlogSpec) {
    await makeTicket({
      code: item.code, title: item.title, status: "BACKLOG", points: item.points,
      ac: item.ac.map((text) => ({ text, passed: false })),
    });
  }

  // ---------- Daily sessions & commitments ----------
  const teamKeys = ["bao", "chuong", "huy", "minh", "nam"] as const;
  const sessionDates: string[] = [];
  for (let cursor = sprint1Start; cursor <= today; cursor = addDays(cursor, 1)) {
    if (isWorkingDay(cursor, holidays)) sessionDates.push(cursor);
  }
  if (!sessionDates.includes(previousDay)) sessionDates.push(previousDay);
  sessionDates.sort();

  const olderTitles = [
    "Hoàn thành API đăng nhập",
    "Viết AC cho story Backlog",
    "Review PR của đồng đội",
    "Cập nhật Daily trước 8:30",
    "Kiểm thử luồng chuyển Risk",
  ];
  const prevDoneTitles: Record<string, { title: string; ticketCode?: string }> = {
    bao: { title: "Review kiến trúc Prisma" },
    chuong: { title: "Dựng layout bảng Daily", ticketCode: "SDH-08" },
    huy: { title: "Viết bộ AC mẫu" },
    minh: { title: "Dựng trang đăng nhập" },
    nam: { title: "Kết nối SQLite + Prisma", ticketCode: "SDH-07" },
  };
  const ticketsByCode = await prisma.ticket.findMany({ where: { projectId: project.id }, select: { id: true, code: true } });
  const ticketIdByCode = new Map(ticketsByCode.map((t) => [t.code, t.id]));

  const todayEntries: Record<string, string> = {};
  const todayCommitmentSpec: Record<string, Array<{ title: string; code?: string; time?: string }>> = {
    bao: [
      { title: "Hoàn thành API chuyển Risk → Issue", code: "SDH-12", time: "16:00" },
      { title: "Review PR #21", code: "SDH-13", time: "14:00" },
    ],
    chuong: [{ title: "Bảng Daily 5 cột responsive", code: "SDH-13", time: "17:00" }],
    huy: [{ title: "Viết AC cho 3 story Backlog", time: "16:30" }],
    minh: [{ title: "Tạo User Story kèm AC", code: "SDH-14", time: "16:00" }],
    nam: [{ title: "Seed dữ liệu 6 tuần", code: "SDH-16", time: "17:00" }],
  };

  for (const date of sessionDates) {
    const isToday = date === today;
    const isPrev = date === previousDay;
    const sessionSprintId = date < sprint1Start ? sprint0.id : sprint1.id;
    const session = await prisma.dailySession.create({
      data: {
        sprintId: sessionSprintId,
        date,
        startedAt: atTime(date, "08:30"),
        ...(isToday ? {} : { endedAt: atTime(date, "08:45") }),
      },
    });

    for (let index = 0; index < teamKeys.length; index++) {
      const key = teamKeys[index];
      const entry = await prisma.dailyEntry.create({
        data: {
          sessionId: session.id,
          memberId: users[key].id,
          checkedInAt: atTime(date, `08:${50 + index}`),
          attendance: "ON_TIME",
        },
      });
      if (isToday) todayEntries[key] = entry.id;

      if (isToday) {
        for (const spec of todayCommitmentSpec[key]) {
          await prisma.dailyCommitment.create({
            data: {
              dailyEntryId: entry.id,
              ownerId: users[key].id,
              workDate: date,
              ticketId: spec.code ? ticketIdByCode.get(spec.code) ?? null : null,
              title: spec.title,
              targetTime: spec.time ?? null,
              status: "PLANNED",
            },
          });
        }
        continue;
      }

      if (isPrev) {
        const doneSpec = prevDoneTitles[key];
        await prisma.dailyCommitment.create({
          data: {
            dailyEntryId: entry.id,
            ownerId: users[key].id,
            workDate: date,
            ticketId: doneSpec.ticketCode ? ticketIdByCode.get(doneSpec.ticketCode) ?? null : null,
            title: doneSpec.title,
            targetTime: "17:00",
            status: "COMPLETED",
            completedAt: atTime(date, "16:30"),
          },
        });
        if (key === "chuong") {
          // Cam kết chưa hoàn thành của ngày hôm trước → Rollover sẽ sinh Issue tự động.
          await prisma.dailyCommitment.create({
            data: {
              dailyEntryId: entry.id,
              ownerId: users.chuong.id,
              workDate: date,
              title: "Gắn cờ PR quá 4 giờ",
              targetTime: "17:00",
              status: "PLANNED",
            },
          });
        }
        continue;
      }

      await prisma.dailyCommitment.create({
        data: {
          dailyEntryId: entry.id,
          ownerId: users[key].id,
          workDate: date,
          title: olderTitles[(index + date.charCodeAt(8)) % olderTitles.length],
          targetTime: "17:00",
          status: "COMPLETED",
          completedAt: atTime(date, "16:00"),
        },
      });
    }

    if (isToday) {
      await prisma.parkingLotItem.createMany({
        data: [
          { sessionId: session.id, title: "OAuth flow", participants: "Bảo, Minh" },
          { sessionId: session.id, title: "Migration Postgres", participants: "Chương" },
        ],
      });
    }
  }

  // ---------- Risks ----------
  const baoEntry = todayEntries["bao"];
  const huyEntry = todayEntries["huy"];
  const chuongEntry = todayEntries["chuong"];
  void chuongEntry;

  const riskBao = await prisma.risk.create({
    data: {
      projectId: project.id, sprintId: sprint1.id, dailyEntryId: baoEntry,
      ownerId: users.bao.id, title: "Thư viện OAuth chưa quen, có thể chậm 2 giờ",
      mitigationPlan: "Phòng ngừa: dùng tài liệu mẫu + pair với Minh",
      triggerCondition: "Chưa xác thực được trong 2 giờ", probability: "HIGH", impact: "MEDIUM", status: "OPEN",
    },
  });
  void riskBao;
  await prisma.risk.create({
    data: {
      projectId: project.id, sprintId: sprint1.id, dailyEntryId: huyEntry,
      ownerId: users.huy.id, title: "Chưa có môi trường staging để test PR",
      mitigationPlan: "Phòng ngừa: dùng bản dev tạm",
      triggerCondition: "PR cần kiểm thử trên staging", probability: "MEDIUM", impact: "MEDIUM", status: "OPEN",
    },
  });
  const historicalRisk = await prisma.risk.create({
    data: {
      projectId: project.id, sprintId: sprint1.id, ownerId: users.huy.id,
      title: "Thư viện biểu đồ chưa hỗ trợ tiếng Việt",
      mitigationPlan: "Đổi sang bộ biểu đồ có hỗ trợ tiếng Việt",
      probability: "MEDIUM", impact: "LOW", status: "MATERIALIZED",
    },
  });

  // ---------- Issues ----------
  const issueHuy = await prisma.issue.create({
    data: {
      projectId: project.id, sprintId: sprint1.id, ownerId: users.huy.id, helperId: users.minh.id,
      originType: "UNPLANNED_ISSUE", wasAnticipated: false, severity: "BLOCKER", status: "OPEN",
      title: "API dev trả 500 khi tạo Issue",
      actionPlan: "Kiểm tra log API dev, khởi động lại service và test lại endpoint",
      occurredAt: subtractWorkingMinutes(now, 65, holidays, DEFAULT_SCHEDULE),
    },
  });
  await prisma.issueEvent.create({
    data: { issueId: issueHuy.id, eventType: "UNPLANNED_ISSUE_CREATED", note: "Vấn đề phát sinh ngoài danh sách rủi ro.", actorId: users.huy.id },
  });

  const closedUnplanned = await prisma.issue.create({
    data: {
      projectId: project.id, sprintId: sprint1.id, ownerId: users.nam.id, helperId: users.chuong.id,
      originType: "UNPLANNED_ISSUE", wasAnticipated: false, severity: "MAJOR", status: "CLOSED",
      title: "Thiếu đặc tả màn Retro",
      rootCause: "Đặc tả chỉ ghi 3 cột, chưa chốt quy tắc bỏ phiếu",
      actionPlan: "Chốt mô tả 3 cột và giới hạn 3 phiếu/người",
      occurredAt: atTime(addDays(today, -2), "10:00"),
      resolvedAt: atTime(addDays(today, -1), "15:00"),
    },
  });
  await prisma.issueEvent.create({
    data: { issueId: closedUnplanned.id, eventType: "UNPLANNED_ISSUE_CREATED", note: "Vấn đề phát sinh trong buổi làm việc.", actorId: users.nam.id },
  });
  await prisma.issueEvent.create({
    data: { issueId: closedUnplanned.id, eventType: "ISSUE_CLOSED", note: "Đã chốt đặc tả.", actorId: users.nam.id },
  });

  const closedFromRisk = await prisma.issue.create({
    data: {
      projectId: project.id, sprintId: sprint1.id, ownerId: users.huy.id, helperId: users.bao.id,
      sourceRiskId: historicalRisk.id, originType: "ESCALATED_FROM_RISK", wasAnticipated: true,
      severity: "MAJOR", status: "CLOSED",
      title: "Thư viện biểu đồ chưa hỗ trợ tiếng Việt",
      actionPlan: "Đổi sang bộ biểu đồ có hỗ trợ tiếng Việt",
      occurredAt: atTime(addDays(today, -3), "09:30"),
      resolvedAt: atTime(addDays(today, -2), "11:00"),
    },
  });
  await prisma.issueEvent.create({
    data: { issueId: closedFromRisk.id, eventType: "MATERIALIZED_FROM_RISK", note: "Rủi ro đã xảy ra thực tế.", actorId: users.huy.id },
  });
  await prisma.issueEvent.create({
    data: { issueId: closedFromRisk.id, eventType: "ISSUE_CLOSED", note: "Đã đổi bộ biểu đồ.", actorId: users.huy.id },
  });

  // ---------- Retro ----------
  const retro0 = await prisma.retroSession.create({
    data: { sprintId: sprint0.id, openedAt: atTime(sprint0.endDate, "15:00"), closedAt: atTime(sprint0.endDate, "15:30") },
  });
  void retro0;
  const retro1 = await prisma.retroSession.create({
    data: { sprintId: sprint1.id, openedAt: atTime(addDays(today, 2), "15:00") },
  });

  const cardSpec: Array<{
    column: string;
    text: string;
    author: string;
    voters: string[];
  }> = [
    { column: "KEEP", text: "Daily 15 phút có đồng hồ rõ ràng, vào việc ngay.", author: "chuong", voters: ["bao", "huy", "minh"] },
    { column: "KEEP", text: "Cột Rủi ro tách riêng khỏi Vấn đề.", author: "bao", voters: ["chuong", "minh"] },
    { column: "DROP", text: "Báo cáo miệng dài, thiếu đầu ra cụ thể.", author: "minh", voters: ["bao", "chuong", "huy", "nam", "mentor"] },
    { column: "DROP", text: "PR mở muộn trong ngày nên không kịp review.", author: "huy", voters: ["bao", "minh"] },
    { column: "TRY", text: "Review PR trước 14:00 mỗi ngày.", author: "bao", voters: ["chuong", "nam"] },
    { column: "TRY", text: "Ghi nguyên nhân trễ ngay trên thẻ tự động.", author: "nam", voters: ["huy", "nam", "mentor"] },
  ];
  for (const spec of cardSpec) {
    const card = await prisma.retroCard.create({
      data: { retroId: retro1.id, column: spec.column, text: spec.text, authorId: users[spec.author].id },
    });
    for (const voter of spec.voters) {
      await prisma.retroVote.create({ data: { cardId: card.id, voterId: users[voter].id } });
    }
  }

  await prisma.retroActionItem.create({
    data: {
      sprintId: sprint0.id,
      title: "PR được review trong 4 giờ",
      ownerId: users.bao.id,
      verificationMetric: "100% PR được review trong 4 giờ",
      status: "MET",
    },
  });

  console.log("Seed xong!");
  console.log(`- Hôm nay (ngày làm việc dữ liệu mẫu): ${today}`);
  console.log(`- Sprint 1: ${sprint1.startDate} → ${sprint1.endDate}`);
  console.log(`- Tài khoản demo: mentor@scrum.local, bao@scrum.local, chuong@scrum.local, huy@scrum.local, minh@scrum.local, nam@scrum.local`);
  console.log(`- Mật khẩu chung: ${DEMO_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
