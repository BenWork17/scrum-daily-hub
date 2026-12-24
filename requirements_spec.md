# Đặc tả phân tích yêu cầu hệ thống quản lý Agile Scrum hằng ngày

Hệ thống cung cấp không gian làm việc hằng ngày cho nhóm dự án vận hành theo quy trình Agile Scrum (Planning, thực thi hằng ngày, Daily Standup, Demo và Retrospective), với trọng tâm là **mô hình phân tách Rủi ro (Risk) và Vấn đề thực tế (Issue)** trong buổi Daily. Mọi rủi ro chưa xảy ra được ghi nhận riêng cho từng thành viên; ngay khi một sự cố phát sinh ngoài dự kiến hoặc một cam kết công việc chưa hoàn thành khi bước sang ngày làm việc mới, hệ thống tự động chuyển hạng mục đó thành **Issue** để theo dõi xử lý và leo thang theo SLA.

Tài liệu này tổng hợp yêu cầu từ yêu cầu trực tiếp của nhóm dự án và hai tài liệu quy trình nội bộ kèm theo (tài liệu đào tạo Scrum 4 hoạt động và kế hoạch triển khai 6 tuần cho nhóm 5 thành viên).

---

## 1. Bối cảnh, mục tiêu và phạm vi

### 1.1 Bài toán cần giải quyết

Các nhóm dự án nhỏ (đặc biệt là nhóm 4-7 thành viên chạy sprint ngắn 1 tuần) thường gặp bốn lỗ hổng khi vận hành Daily và theo dõi tiến độ:

1. **Báo cáo Daily chung chung**: thành viên chỉ nói "hôm qua làm tiếp, hôm nay làm tiếp, không có vấn đề gì", không gắn kết quả cụ thể và thời hạn hoàn thành trong ngày.
2. **Đánh đồng Rủi ro với Issue**: các trở ngại đã xảy ra thực sự (ví dụ trễ hạn sang ngày hôm sau) vẫn bị ghi chung chung là "rủi ro" hoặc bị bỏ qua, khiến nhóm phản ứng muộn.
3. **Phát hiện tắc nghẽn chậm**: thành viên bị vướng 1-2 ngày không báo sớm, không áp dụng kỷ luật leo thang (1 giờ hỏi nhóm, nửa ngày báo Leader/Mentor).
4. **Đứt gãy giữa quy trình và dữ liệu thực tế**: trạng thái ticket không khớp với thực tế code/PR, cải tiến Retro không có người chịu trách nhiệm và không được kiểm chứng ở sprint kế tiếp.

### 1.2 Mục tiêu hệ thống

- Chuẩn hóa vòng đời sprint 1 tuần: Planning (30 phút), Daily hằng ngày (15 phút), Demo (15 phút) và Retro (15 phút).
- Cung cấp **Bảng Daily 5 cột theo từng thành viên**, bổ sung cột **Rủi ro (Risk)** tách biệt hoàn toàn với cột **Vấn đề thực tế (Issue / Blocker)**.
- Tự động hóa cơ chế **chuyển giao qua ngày (Day Rollover)**: khi bước sang ngày làm việc mới mà cam kết công việc ngày hôm trước chưa hoàn thành, hệ thống tự động sinh hoặc nâng cấp thành **Issue** và khóa không cho phân loại lại thành Risk.
- Đo lường sức khỏe quy trình của nhóm (tỷ lệ hoàn thành cam kết ngày, tỷ lệ PR được review trong 4 giờ làm việc, độ chính xác nhận diện rủi ro, tiến độ Action Item của Retro).

### 1.3 Phạm vi và ngoài phạm vi

| Trong phạm vi (MVP) | Ngoài phạm vi (giai đoạn sau) |
| --- | --- |
| Quản lý dự án, lịch sprint (hỗ trợ lịch nghỉ lễ) và xoay vòng vai trò theo sprint | Tích hợp đồng bộ hai chiều thời gian thực qua API Jira / GitHub (MVP hỗ trợ gắn link PR/Jira và xuất biên bản Markdown) |
| Quản lý Backlog, User Story kèm tiêu chí nghiệm thu Có/Không, ước lượng Story Point | Quản lý chấm công nhân sự, tính lương, hoặc đánh giá KPI tài chính cá nhân |
| Sprint Board, gắn cam kết ngày (Daily Commitment) và theo dõi thời gian chờ review PR | Ứng dụng di động native iOS/Android (MVP dùng Web Responsive) |
| Phiên họp Daily 15 phút, cột Risk riêng cho mỗi thành viên, động cơ tự động chuyển Risk/Overdue thành Issue và cảnh báo SLA 1h/4h | Hệ thống nhắn tin chat thời gian thực thay thế Slack/Teams (MVP hỗ trợ webhook/thông báo trong ứng dụng) |
| Quản lý Demo checklist, Retro 3 cột (Giữ, Bỏ/Sửa, Thử) và theo dõi 1 Action Item trọng tâm mỗi sprint | Đa tổ chức (multi-tenant SaaS) và thanh toán gói cước |

