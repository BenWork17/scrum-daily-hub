# Kế hoạch triển khai hệ thống quản lý Agile Scrum hằng ngày

Kế hoạch này trình bày kiến trúc kỹ thuật, mô hình cơ sở dữ liệu, thuật toán động cơ chuyển giao ngày (Risk-to-Issue Rollover Engine), giao diện người dùng và lộ trình triển khai ứng dụng web quản lý Agile Scrum hằng ngày. Tài liệu đặc tả yêu cầu đầy đủ nằm tại [requirements_spec.md](file:///C:/Users/ACER/.gemini/antigravity/brain/89d10820-f079-4267-9628-acdcfdcc9d5f/requirements_spec.md).

Sau khi bạn xem xét và phê duyệt kế hoạch này (và xác nhận các câu hỏi mở bên dưới), dự án sẽ được khởi tạo tại thư mục `C:\Users\ACER\.gemini\antigravity\scratch\scrum-daily-hub`.

---

## Điểm cần người dùng xem xét (User Review Required)

> [!IMPORTANT]
> **Quy tắc chuyển đổi Task quá hạn sang Issue trên đơn vị Cam kết ngày (Daily Commitment)**
> Một User Story độ lớn 3 điểm (1-2 ngày) sẽ kéo dài qua 2 ngày là bình thường. Vì vậy, thiết kế này áp dụng cơ chế Rollover tự động chuyển thành **Issue** lên **Cam kết hằng ngày (`DailyCommitment`)** của thành viên (ví dụ: "Hôm nay làm xong API tạo ticket trước 16:00") và lên **hạn chót của Story (`targetDueDate`)**. Khi sang ngày làm việc mới mà cam kết ngày hôm trước chưa `COMPLETED`, hệ thống tự động tạo `Issue` (`AUTO_OVERDUE_COMMITMENT`) tại cột Issue của thành viên đó và khóa không cho đưa về cột Rủi ro.

> [!IMPORTANT]
> **Ngăn xếp công nghệ đề xuất cho MVP**
> Đề xuất dùng **Next.js 15 (App Router, TypeScript) + Tailwind CSS + Prisma ORM + SQLite** (dễ dàng đổi sang PostgreSQL chỉ bằng 1 dòng `DATABASE_URL` khi triển khai thực tế). Lựa chọn này cho phép toàn bộ hệ thống (UI, API, Rollover Engine, xác thực và database cục bộ) chạy bằng một lệnh duy nhất, không yêu cầu cài đặt Docker hay dịch vụ nền phức tạp trên Windows.

---

## Câu hỏi cần làm rõ (Open Questions)

> [!WARNING]
> Vui lòng xác nhận 4 điểm sau trước khi tôi bắt đầu sinh mã nguồn (nếu không điều chỉnh, tôi sẽ thực hiện theo phương án mặc định in đậm):

1. **Mục tiêu thực thi tiếp theo**: Bạn muốn chỉ dừng ở bộ tài liệu Spec & Plan này để nhóm tự triển khai, hay muốn tôi **code luôn ứng dụng web chạy được hoàn chỉnh (MVP)** theo kế hoạch này? *(Mặc định nếu bạn bấm Proceed: code hoàn chỉnh MVP tại `scrum-daily-hub`)*
2. **Ngăn xếp công nghệ**: Bạn có đồng ý dùng **Next.js (TypeScript) + Tailwind CSS + Prisma + SQLite** hay muốn chuyển sang stack khác (ví dụ: React Vite + NestJS/Express, hoặc Python FastAPI + PostgreSQL)?
3. **Mốc thời gian cắt ngày (Rollover Cutoff)**:
   - **Phương án A (Khuyến nghị)**: Tự động chạy kiểm tra Rollover khi qua **00:00 sang ngày làm việc mới** (hoặc khi mở phiên Daily sáng ngày mới, bỏ qua thứ Bảy, Chủ nhật và ngày nghỉ lễ) + cung cấp nút "Chạy chốt ngày (Rollover)" cho Scrum Master dùng khi cần demo hoặc chốt sớm.
   - Phương án B: Chốt cứng vào **18:00 cuối mỗi ngày làm việc**.
4. **Cơ chế đăng nhập trong bản MVP**:
   - **Phương án A (Khuyến nghị cho MVP/Demo nhóm)**: Hỗ trợ đăng nhập chuẩn bằng Email/Mật khẩu (bcrypt + JWT cookie) **kèm bộ chuyển vai trò nhanh (Role/Member Switcher) ở chế độ Dev/Seed** để dễ dàng kiểm thử luồng `Mentor (PO)` / `Leader` / `Scrum Master` / `Developer` với dữ liệu mẫu 5 thành viên + lịch 6 tuần từ file kế hoạch.
   - Phương án B: Chỉ đăng nhập chuẩn, không có thanh chuyển vai trò nhanh.

---

## Kiến trúc tổng quan

```mermaid
flowchart TD
    UI["Giao diện Web (Next.js App Router + Tailwind CSS)"] --> API["Tầng Route Handlers / Server Actions (TypeScript + Zod)"]
    API --> RBAC["Bộ kiểm soát phân quyền RBAC (PO / Leader / SM / QA / Dev)"]
    RBAC --> Core["Tầng Nghiệp vụ Domain Services"]

    subgraph Core ["Tầng Nghiệp vụ Domain Services"]
        SprintSvc["Sprint & Planning Service (Scope Lock, Velocity, Rotation)"]
        DailySvc["Daily Standup Service (5-Column Board, Timer, Parking Lot)"]
        Rollover["Risk-to-Issue & Day Rollover Engine (Idempotent)"]
        SlaCalc["Working-Hours SLA Engine (1h Team / 4h Mentor / 4h PR)"]
        RetroSvc["Demo & Retro Service (Voting, 1 Action Item Carryover)"]
    end

    Core --> DB[("Prisma ORM -> SQLite / PostgreSQL")]
    Cron["Scheduler / Lazy Trigger trên phiên Daily mới"] --> Rollover
    Cron --> SlaCalc
```

### Nguyên lý vận hành Rollover không phụ thuộc tiến trình nền phức tạp

Để hệ thống vừa chạy chính xác trên môi trường server luôn bật vừa không bị hụt lịch khi chạy local (máy tính tắt qua đêm):

1. **Cron / Endpoint định kỳ**: `POST /api/system/rollover` có thể gọi theo lịch lúc `00:05` hoặc `08:00` hằng ngày.
2. **Lazy Idempotent Trigger**: Bất cứ khi nào có người mở màn hình Daily của ngày làm việc `today`, hệ thống tự động kiểm tra xem ngày làm việc liền trước (`prevWorkDay`) đã được chạy rollover trong bảng `RolloverRun` chưa. Nếu chưa, động cơ `runDayRollover(projectId, today)` tự chạy ngay trong một database transaction trước khi trả dữ liệu phiên Daily. Nhờ khóa `UNIQUE(sourceCommitmentId)`, thao tác luôn an toàn và không bao giờ tạo Issue trùng.

---

## Kiến trúc và thay đổi đề xuất (Proposed Changes)

Toàn bộ dự án mới sẽ được tạo tại:
`C:\Users\ACER\.gemini\antigravity\scratch\scrum-daily-hub`

---

### 1. Cơ sở dữ liệu và mô hình Domain (`prisma/`)

#### [NEW] `prisma/schema.prisma`

Định nghĩa các thực thể cốt lõi bám sát đặc tả ở `requirements_spec.md`, đặc biệt là chuỗi ràng buộc `DailyCommitment -> Issue` và `Risk -> Issue`:

```prisma
enum ProjectRole {
  PRODUCT_OWNER
  LEADER
  DEVELOPER
}

enum SprintStatus {
  PLANNED
  ACTIVE
  COMPLETED
}

enum TicketStatus {
  BACKLOG
  TODO
  IN_PROGRESS
  IN_REVIEW
  DONE
}

enum TicketType {
  STORY
  TASK
  BUG
  IMPROVEMENT
}

enum CommitmentStatus {
  PLANNED
  COMPLETED
  MISSED_CARRIED_OVER
}

enum RiskLevel {
  LOW
  MEDIUM
  HIGH
}

enum RiskStatus {
  OPEN
  MITIGATED
  MATERIALIZED
  CLOSED
}

enum IssueOrigin {
  ESCALATED_FROM_RISK
  UNPLANNED_ISSUE
  AUTO_OVERDUE_COMMITMENT
  AUTO_OVERDUE_TICKET
}

enum IssueSeverity {
  MINOR
  MAJOR
  BLOCKER
}

enum IssueStatus {
  OPEN
  IN_PROGRESS
  TEAM_ALERT
  ESCALATED_TO_MENTOR
  RESOLVED
  CLOSED
}

model DailyCommitment {
  id           String           @id @default(cuid())
  dailyEntryId String
  dailyEntry   DailyEntry       @relation(fields: [dailyEntryId], references: [id], onDelete: Cascade)
  ticketId     String?
  ticket       Ticket?          @relation(fields: [ticketId], references: [id], onDelete: SetNull)
  ownerId      String
  owner        User             @relation(fields: [ownerId], references: [id])
  workDate     String           // Định dạng YYYY-MM-DD theo múi giờ dự án
  title        String           // Kết quả cụ thể cam kết trong ngày
  targetTime   String?          // Ví dụ: "16:00"
  status       CommitmentStatus @default(PLANNED)
  completedAt  DateTime?
  generatedIssue Issue?         @relation("OverdueCommitmentIssue")
  linkedRisks  Risk[]
  createdAt    DateTime         @default(now())
  updatedAt    DateTime         @updatedAt

  @@index([workDate, status])
}

model Risk {
  id               String           @id @default(cuid())
  projectId        String
  sprintId         String
  dailyEntryId     String?
  ownerId          String
  ticketId         String?
  commitmentId     String?
  commitment       DailyCommitment? @relation(fields: [commitmentId], references: [id], onDelete: SetNull)
  title            String
  mitigationPlan   String
  triggerCondition String?
  probability      RiskLevel        @default(MEDIUM)
  impact           RiskLevel        @default(MEDIUM)
  status           RiskStatus       @default(OPEN)
  convertedIssue   Issue?           @relation("RiskToIssue")
  createdAt        DateTime         @default(now())
  updatedAt        DateTime         @updatedAt
}

model Issue {
  id                 String           @id @default(cuid())
  projectId          String
  sprintId           String
  ownerId            String           // Thành viên gặp vấn đề
  helperId           String?          // Thành viên hỗ trợ gỡ vướng
  ticketId           String?
  sourceRiskId       String?          @unique
  sourceRisk         Risk?            @relation("RiskToIssue", fields: [sourceRiskId], references: [id])
  sourceCommitmentId String?          @unique
  sourceCommitment   DailyCommitment? @relation("OverdueCommitmentIssue", fields: [sourceCommitmentId], references: [id])
  originType         IssueOrigin
  wasAnticipated     Boolean          @default(false)
  severity           IssueSeverity    @default(MAJOR)
  status             IssueStatus      @default(OPEN)
  title              String
  rootCause          String?          // Bắt buộc điền khi check-in đối với Auto-Overdue Issue
  actionPlan         String?
  occurredAt         DateTime         @default(now())
  resolvedAt         DateTime?
  carryToRetro       Boolean          @default(false)
  events             IssueEvent[]
  createdAt          DateTime         @default(now())
  updatedAt          DateTime         @updatedAt
}
```

*(Schema đầy đủ sẽ bao gồm thêm: `User`, `Project`, `ProjectMember`, `Holiday`, `Sprint`, `SprintRoleAssignment`, `Ticket`, `AcceptanceCriterion`, `PullRequest`, `DailySession`, `DailyEntry`, `ParkingLotItem`, `IssueEvent`, `RetroSession`, `RetroCard`, `RetroVote`, `RetroActionItem`, `RolloverRun`, `AuditLog`.)*

#### [NEW] `prisma/seed.ts`

Khởi tạo dữ liệu thực tế từ kế hoạch 6 tuần của nhóm:
- 5 sinh viên (`Phan Gia Bảo`, `Nguyễn Văn Chương`, `Nguyễn Đình Huy`, `Lê Minh`, `Nguyễn Bá Nam`) + `Mentor (Product Owner)`.
- Lịch 6 tuần (`24/12/2026` đến `03/02/2027`), ngày nghỉ lễ `2027-01-01`, tự động xếp xoay vòng `Scrum Master` và `Quality Owner` cho Sprint 1-5.
- Tập ticket mẫu có Acceptance Criteria, PR đang chờ review, một vài Risk mở và một cam kết ngày hôm trước quá hạn để kiểm chứng ngay tính năng tự động chuyển thành Issue.

---

### 2. Tầng động cơ nghiệp vụ cốt lõi (`src/lib/domain/`)

#### [NEW] `src/lib/domain/working-time.ts`

Tiện ích tính ngày làm việc và số giờ làm việc thực tế (mặc định `08:30-12:00`, `13:30-17:30`, thứ Hai đến thứ Sáu, loại trừ bảng `Holiday`):
- `isWorkingDay(dateStr, holidays)`
- `getPreviousWorkingDay(dateStr, holidays)`
- `calculateWorkingMinutes(fromDate, toDate, holidays)` -> dùng chung cho cả SLA Issue (60 phút = `TEAM_ALERT`, 240 phút = `ESCALATED_TO_MENTOR`) và SLA Review PR (240 phút = cảnh báo quá 4 giờ làm việc).

#### [NEW] `src/lib/domain/rollover-engine.ts`

Động cơ chuyển giao qua ngày và leo thang SLA:

```typescript
export async function runDayRollover(projectId: string, targetDate: string) {
  return prisma.$transaction(async (tx) => {
    // 1. Kiểm tra idempotency theo (projectId, targetDate)
    const existingRun = await tx.rolloverRun.findUnique({
      where: { projectId_workDate: { projectId, workDate: targetDate } },
    });
    if (existingRun) return existingRun;

    // 2. Quét tất cả DailyCommitment có workDate < targetDate và status === PLANNED
    const overdueCommitments = await tx.dailyCommitment.findMany({
      where: {
        dailyEntry: { dailySession: { projectId } },
        workDate: { lt: targetDate },
        status: "PLANNED",
      },
      include: {
        dailyEntry: { include: { dailySession: true } },
        linkedRisks: { where: { status: "OPEN" } },
        ticket: true,
      },
    });

    let createdIssuesCount = 0;

    for (const c of overdueCommitments) {
      // Đánh dấu cam kết đã lỡ hạn
      await tx.dailyCommitment.update({
        where: { id: c.id },
        data: { status: "MISSED_CARRIED_OVER" },
      });

      // Tự động tạo Issue (không tạo trùng nhờ khóa unique sourceCommitmentId)
      const exists = await tx.issue.findUnique({
        where: { sourceCommitmentId: c.id },
      });
      if (!exists) {
        const issue = await tx.issue.create({
          data: {
            projectId,
            sprintId: c.dailyEntry.dailySession.sprintId,
            ownerId: c.ownerId,
            ticketId: c.ticketId,
            sourceCommitmentId: c.id,
            originType: "AUTO_OVERDUE_COMMITMENT",
            wasAnticipated: false, // Thành viên có thể đối chiếu và liên kết Risk trong buổi Daily
            severity: "MAJOR",
            status: "OPEN",
            title: `[Quá hạn từ ${c.workDate}] ${c.title}`,
            occurredAt: new Date(),
          },
        });

        await tx.issueEvent.create({
          data: {
            issueId: issue.id,
            eventType: "AUTO_CREATED_OVERDUE",
            note: `Task cam kết ngày ${c.workDate} chưa hoàn thành khi sang ngày ${targetDate}. Tự động chuyển thành Issue.`,
          },
        });
        createdIssuesCount++;
      }
    }

    // 3. Cập nhật trạng thái leo thang SLA cho các Issue đang mở (1h / 4h giờ làm việc)
    // ... evaluateIssueSlas(tx, projectId)

    return tx.rolloverRun.create({
      data: { projectId, workDate: targetDate, createdIssuesCount },
    });
  });
}
```

#### [NEW] `src/lib/domain/risk-issue-service.ts`

Các thao tác nghiệp vụ có kiểm tra bất biến:
- `promoteRiskToIssue({ riskId, actorId, severity, helperId, actionPlan })`: khóa bản ghi `Risk`, xác nhận `status === OPEN`, đổi thành `MATERIALIZED`, sinh `Issue` với `originType = ESCALATED_FROM_RISK`, `wasAnticipated = true`, ghi `IssueEvent`.
- `linkOverdueIssueToRisk({ issueId, riskId, actorId })`: dùng trong tình huống task trễ hạn sang ngày mới đã được Rollover tạo Issue, và thành viên xác nhận nguyên nhân trễ đúng là do Risk `riskId` xảy ra.
- `enforceNoDowngradeToRisk()`: đảm bảo mọi điểm cập nhật Issue không thể chuyển ngược Issue thành Risk.

#### [NEW] `src/lib/domain/rbac.ts`

Hàm kiểm tra quyền ở tầng Server/API:
- `requireProjectMember(userId, projectId)`
- `requireProductOwner(userId, projectId)` (bảo vệ thao tác thêm/bớt ticket khi Sprint đang `ACTIVE`)
- `requireScrumMasterOrLeader(userId, sprintId)` (điều hành phiên Daily, chạy rollover thủ công, chốt Retro).

---

### 3. Tầng API (`src/app/api/`)

| Nhóm | Endpoint chính | Mục đích |
| --- | --- | --- |
| Auth & Context | `POST /api/auth/login`, `POST /api/auth/switch-dev-user`, `GET /api/projects/[id]` | Đăng nhập, thông tin dự án, lịch nghỉ, vai trò theo sprint |
| Planning & Backlog | `GET/POST /api/projects/[id]/tickets`, `POST /api/projects/[id]/sprints`, `POST /api/sprints/[id]/scope-change` | Quản lý User Story + AC, Planning Poker points, tạo Sprint và khóa phạm vi giữa Sprint (kiểm tra quyền PO) |
| Board & PR | `PATCH /api/tickets/[id]/status`, `POST/PATCH /api/tickets/[id]/pr` | Chuyển cột Kanban (kiểm tra AC trước khi `DONE`), gắn PR và theo dõi SLA 4 giờ review |
| Daily & Rollover | `GET/POST /api/sprints/[id]/daily/[date]`, `PUT /api/daily-entries/[id]`, `POST /api/projects/[id]/rollover` | Mở/chạy phiên Daily 15 phút, lưu check-in 5 cột, chạy Rollover tự động hoặc thủ công, quản lý Parking Lot |
| Risk & Issue | `POST/PATCH /api/risks`, `POST /api/risks/[id]/materialize`, `POST/PATCH /api/issues`, `POST /api/issues/[id]/link-risk` | Tạo/cập nhật Risk, chuyển Risk -> Issue, tạo Issue đột xuất, cập nhật xử lý & leo thang SLA |
| Demo & Retro | `GET/POST /api/sprints/[id]/retro`, `POST /api/retro/[id]/cards`, `POST /api/retro/[id]/vote`, `POST /api/retro/[id]/action-item` | Chạy Demo checklist, bảng Retro 3 cột, bỏ phiếu, chốt 1 Action Item đưa sang sprint sau |
| Analytics & Export | `GET /api/projects/[id]/analytics`, `GET /api/sprints/[id]/export` | Burndown, Velocity, thống kê Risk vs. Issue, Process Health Score (20đ), xuất Markdown |

---

### 4. Tầng Giao diện Người dùng (`src/app/` và `src/components/`)

Thiết kế theo hướng ứng dụng tác nghiệp gọn, mật độ thông tin rõ ràng (ưu tiên nhiệm vụ hằng ngày ngay trong khung nhìn đầu tiên, không rườm rà):

1. **Thanh điều hướng trái cố định (Sidebar)**:
   - Bộ chọn dự án & Sprint hiện tại (tô nổi Sprint đang diễn ra + hiển thị `Scrum Master` và `Quality Owner` của sprint đó).
   - 6 mục chính: **Daily Hôm nay** (màn hình mặc định), **Sprint Board**, **Risk & Issue Register**, **Backlog & Planning**, **Demo & Retro**, **Báo cáo Quy trình**.
   - Thanh chuyển thành viên nhanh (khi bật chế độ Dev/Demo) ở chân sidebar để kiểm thử phân quyền.
2. **Màn hình 1: Daily Hôm nay (`/daily`) - Màn hình trung tâm**:
   - Thanh đầu trang: Ngày làm việc hiện tại, Sprint Goal 1 câu, **Đồng hồ đếm ngược 15:00** (nút Bắt đầu / Tạm dừng / Chốt phiên), nút **Chạy kiểm tra quá hạn (Rollover)** kèm huy hiệu báo số Auto-Issue vừa sinh.
   - Bộ lọc nhanh: "Chỉ hiện người có Issue", "Chỉ hiện người có Risk", nút "Check-in của tôi (trước họp 5 phút)".
   - **Bảng ma trận 5 cột theo từng thành viên**:
     - Cột 1 (`Thành viên`): tên, vai trò trong sprint (SM/QA/Leader), trạng thái điểm danh.
     - Cột 2 (`Đã xong`): danh sách ticket/commitment hoàn thành từ Daily trước.
     - Cột 3 (`Cam kết hôm nay`): từng mục cam kết kèm mã ticket, giờ mục tiêu (`16:00`), checkbox đánh dấu hoàn thành ngay trong ngày.
     - Cột 4 (`Rủi ro - Chưa xảy ra`, viền/nhãn hổ phách): các thẻ Risk kèm xác suất/tác động, kế hoạch phòng ngừa và nút thao tác nhanh **"Đã xảy ra -> Chuyển Issue"**.
     - Cột 5 (`Vấn đề / Issue - Đã xảy ra`, viền/nhãn đỏ): phân biệt rõ thẻ **`Quá hạn sang ngày mới (Auto)`**, **`Từ Rủi ro`**, **`Phát sinh ngoài dự kiến`**; hiển thị bộ đếm giờ làm việc đã vướng (huy hiệu `> 1h Nhóm` / `> 4h Mentor`), người hỗ trợ, và form điền nhanh Nguyên nhân gốc nếu là Auto-Issue mới tạo.
   - Khu vực **Parking Lot** gọn bên dưới để ghi chủ đề kỹ thuật bàn sau 15 phút.
3. **Màn hình 2: Sprint Board (`/board`)**:
   - 4 cột Kanban (`TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`), nút đảo thứ tự cột "Gần Done nhất trước" dùng trong lúc chạy Daily.
   - Mỗi thẻ hiển thị mã ticket, Story Point, tiến độ AC (`2/3 AC`), trạng thái PR và huy hiệu cảnh báo đỏ nếu PR chờ quá `4h` làm việc.
4. **Màn hình 3: Risk & Issue Register (`/risks-issues`)**:
   - Hai tab rõ ràng: **Sổ Rủi ro** (lọc theo `OPEN`, `MITIGATED`, `MATERIALIZED`) và **Sổ Vấn đề / Issue** (lọc theo nguồn gốc `AUTO_OVERDUE`, `ESCALATED_FROM_RISK`, `UNPLANNED` và mức SLA).
   - Xem lịch sử vết chuyển đổi của từng Issue (`IssueEvent`).
5. **Màn hình 4: Backlog & Planning (`/planning`)**:
   - Form tạo User Story chuẩn kèm AC Có/Không, chọn điểm `{1, 2, 3, 5, 8}` có cảnh báo tách task.
   - Bảng quản lý lịch 6 tuần (kế thừa logic từ file kế hoạch training của nhóm: tự động luân phiên SM/QA khi chọn Leader).
6. **Màn hình 5: Demo & Retro (`/retro`)**:
   - Tab Demo (checklist nghiệm thu AC từng ticket Done + ghi chú tạo backlog item).
   - Tab Retro 3 cột (`Giữ`, `Bỏ/Sửa`, `Thử`), hiển thị Action Item sprint trước kèm số liệu tự động, bỏ phiếu, và form chốt 1 Action Item mới.
7. **Màn hình 6: Báo cáo Quy trình (`/analytics`)**:
   - Biểu đồ Burndown, Velocity, biểu đồ tỷ trọng `Risk -> Issue` vs `Unplanned Issue` vs `Auto-Overdue`, tỷ lệ giữ cam kết ngày và bảng điểm quy trình (20 điểm).

---

## Lộ trình thực hiện đề xuất (sau khi được duyệt)

1. **Khởi tạo dự án & Schema DB**: Scaffold Next.js + TypeScript + Tailwind + Prisma, viết `schema.prisma`, migrate và tạo `seed.ts` với dữ liệu mẫu 6 tuần của nhóm.
2. **Xây dựng Domain Engines & Unit Tests**: Viết `working-time.ts`, `rollover-engine.ts`, `risk-issue-service.ts`, `rbac.ts` cùng bộ test Vitest kiểm chứng đầy đủ các kịch bản chuyển ngày, nghỉ lễ, chống trùng lặp và SLA 1h/4h.
3. **Xây dựng tầng API**: Hoàn thiện các Route Handlers kèm validation Zod và phân quyền RBAC.
4. **Xây dựng Giao diện Web**: Hoàn thiện 6 màn hình tác nghiệp, trọng tâm là bảng Daily 5 cột + đồng hồ 15 phút + luồng chuyển đổi Risk -> Issue mượt mà.
5. **Kiểm thử tích hợp & Xác minh thực tế**: Chạy toàn bộ test tự động, build sản phẩm và kiểm thử end-to-end trên trình duyệt cho toàn bộ 8 tiêu chí nghiệm thu (`AC-01` đến `AC-08`).

---

## Kế hoạch kiểm thử và xác minh (Verification Plan)

### Kiểm thử tự động (Automated Tests)

Dùng **Vitest** kiểm thử tầng domain và API handlers:

```powershell
# Chạy toàn bộ unit test và integration test nghiệp vụ
npm run test

# Kiểm tra biên dịch TypeScript và build production
npm run build
```

Các bộ ca kiểm thử tự động bắt buộc phải đạt 100%:
1. `working-time.test.ts`: tính giờ làm việc qua khung giờ nghỉ trưa (`12:00-13:30`), qua đêm, cuối tuần và ngày lễ `01/01/2027`.
2. `rollover-engine.test.ts`:
   - Cam kết ngày `D` chưa xong sang `D+1` -> tự động tạo đúng 1 `Issue` loại `AUTO_OVERDUE_COMMITMENT`.
   - Cam kết ngày `D` đã `COMPLETED` -> không tạo `Issue`.
   - Story 3 điểm chưa đến `targetDueDate` nhưng cam kết ngày `D` đã xong -> không tạo `Issue`.
   - Chạy `runDayRollover` lặp lại 3 lần -> idempotent, chỉ tồn tại đúng 1 `Issue`.
3. `risk-issue-lifecycle.test.ts`:
   - Chuyển `Risk (OPEN)` -> `MATERIALIZED` tạo `Issue (ESCALATED_FROM_RISK, wasAnticipated = true)`.
   - Chặn chuyển ngược `Issue` về `Risk`.
   - Kiểm tra nâng cấp trạng thái SLA sau `61` phút làm việc (`TEAM_ALERT`) và `241` phút làm việc (`ESCALATED_TO_MENTOR`).
4. `rbac-scope-lock.test.ts`: `Developer` gọi API thêm ticket vào Sprint `ACTIVE` bị từ chối (`403`); `Product Owner` thực hiện thành công (`200`).

### Kiểm thử thủ công trên trình duyệt (Manual Verification)

Sau khi chạy `npm run dev`:
1. Mở `/daily` cho ngày làm việc có dữ liệu seed quá hạn từ hôm trước -> xác nhận bảng 5 cột tự hiển thị Auto-Issue ở cột 4 (màu đỏ) với nhãn quá hạn, không nằm ở cột Rủi ro.
2. Tạo một Risk mới cho một thành viên ở cột 3 -> bấm **"Đã xảy ra -> Chuyển Issue"** -> xác nhận thẻ biến mất khỏi cột 3, xuất hiện ở cột 4 và hiển thị đúng liên kết trong `/risks-issues`.
3. Mở `/board`, kiểm tra ticket có PR mở > 4 giờ làm việc hiển thị cảnh báo đỏ; thử kéo ticket chưa đủ AC sang `DONE` -> xác nhận hệ thống chặn và báo thiếu AC.
4. Chuyển vai trò sang `Developer`, thử thêm ticket vào Sprint đang `ACTIVE` -> bị chặn; chuyển sang `Product Owner` -> cho phép thêm và gợi ý bớt ticket tương đương.
5. Mở `/retro`, thêm thẻ vào 3 cột, bỏ phiếu, chốt 1 Action Item có người phụ trách và tiêu chí đo Có/Không -> kiểm tra thẻ cải tiến xuất hiện ở Sprint kế tiếp.