---

## 2. Các vai trò và phân quyền (RBAC)

Mô hình quyền bám sát cấu trúc nhóm 5 thành viên + 1 Mentor trong tài liệu quy trình:

| Vai trò | Phạm vi gán | Trách nhiệm chính trên hệ thống | Quyền đặc thù |
| --- | --- | --- | --- |
| **Product Owner (Mentor)** | Cố định theo dự án | Chốt thứ tự ưu tiên Backlog, phê duyệt thay đổi phạm vi giữa sprint, nghiệm thu Demo | Duyệt yêu cầu thêm/bớt ticket khi sprint đang chạy (`ACTIVE`), quản trị dự án, xem toàn bộ báo cáo |
| **Leader** | Cố định theo dự án | Điều phối công việc kỹ thuật, review/merge PR, nhận leo thang Issue quá 4 giờ để báo Mentor | Gán/điều chuyển ticket, đánh dấu merge PR, leo thang Issue lên Mentor, xuất biên bản |
| **Scrum Master** | Luân phiên mỗi sprint | Điều hành buổi Daily 15 phút, đảm bảo kỷ luật quy trình, theo dõi gỡ vướng và chạy Retro | Bắt đầu/kết thúc phiên Daily, chốt Parking Lot, chốt Action Item Retro, chạy thao tác chốt ngày thủ công khi cần |
| **Quality Owner (Chất lượng)** | Luân phiên mỗi sprint | Giám sát tiêu chí nghiệm thu, checklist review PR và chất lượng đầu ra trước Demo | Đánh dấu đạt/chưa đạt tiêu chí nghiệm thu (AC), gắn cờ PR vượt SLA 4 giờ |
| **Developer** | Toàn bộ thành viên nhóm | Thực thi ticket, cập nhật Daily trước giờ họp 5 phút, khai báo Risk/Issue, review PR | Tạo/cập nhật trạng thái ticket được giao, khai báo cam kết ngày, tạo Risk/Issue, viết ý kiến và bỏ phiếu Retro |

> [!NOTE]
> Một thành viên đồng thời mang vai trò nền là `Developer` và có thể kiêm nhiệm `Scrum Master` hoặc `Quality Owner` theo từng sprint. Hệ thống hỗ trợ lịch xoay vòng tự động hai vai trò này cho các thành viên ngoài `Leader`.

---

## 3. Nghiệp vụ cốt lõi: phân biệt Rủi ro (Risk) và Vấn đề thực tế (Issue)

Đây là quy tắc nghiệp vụ trung tâm quyết định kiến trúc dữ liệu và hành vi của phân hệ Daily.

### 3.1 Định nghĩa và ranh giới bắt buộc

| Tiêu chí | Rủi ro (Risk) | Vấn đề thực tế (Issue / Blocker) |
| --- | --- | --- |
| **Bản chất thời gian** | **Chưa xảy ra** (tiềm ẩn trong tương lai gần của ngày hoặc sprint) | **Đã xảy ra** ở hiện tại, đã và đang tác động trực tiếp đến tiến độ hoặc chất lượng |
| **Ví dụ điển hình** | "Chưa quen thư viện OAuth, có thể bị chậm 2 giờ nếu tài liệu cũ"; "Phụ thuộc PR của Lan, nếu sau 14h chưa merge sẽ không kịp tích hợp" | "Sang ngày hôm sau nhưng task cam kết hoàn thành hôm qua vẫn chưa xong"; "API môi trường dev bị lỗi 500 không test được"; "Thiếu đặc tả từ PO nên dừng code" |
| **Trường dữ liệu bắt buộc** | Mô tả rủi ro, xác suất (`LOW`/`MEDIUM`/`HIGH`), mức tác động (`LOW`/`MEDIUM`/`HIGH`), kế hoạch phòng ngừa (Mitigation Plan), dấu hiệu kích hoạt | Mô tả vấn đề, nguồn gốc (`originType`), mức nghiêm trọng (`MINOR`/`MAJOR`/`BLOCKER`), nguyên nhân ngắn, hành động khắc phục, người hỗ trợ (`helperId`), thời điểm bắt đầu vướng |
| **Màu sắc nhận diện UI** | Vàng hổ phách (cảnh báo sớm) | Đỏ / Cam đậm (cần hành động ngay) |
| **Khả năng quay ngược** | Có thể chuyển sang `MITIGATED`, `CLOSED`, hoặc **nâng cấp thành Issue (`MATERIALIZED`)** | **Không bao giờ** được hạ cấp ngược thành Risk sau khi sự cố đã xảy ra |

### 3.2 Ba con đường hình thành Issue

Mọi `Issue` trong hệ thống đều được gắn nhãn nguồn gốc rõ ràng (`originType`) để phục vụ phân tích trong buổi Retro:

1. **`ESCALATED_FROM_RISK` (Rủi ro đã thành sự thật)**:
   - Thành viên đã khai báo Risk R1 từ trước; nay R1 thực sự xảy ra.
   - Thành viên hoặc Scrum Master nhấn "Đã xảy ra -> Chuyển thành Issue".
   - Hệ thống đổi `R1.status = MATERIALIZED`, tạo `Issue I1` kế thừa ngữ cảnh từ `R1`, gắn liên kết `I1.sourceRiskId = R1.id` và đánh dấu `wasAnticipated = true`.
2. **`UNPLANNED_ISSUE` (Sự cố phát sinh ngoài danh sách rủi ro)**:
   - Một vấn đề xảy ra đột xuất mà thành viên chưa từng khai báo ở cột Rủi ro (hoặc xảy ra theo nguyên nhân khác với rủi ro đã lường trước).
   - Thành viên tạo trực tiếp tại cột Issue (không qua cột Risk), hệ thống gán `originType = UNPLANNED_ISSUE` và `wasAnticipated = false`.
3. **`AUTO_OVERDUE_COMMITMENT` (Tự động chuyển đổi khi task quá hạn sang ngày làm việc mới)**:
   - Thành viên cam kết hoàn thành một mục công việc (`DailyCommitment`) trong ngày làm việc `D` (ví dụ: hoàn thành sub-task hoặc mở PR trước 16:00 ngày `D`).
   - Khi hệ thống đi qua mốc chuyển ngày làm việc sang `D+1` (bỏ qua cuối tuần và ngày nghỉ lễ) mà cam kết đó vẫn ở trạng thái khác `COMPLETED`:
     - Cam kết bị đánh dấu `MISSED_CARRIED_OVER`.
     - Hệ thống **tự động sinh một `Issue`** với `originType = AUTO_OVERDUE_COMMITMENT` ngay trong cột Issue của thành viên tại phiên Daily ngày `D+1`.
     - Nếu cam kết đó có `Risk` liên kết đang ở trạng thái `OPEN`, hệ thống yêu cầu xác nhận trong phiên Daily: nguyên nhân trễ có phải do Risk đó kích hoạt không (nếu có -> đánh dấu Risk `MATERIALIZED` và liên kết vào Issue; nếu trễ do nguyên nhân khác -> giữ nguyên cờ `wasAnticipated = false` và giữ Risk ở trạng thái đánh giá lại).
     - Hạng mục trễ hạn này **bị hệ thống khóa**, không cho phép xóa hoặc di chuyển sang cột Rủi ro.

### 3.3 Sơ đồ vòng đời trạng thái Risk và Issue

```mermaid
stateDiagram-v2
    state "Vòng đời Rủi ro (Risk)" as RiskFlow {
        [*] --> R_OPEN : "Thành viên khai báo Risk"
        R_OPEN --> R_MITIGATED : "Phòng ngừa thành công"
        R_OPEN --> R_MATERIALIZED : "Rủi ro xảy ra thực tế"
        R_MITIGATED --> R_CLOSED : "Hoàn tất task hoặc hết sprint"
        R_OPEN --> R_CLOSED : "Không còn áp dụng"
    }

    state "Vòng đời Vấn đề (Issue)" as IssueFlow {
        [*] --> I_OPEN : "Tạo trực tiếp / Từ Risk / Tự động khi quá hạn sang ngày mới"
        I_OPEN --> I_IN_PROGRESS : "Gán người hỗ trợ và bắt đầu xử lý"
        I_IN_PROGRESS --> I_TEAM_ALERT : "Vướng >= 1 giờ làm việc (SLA Nhóm)"
        I_TEAM_ALERT --> I_ESCALATED : "Vướng >= 4 giờ làm việc (Báo Leader và Mentor)"
        I_OPEN --> I_ESCALATED : "Vướng >= 4 giờ chưa xử lý"
        I_IN_PROGRESS --> I_RESOLVED : "Đã gỡ vướng"
        I_TEAM_ALERT --> I_RESOLVED : "Nhóm đã hỗ trợ xong"
        I_ESCALATED --> I_RESOLVED : "Leader/Mentor đã chốt hướng xử lý"
        I_RESOLVED --> I_CLOSED : "Xác nhận hoàn tất (có thể gắn cờ đưa vào Retro)"
    }

    R_MATERIALIZED --> I_OPEN : "Tự động sinh Issue (ESCALATED_FROM_RISK)"
```

### 3.4 Quy tắc phân biệt Story nhiều ngày và Cam kết trong ngày

Một User Story có thể có độ lớn `2` điểm (0.5-1 ngày) hoặc `3` điểm (1-2 ngày). Để tránh tạo Issue giả khi Story 3 điểm mới làm hết ngày đầu tiên:

- **BR-01 (Đơn vị cam kết hằng ngày)**: Khi chọn một Story cho ngày hôm nay trong Daily, thành viên phải tạo tối thiểu một **Daily Commitment** (đầu ra cụ thể có thể kiểm tra trong ngày, ví dụ: "Hoàn thành API tạo ticket và viết unit test", kèm giờ mục tiêu như `16:00`).
- **BR-02 (Điều kiện tự động tạo Issue qua ngày)**:
  - `DailyCommitment` có `workDate < today` và `status != COMPLETED` -> **bắt buộc tự động tạo Issue (`AUTO_OVERDUE_COMMITMENT`)**.
  - `Ticket` (User Story) có `targetDueDate < today` và `status != DONE` -> **bắt buộc tự động tạo Issue (`AUTO_OVERDUE_TICKET`)**.
  - Nếu Story 3 điểm chưa đến `targetDueDate` và `DailyCommitment` của ngày hôm trước đã `COMPLETED`, hệ thống **không** tạo Issue.

---

## 4. Danh mục yêu cầu chức năng (Functional Requirements)

### 4.1 Phân hệ quản trị dự án, lịch và vai trò

- **FR-01**: Cho phép tạo và cấu hình dự án: tên dự án, ngày bắt đầu/kết thúc (mặc định hỗ trợ mẫu 6 tuần gồm Sprint 0, Sprint 1-5 và giai đoạn Kết thúc), giờ họp Daily hằng sáng, giờ họp chung cuối tuần, link Jira/Git/Kênh chat.
- **FR-02**: Cho phép cấu hình **Lịch ngày làm việc và ngày nghỉ lễ** (ví dụ: nghỉ 01/01/2027, tự động bỏ qua ngày nghỉ khi tính Day Rollover và tính SLA giờ làm việc).
- **FR-03**: Quản lý danh sách thành viên, gán vai trò cố định (`Product Owner`, `Leader`) và nút tự động xếp lịch luân phiên `Scrum Master` và `Quality Owner` cho từng sprint.
- **FR-04**: Cung cấp danh sách kiểm tra đầu dự án (Sprint 0 Readiness Checklist: đã chốt mục tiêu, cấu hình bảo vệ nhánh main qua PR, quy tắc bảo mật dữ liệu AI, mỗi thành viên có tối thiểu 1 ticket cho Sprint 1).

### 4.2 Phân hệ Backlog và Sprint Planning

- **FR-05**: Tạo/sửa Ticket theo mẫu User Story chuẩn (`Là [vai trò], tôi muốn [hành động] để [lợi ích]`) kèm danh sách **Acceptance Criteria (AC)** dạng checklist Có/Không. Hệ thống cảnh báo nếu ticket chuyển sang trạng thái `READY` mà thiếu AC.
- **FR-06**: Hỗ trợ ước lượng Story Points theo thang `{1, 2, 3, 5, 8}`:
  - Chọn `5`: hiển thị cảnh báo gợi ý tách nhỏ ticket.
  - Chọn `8`: hiển thị cảnh báo bắt buộc tách thành các ticket nhỏ hơn trước khi đưa vào Sprint đang chạy.
- **FR-07**: Tạo Sprint với `Sprint Goal` (1 câu bắt buộc), khung thời gian, danh sách ticket cam kết và gợi ý tổng điểm mục tiêu dựa trên Velocity của sprint liền trước (áp dụng từ Sprint 2 trở đi).
- **FR-08 (Khóa phạm vi giữa Sprint)**: Khi Sprint ở trạng thái `ACTIVE`, thao tác thêm ticket mới vào Sprint yêu cầu xác nhận của `Product Owner` và hiển thị hộp thoại đề nghị chọn ticket tương đương để đưa trả lại Backlog (nguyên tắc thêm một việc thì bớt một việc).
- **FR-09**: Cho phép ghi nhận các **Rủi ro cấp Sprint** ngay cuối buổi Planning (phút 25-30) để theo dõi xuyên suốt các phiên Daily trong sprint.

### 4.3 Phân hệ thực thi hằng ngày (Sprint Board và PR Tracking)

- **FR-10**: Bảng Kanban theo 4 cột chuẩn: `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`. Hỗ trợ sắp xếp ưu tiên cột gần `DONE` nhất lên trước khi bật chế độ "Xem trong Daily".
- **FR-11**: Cho phép gắn thông tin Git vào từng ticket: tên nhánh, link Pull Request, người review (`reviewerId`), thời điểm mở PR (`prOpenedAt`) và trạng thái PR (`OPEN`, `CHANGES_REQUESTED`, `APPROVED`, `MERGED`).
- **FR-12 (Cảnh báo PR SLA)**: Tự động tính số **giờ làm việc** kể từ lúc mở PR chưa được review/approve. Nếu vượt ngưỡng cấu hình (mặc định **4 giờ làm việc**), đánh dấu cảnh báo trên card ticket và trên bảng điều khiển của `Quality Owner` và `Leader`.
- **FR-13**: Cho phép `Quality Owner` hoặc `Developer` đánh dấu trạng thái đạt/chưa đạt của từng Acceptance Criteria; chỉ cho phép kéo ticket sang `DONE` khi tất cả AC đều đạt và PR đã `MERGED` (có thể cấu hình nới lỏng cho task không liên quan code).

### 4.4 Phân hệ Daily Standup và Risk-to-Issue Engine (Trọng tâm)

- **FR-14 (Pre-Daily Check-in)**: Trước giờ họp Daily cấu hình (mặc định trước 5 phút), hệ thống mở bảng nhập liệu nhanh cho từng thành viên với dữ liệu gợi ý tự động:
  - Cột **Đã xong**: tự liệt kê các ticket/commitment thành viên đã hoàn thành kể từ phiên Daily trước.
  - Cột **Cam kết hôm nay**: cho phép chọn ticket đang làm và nhập đầu ra cụ thể + giờ dự kiến hoàn thành trong ngày.
  - Cột **Rủi ro tiềm ẩn**: hiển thị các Risk `OPEN` hiện có của thành viên và nút thêm Risk mới kèm kế hoạch phòng ngừa.
  - Cột **Vấn đề / Đang vướng (Issue)**: tự động hiển thị toàn bộ Issue `OPEN`/`IN_PROGRESS`/`ESCALATED` của thành viên, bao gồm mọi Issue vừa được sinh tự động từ cơ chế Rollover qua ngày.
- **FR-15 (Phiên họp Daily 15 phút)**:
  - Đồng hồ đếm ngược 15 phút cho cả nhóm và đồng hồ phụ ~1 phút/người để giữ nhịp buổi họp.
  - Bảng hiển thị ma trận **5 cột theo thành viên**: `Thành viên` | `1. Đã xong` | `2. Cam kết hôm nay` | `3. Rủi ro (Chưa xảy ra)` | `4. Vấn đề / Issue (Đã xảy ra)`.
  - Ghi nhận thành viên tham dự đúng giờ / đi muộn / vắng mặt.
  - Mục **Parking Lot**: ghi lại nhanh các chủ đề kỹ thuật chuyên sâu cần bàn sau 15 phút kèm danh sách người ở lại.
- **FR-16 (Chuyển đổi Risk -> Issue thủ công)**: Tại mỗi thẻ Risk trong cột 3, cung cấp nút "Xảy ra thực tế -> Chuyển thành Issue". Hệ thống mở biểu mẫu kế thừa tiêu đề/task, bắt buộc nhập hành động xử lý + người cần giúp, chuyển trạng thái Risk thành `MATERIALIZED` và di chuyển hạng mục sang cột 4 (Issue).
- **FR-17 (Cơ chế tự động chuyển giao qua ngày - Day Rollover)**:
  - Chạy tự động theo lịch vào mốc cắt ngày làm việc mới (mặc định `08:00` sáng các ngày làm việc, không chạy vào cuối tuần/ngày lễ) và hỗ trợ nút chạy thủ công (idempotent, chạy lại không tạo trùng Issue).
  - Mọi `DailyCommitment` của ngày làm việc trước chưa đạt `COMPLETED` tự động tạo 1 `Issue` với `originType = AUTO_OVERDUE_COMMITMENT`, gắn vào cột Issue của thành viên đó trong ngày mới.
  - Thành viên bắt buộc bổ sung trường **Nguyên nhân gốc ngắn** và **Kế hoạch gỡ vướng** cho các Auto-Issue này trước khi hoàn tất check-in Daily.
- **FR-18 (Theo dõi và Leo thang Issue theo SLA)**:
  - Hệ thống ghi nhận mốc `occurredAt` của từng Issue và tính thời gian vướng theo giờ làm việc.
  - Vướng >= **1 giờ làm việc** (với mức `BLOCKER` hoặc `MAJOR`): bật trạng thái `TEAM_ALERT` và hiển thị thông báo trên bảng Daily để thành viên trong nhóm chủ động hỗ trợ.
  - Vướng >= **4 giờ làm việc (nửa ngày)**: bật trạng thái `ESCALATED_TO_MENTOR`, gắn cảnh báo nổi bật yêu cầu `Leader` trao đổi trực tiếp với `Mentor / Product Owner`.
- **FR-19 (Kiểm tra chất lượng câu cập nhật Daily)**: Cảnh báo mềm (non-blocking) nếu thành viên ghi cam kết hôm nay không có đầu ra/thời hạn cụ thể, hoặc giữ nguyên một ticket quá 2 ngày liên tiếp không có cập nhật mới.

### 4.5 Phân hệ Demo (Sprint Review) và Retrospective

- **FR-20 (Demo Checklist)**: Tổng hợp tự động danh sách ticket `DONE` trong sprint kèm trạng thái AC, cho phép ghi nhận nhận xét của Mentor/PO ngay trong buổi Demo và chuyển nhanh một góp ý thành ticket mới trong Backlog.
- **FR-21 (Retro Board 3 cột)**:
  - Cho phép thành viên nhập thẻ vào 3 cột: **Giữ (Keep)**, **Bỏ hoặc sửa (Drop/Fix)**, **Thử (Try)** trước giờ họp (hỗ trợ bật/tắt chế độ ẩn nội dung cho đến khi Scrum Master mở khóa để tránh hiệu ứng đám đông).
  - Bước 1 của Retro hiển thị tự động **Action Item của sprint trước** kèm chỉ số đo thực tế từ hệ thống (ví dụ: tổng số PR chờ quá 4 giờ trong sprint vừa rồi) để nhóm đánh giá đạt/chưa đạt.
  - Hỗ trợ bỏ phiếu (tối đa 3 phiếu/người) để chọn ra 1 vấn đề quan trọng nhất.
- **FR-22 (Chốt 1 Action Item đo lường được)**: Bắt buộc chốt đúng 1 Action Item chính cho sprint kế tiếp gồm: nội dung hành động, `ownerId` (1 người phụ trách duy nhất), và `verificationMetric` (tiêu chí kiểm tra Có/Không vào cuối sprint sau). Hệ thống tự động tạo 1 thẻ loại `IMPROVEMENT` đưa vào đầu sprint kế tiếp.

### 4.6 Phân hệ báo cáo và chỉ số sức khỏe quy trình

- **FR-23 (Sprint Burndown & Velocity)**: Biểu đồ Burndown theo ngày làm việc trong sprint (đường lý tưởng vs. điểm còn lại thực tế) và biểu đồ Velocity so sánh điểm cam kết vs. điểm hoàn thành qua các sprint.
- **FR-24 (Thống kê Risk và Issue)**:
  - Phân bố nguồn gốc Issue theo sprint: từ Risk dự báo trước (`ESCALATED_FROM_RISK`), phát sinh đột xuất (`UNPLANNED_ISSUE`), và trễ hạn qua ngày (`AUTO_OVERDUE_COMMITMENT`).
  - Tỷ lệ hoàn thành đúng cam kết ngày (`Daily Commitment Reliability %`) theo nhóm và theo từng thành viên.
  - Thời gian trung bình gỡ vướng (MTTR) và danh sách các lần chạm ngưỡng SLA 1h / 4h.
- **FR-25 (Bảng điểm quy trình nhóm & Xuất biên bản)**:
  - Tổng hợp các chỉ báo quy trình (tỷ lệ cập nhật Daily đúng giờ, tỷ lệ PR review trong 4 giờ, độ khớp trạng thái PR-Ticket, hoàn thành Retro Action Item) nhằm hỗ trợ chấm điểm quy trình 20/100 điểm.
  - Cho phép xuất biên bản phiên Daily, biên bản Planning và báo cáo cuối sprint ra định dạng Markdown hoặc JSON/CSV.

---

## 5. Mô hình dữ liệu logic (Entity Relationship)

```mermaid
erDiagram
    PROJECT ||--o{ PROJECT_MEMBER : "co"
    PROJECT ||--o{ HOLIDAY : "lich_nghi"
    PROJECT ||--o{ SPRINT : "chia_thanh"
    PROJECT ||--o{ TICKET : "chua"

    USER ||--o{ PROJECT_MEMBER : "tham_gia"
    SPRINT ||--o{ SPRINT_ROLE_ASSIGNMENT : "luan_phien_vai_tro"
    SPRINT ||--o{ TICKET : "cam_ket"
    SPRINT ||--o{ DAILY_SESSION : "to_chuc"
    SPRINT ||--o{ RETRO_SESSION : "tong_ket"
    SPRINT ||--o{ RISK : "rui_ro_cap_sprint"
    SPRINT ||--o{ ISSUE : "van_de_phat_sinh"

    TICKET ||--o{ ACCEPTANCE_CRITERION : "gom"
    TICKET ||--o{ PULL_REQUEST : "lien_ket"
    TICKET ||--o{ DAILY_COMMITMENT : "cam_ket_ngay"

    DAILY_SESSION ||--o{ DAILY_ENTRY : "ghi_nhan_tung_thanh_vien"
    DAILY_ENTRY ||--o{ DAILY_COMMITMENT : "cam_ket_hom_nay"
    DAILY_SESSION ||--o{ PARKING_LOT_ITEM : "ban_sau_hop"

    RISK ||--o| ISSUE : "chuyen_doi_thanh"
    DAILY_COMMITMENT ||--o| ISSUE : "tu_dong_sinh_khi_qua_han"
    ISSUE ||--o{ ISSUE_EVENT : "lich_su_xu_ly_va_SLA"

    RETRO_SESSION ||--o{ RETRO_CARD : "y_kien_3_cot"
    RETRO_SESSION ||--o{ RETRO_ACTION_ITEM : "chot_cai_tien"
```

### Ràng buộc toàn vẹn dữ liệu chính

- **Tính duy nhất của Rollover (Idempotency)**: mỗi `DailyCommitment` chỉ được sinh tối đa **1** `Issue` loại `AUTO_OVERDUE_COMMITMENT` (ràng buộc `UNIQUE(sourceCommitmentId)`).
- **Tính đơn hướng Risk -> Issue**: `Risk.status = MATERIALIZED` bắt buộc có `convertedIssueId != NULL`; không có API nào cho phép chuyển ngược `Issue` về `Risk`.
- **Toàn vẹn thành viên trong Daily**: mỗi `(dailySessionId, memberId)` chỉ có đúng 1 bản ghi `DailyEntry`.
- **Ràng buộc giờ làm việc**: mọi phép tính trễ hạn và SLA 1h / 4h sử dụng cấu hình giờ hành chính (mặc định `08:30-12:00` và `13:30-17:30`, thứ Hai đến thứ Sáu, trừ bảng `HOLIDAY`).

---

## 6. Luồng nghiệp vụ tiêu biểu

### 6.1 Luồng tự động chuyển Task trễ hạn sang ngày mới thành Issue

```mermaid
sequenceDiagram
    participant Dev as "Thành viên"
    participant App as "Hệ thống Scrum"
    participant Job as "Rollover Engine (08:00 sáng)"
    participant SM as "Scrum Master"

    Dev->>App: "Ngày D (Daily sáng): tạo cam kết hoàn thành Task X trước 16:00"
    Dev->>App: "Ngày D (tùy chọn): ghi nhận Risk R1 ở cột Rủi ro"
    Note over Dev,App: "Hết ngày D: Task X vẫn ở trạng thái IN_PROGRESS (chưa xong)"
    Job->>App: "Ngày D+1 (08:00): quét DailyCommitment ngày D chưa COMPLETED"
    App->>App: "Đánh dấu Commitment = MISSED_CARRIED_OVER"
    App->>App: "Tạo Issue I1 (origin = AUTO_OVERDUE_COMMITMENT)"
    App-->>Dev: "Hiển thị Issue I1 tại Cột 4 (Issue) của Daily ngày D+1, yêu cầu nhập nguyên nhân"
    alt "Nguyên nhân khớp Risk R1 đã dự báo"
        Dev->>App: "Xác nhận Risk R1 đã xảy ra -> liên kết R1 vào I1"
        App->>App: "Đổi R1.status = MATERIALIZED, I1.wasAnticipated = true"
    else "Vấn đề xảy ra ngoài Risk R1"
        Dev->>App: "Nhập nguyên nhân mới + người hỗ trợ cho I1"
        App->>App: "Giữ I1.wasAnticipated = false, R1 giữ trạng thái đánh giá riêng"
    end
    SM->>App: "Điều hành Daily 15 phút, rà soát toàn bộ Cột 4 (Issue) và phân công gỡ vướng"
```

---

## 7. Yêu cầu phi chức năng (Non-Functional Requirements)

| Nhóm | Yêu cầu cụ thể | Tiêu chí kiểm chứng |
| --- | --- | --- |
| **Hiệu năng** | Thao tác tải bảng Daily, kéo thả Kanban, chuyển Risk -> Issue phải mượt trong buổi họp 15 phút | Thời gian phản hồi API p95 < 300ms với quy mô 10-50 thành viên và 500 ticket/dự án |
| **Tính toàn vẹn & Idempotency** | Tác vụ Rollover qua ngày không tạo Issue trùng nếu chạy nhiều lần hoặc máy chủ khởi động lại | Chạy Rollover Engine 3 lần liên tiếp cho cùng một ngày chỉ tạo đúng 1 Issue cho mỗi cam kết trễ |
| **Kiểm toán (Auditability)** | Mọi thay đổi trạng thái Risk -> Issue, thay đổi phạm vi giữa sprint và leo thang SLA đều lưu vết | Bảng `IssueEvent` và `AuditLog` ghi rõ `actorId`, `timestamp`, trạng thái cũ và mới |
| **Khả dụng trên thiết bị** | Giao diện bảng Daily và Sprint Board dùng tốt trên màn hình laptop (1280px+) và xem/cập nhật nhanh được trên di động (375px+) | Không vỡ bảng, không tràn ngang ngoài container cuộn, vùng chạm tối thiểu 40px |
| **Bảo mật & Quyền riêng tư** | Xác thực người dùng theo phiên bảo mật, kiểm soát phân quyền ở tầng API (không chỉ ẩn nút trên UI), không tự động gửi dữ liệu dự án sang dịch vụ AI bên ngoài | Người dùng vai trò `Developer` gọi trực tiếp API duyệt thay đổi phạm vi sprint trả về `403 Forbidden` |
| **Dễ vận hành** | Có thể chạy cục bộ bằng 1-2 lệnh chuẩn, hỗ trợ xuất/nhập dữ liệu dự phòng | Dữ liệu mẫu 6 tuần (5 thành viên + Mentor) khởi tạo sẵn qua lệnh seed |

---

## 8. Tiêu chí nghiệm thu tổng thể (Acceptance Criteria - Có/Không)

Tuân thủ chuẩn viết AC trong tài liệu đào tạo Scrum, mọi tiêu chí dưới đây đều kiểm chứng được bằng **Có** hoặc **Không**:

1. **AC-01**: Màn hình Daily của một ngày làm việc có hiển thị đầy đủ 5 cột cho từng thành viên (Thành viên, Đã xong, Cam kết hôm nay, Rủi ro, Vấn đề/Issue) hay không?
2. **AC-02**: Khi thành viên bấm "Đã xảy ra -> Chuyển thành Issue" trên một thẻ Rủi ro, thẻ đó có biến mất khỏi danh sách Risk đang mở (`OPEN`), chuyển sang `MATERIALIZED`, và xuất hiện ngay lập tức ở cột Issue cùng liên kết ngược về Risk gốc hay không?
3. **AC-03**: Khi một cam kết công việc của ngày làm việc `D` chưa hoàn thành và hệ thống chuyển sang ngày làm việc `D+1`, hệ thống có tự động sinh đúng 1 Issue loại `AUTO_OVERDUE_COMMITMENT` ở cột Issue của thành viên đó và ngăn không cho phân loại mục quá hạn đó là Risk hay không?
4. **AC-04**: Khi chạy lại tiến trình Rollover cho cùng ngày `D+1`, hệ thống có đảm bảo không tạo Issue trùng lặp hay không?
5. **AC-05**: Khi một Issue mức `BLOCKER` tồn tại vượt quá 1 giờ làm việc (và vượt quá 4 giờ làm việc, bỏ qua giờ nghỉ trưa và ngày nghỉ lễ), hệ thống có tự động nâng trạng thái cảnh báo sang `TEAM_ALERT` và `ESCALATED_TO_MENTOR` hay không?
6. **AC-06**: Khi cố thêm một ticket mới vào Sprint đang `ACTIVE` bằng tài khoản không phải `Product Owner`, hệ thống có chặn và trả lỗi phân quyền hay không?
7. **AC-07**: Khi một PR mở quá 4 giờ làm việc chưa có review, ticket tương ứng có hiển thị nhãn cảnh báo PR SLA hay không?
8. **AC-08**: Buổi Retro có hiển thị kết quả Action Item của sprint trước và bắt buộc điền đủ người phụ trách + tiêu chí đo Có/Không khi chốt Action Item mới hay không?
