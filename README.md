# Scrum Daily Hub

Web app quản lý nhịp làm việc Agile Scrum hằng ngày cho nhóm nhỏ, trọng tâm là **buổi Daily 15 phút với mô hình tách bạch Rủi ro (chưa xảy ra) và Vấn đề (đã xảy ra)**.

Giao diện bản gọn lấy cảm hứng từ [template Figma](https://www.figma.com/design/rM1Iyl2FEAV70dRIPBcT20/AI-Project-Management-Views-UI-Kit--Kanban--Gantt---Calendar--Community-), đã cắt bớt phần AI/SaaS không cần thiết. Đặc tả thiết kế ở [`design/simplified-ui.md`](design/simplified-ui.md).

> **Không có dữ liệu mẫu.** Hệ thống bắt đầu với cơ sở dữ liệu trống. Người dùng đầu tiên tạo tài khoản Leader, tự tạo dự án, thêm thành viên và giao việc Daily cho từng người.

> `requirements_spec.md` và `implementation_plan.md` là tài liệu phân tích/kế hoạch ban đầu. Ứng dụng hiện tại đã bỏ seed dữ liệu mẫu và bổ sung luồng thiết lập, tạo dự án, quản lý thành viên và giao việc Daily.

## Luồng sử dụng lần đầu

1. Chạy app, mở trình duyệt → hệ thống chuyển tới `/setup` để **tạo tài khoản Leader đầu tiên**.
2. Vào **Dự án & Thành viên** → **Tạo dự án**: nhập tên, ngày bắt đầu, số tuần, giờ họp Daily/cuối tuần, mục tiêu Sprint 1. Hệ thống tự sinh các sprint theo tuần (Sprint 1 đang chạy) và đưa bạn vào vai **Leader**.
3. Trong **Thành viên**: thêm người bằng email + tên + vai trò.
   - Email đã có tài khoản → được thêm vào dự án ngay.
   - Email mới → tạo tài khoản mới với **mật khẩu tạm** hiển thị sau khi thêm; gửi email + mật khẩu đó cho người đó để đăng nhập.
   - Thành viên đăng nhập tại `/login` bằng chính email đó. Nếu quên mật khẩu tạm, Leader/PO bấm **Cấp lại mật khẩu** trong danh sách thành viên để lấy mật khẩu mới.
   - Khi thành viên rời nhóm, Leader/PO bấm **Xóa khỏi dự án**. Tài khoản vẫn được giữ (email không đổi) nên thêm lại sau không tạo tài khoản trùng; dữ liệu lịch sử trong dự án vẫn còn.
4. Vào **Daily**: form **Giao việc hôm nay** (chọn thành viên, nội dung/ý tưởng cần hoàn thành, giờ mục tiêu) → việc xuất hiện ngay ở cột “Cam kết hôm nay” của người đó.
5. Thành viên có thể tự **Check-in**, tick hoàn thành cam kết; Leader/PO/SM có thể check-in thay, giao việc thay, tick hoàn thành thay và xóa việc giao nhầm.
6. Cuối sprint, tại **Dự án & Thành viên** Leader/PO có thể kết thúc sprint đang chạy để bắt đầu sprint kế tiếp. Mỗi ngày, Leader mở Daily để giao việc cho ngày làm việc hiện tại; cam kết chưa xong khi sang ngày làm việc mới sẽ tự chuyển thành Issue (khi mở Daily hoặc bấm “Chốt ngày”).

## Chức năng đã có

- **Xác thực**: thiết lập tài khoản đầu tiên (`/setup`), đăng nhập/đăng xuất bằng session cookie, mật khẩu băm scrypt.
- **Tài khoản cá nhân** (`/account`): mỗi người tự đổi tên hiển thị, chức danh và mật khẩu (đổi mật khẩu sẽ đăng xuất các thiết bị khác). **Email đăng nhập là cố định** theo tài khoản để tránh trùng email.
- **Nhiều dự án**: tạo dự án mới (tự sinh sprint theo tuần), chọn/chuyển dự án ở sidebar hoặc trang Dự án; **sửa/xóa dự án** (Leader/PO); dữ liệu Daily/Board/Báo cáo luôn theo dự án đang chọn.
- **Sprint**: **thêm / sửa / xóa / kích hoạt** sprint ngay trong trang Dự án (Leader/PO/SM). Kích hoạt sprint dự kiến sẽ kết thúc sprint đang chạy; chỉ xóa được sprint chưa có dữ liệu; chặn trùng tên và trùng khoảng thời gian.
- **Thành viên**: Leader/Product Owner thêm thành viên, tạo tài khoản mới với mật khẩu tạm, **đổi vai trò** Leader / Developer / Product Owner; **cấp lại mật khẩu** khi thành viên quên (phiên cũ bị hủy); **xóa thành viên khỏi dự án** khi rời nhóm (tài khoản vẫn giữ, thêm lại không tạo trùng email).
- **Daily**: bảng 5 cột theo thành viên; Leader/PO/SM **giao việc cho từng người mỗi ngày** (và xóa khi giao nhầm); check-in; tick hoàn thành; bổ sung nguyên nhân gốc cho Issue tự động; tự động rollover cam kết quá hạn (idempotent); đồng hồ 15 phút; lọc Issue/Risk; chuyển Rủi ro thành Vấn đề; nút **Chốt ngày**; Parking Lot.
- **Sprint Board**: 4 cột, tiến độ AC, trạng thái PR và cảnh báo **PR quá 4h** (màn hình theo dõi trực quan; thao tác sửa ticket nằm ở Backlog & Planning).
- **Rủi ro & Vấn đề**: 2 tab, khai báo Rủi ro hoặc Vấn đề, chuyển Risk → Issue, hiển thị nguồn gốc + SLA.
- **Backlog & Planning**: quản lý **cả ticket trong Backlog và ticket trong sprint đang chạy**: tạo User Story kèm AC; **sửa** tiêu đề/mô tả/loại/điểm/người làm/sprint/hạn chót/trạng thái/PR/AC (thêm, xóa, tick đạt); **xóa ticket** (Leader/PO); cảnh báo `Thiếu AC` / `Nên tách nhỏ`, rail Sprint + velocity hint. **Khóa phạm vi sprint đang chạy**: chuyển ticket vào/rời sprint ACTIVE cần Product Owner (non-PO nhận 403).
- **Demo & Retro**: tab Demo; Retro 3 cột; thêm thẻ; bỏ phiếu tối đa 3 phiếu/người; hiển thị Action Item sprint trước; chốt đúng 1 Action Item và tự tạo thẻ cải tiến cho sprint kế tiếp.
- **Báo cáo**: 4 chỉ số, 2 biểu đồ thanh, xuất Markdown.
- **Kiểm soát**: RBAC ở tầng domain; PR/AC gate trước khi ticket chuyển `DONE`; rollover + SLA 1h/4h tính theo giờ làm việc (bỏ cuối tuần, ngày lễ, giờ nghỉ trưa).

## Công nghệ

Next.js 15 (App Router) · React 19 · TypeScript · Prisma 6 · SQLite · CSS viết tay theo design token.

## Chạy thử

Yêu cầu Node 20+.

```powershell
npm install
Copy-Item .env.example .env
npm run db:reset      # tạo cấu trúc DB trống (không có dữ liệu mẫu)
npm run dev           # http://localhost:3000
```

Lần đầu mở app sẽ vào `/setup` để tạo tài khoản Leader. Muốn xóa sạch và làm lại từ đầu: `npm run db:reset` (xóa toàn bộ dữ liệu, không seed).

Build và chạy bản production:

```powershell
npm run build
npm run start
```

Chạy test:

```powershell
npm test
```

### Biến môi trường

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `DATABASE_URL` | `file:./dev.db` | Đường dẫn SQLite (đổi sang PostgreSQL khi triển khai thật) |
| `COOKIE_SECURE` | (tắt) | Đặt `1` khi chạy sau HTTPS để bật cookie `Secure` |

## API chính

| Method & đường dẫn | Mục đích | Phân quyền |
| --- | --- | --- |
| `POST /api/auth/setup` | Tạo tài khoản đầu tiên | chỉ khi DB chưa có người dùng |
| `POST /api/auth/login` / `logout` | Đăng nhập, đăng xuất | công khai / session |
| `PATCH /api/account` | Tự cập nhật tên/email/chức danh | người dùng đã đăng nhập |
| `POST /api/account/password` | Tự đổi mật khẩu (cần mật khẩu hiện tại) | người dùng đã đăng nhập |
| `POST /api/projects` | Tạo dự án + các sprint theo tuần | người dùng đã đăng nhập (người tạo thành Leader) |
| `PATCH` / `DELETE /api/projects/[id]` | Sửa / xóa dự án | Leader/PO của dự án |
| `POST /api/projects/[id]/sprints` | Thêm sprint | Leader/PO/SM |
| `PATCH` / `DELETE /api/projects/[id]/sprints/[sprintId]` | Sửa / xóa sprint | Leader/PO/SM |
| `POST /api/projects/[id]/sprints/[sprintId]/activate` | Kích hoạt sprint dự kiến (kết thúc sprint đang chạy) | Leader/PO/SM |
| `PATCH /api/projects/[id]/members/[userId]` | Đổi vai trò thành viên | Leader/PO của dự án |
| `POST /api/projects/switch` | Chọn dự án đang làm việc | thành viên dự án |
| `POST /api/projects/[id]/members` | Thêm thành viên (tạo tài khoản nếu email mới) | Leader/PO của dự án |
| `POST /api/projects/[id]/members/[userId]/password` | Cấp lại mật khẩu tạm cho thành viên | Leader/PO của dự án |
| `DELETE /api/projects/[id]/members/[userId]` | Xóa thành viên khỏi dự án (giữ tài khoản) | Leader/PO của dự án |
| `POST /api/projects/[id]/sprint/advance` | Kết thúc sprint đang chạy, bắt đầu sprint kế tiếp | Leader/PO/SM |
| `POST /api/projects/[id]/rollover` | Chạy Rollover + đánh giá SLA (idempotent) | SM/Leader/PO |
| `POST /api/commitments` | Leader/PO/SM **giao việc Daily** cho thành viên (hoặc tự thêm cho mình) | SM/Leader/PO hoặc chính chủ |
| `PATCH /api/commitments/[id]` | Tick hoàn thành / cập nhật cam kết | chủ cam kết hoặc SM/Leader/PO |
| `DELETE /api/commitments/[id]` | Xóa việc giao nhầm (chặn nếu đã sinh Issue) | chủ cam kết hoặc SM/Leader/PO |
| `POST /api/daily/checkin` | Check-in Daily (self hoặc thay) | chính chủ hoặc SM/Leader/PO |
| `POST /api/risks` | Khai báo rủi ro | thành viên dự án |
| `POST /api/risks/[id]/materialize` | Risk → Issue | thành viên dự án |
| `POST /api/issues` | Tạo Issue đột xuất | thành viên dự án |
| `PATCH /api/issues/[id]` | Nguyên nhân gốc, hành động, người hỗ trợ, trạng thái | owner/helper/SM/Leader/PO |
| `POST /api/tickets` | Tạo User Story; thêm vào sprint đang chạy | PO (khi sprint ACTIVE) |
| `PATCH /api/tickets/[id]` | Sửa ticket: nội dung, điểm, người làm, sprint, trạng thái, PR, AC | thành viên dự án; chuyển vào/rời sprint ACTIVE cần PO; chặn `DONE` khi AC/PR chưa đạt |
| `DELETE /api/tickets/[id]` | Xóa ticket | Leader/PO |
| `POST /api/retro/cards` | Thêm thẻ Retro | thành viên dự án |
| `POST /api/retro/cards/[id]/vote` | Bỏ / rút phiếu (tối đa 3) | thành viên dự án |
| `POST /api/retro/action-items` | Chốt 1 Action Item | SM/Leader/PO |
| `GET /api/reports/export` | Xuất báo cáo Markdown | thành viên dự án |

## Kiểm thử

`npm test` chạy **31 test Vitest**:

- `tests/working-time.test.ts`: giờ làm việc qua nghỉ trưa, cuối tuần, ngày lễ; lùi giờ làm việc.
- `tests/domain.test.ts`: rollover tạo đúng 1 Issue và idempotent; Risk → Issue (kể cả chặn chuyển lần 2); RBAC 403 khi Developer thêm ticket vào sprint ACTIVE; chặn ticket 8 điểm vào sprint; DONE gate theo AC + PR.
- `tests/setup.test.ts`: tạo dự án sinh sprint đúng (không sinh dữ liệu mẫu); thêm thành viên mới có mật khẩu tạm; Leader giao việc Daily / Developer bị 403 khi giao cho người khác / tự thêm cho mình; xóa cam kết.
- `tests/flow.test.ts`: chuyển sprint; check-in Daily (tự check-in, chặn Developer check-in thay, Leader check-in thay).
- `tests/password.test.ts`: Leader cấp lại mật khẩu tạm, mật khẩu cũ hết hiệu lực, phiên cũ bị hủy; Developer nhận 403.
- `tests/account.test.ts`: tự cập nhật tên/chức danh; chặn đổi email đăng nhập (email cố định); tự đổi mật khẩu (chặn mật khẩu hiện tại sai, hủy phiên khác, giữ phiên hiện tại).
- `tests/members.test.ts`: Leader xóa thành viên khỏi dự án (giữ tài khoản, xóa phân công vai trò sprint); Developer bị 403; không tự xóa mình; thêm lại bằng email khác hoa/thường không tạo tài khoản trùng.
- `tests/management.test.ts`: CRUD sprint (tạo/sửa/kích hoạt/xóa, chặn trùng tên & trùng thời gian, chặn xóa sprint đang chạy/có dữ liệu); sửa/xóa dự án; đổi vai trò thành viên.
- `tests/ticket-crud.test.ts`: sửa toàn bộ trường ticket + AC (thêm/xóa/tick đạt) + PR; khóa phạm vi sprint ACTIVE; xóa ticket.

## Cấu trúc thư mục

```
app/                 pages (setup, login, (app)/daily|board|risks|backlog|retro|reports|projects), API routes, globals.css
components/          Sidebar, DailyBoard, ProjectsView, RisksView, BacklogView, RetroView, các dialog
lib/                 auth, prisma client, working-time, projects helper, API helpers
lib/domain/          rollover, issues, risks, tickets, retro, reports, rbac, projects, members, commitments, daily, data loaders
prisma/              schema (không có seed dữ liệu mẫu)
tests/               Vitest
design/              thiết kế + prototype tĩnh (có dữ liệu minh hoạ trong bản thiết kế)
requirements_spec.md, implementation_plan.md
```

## Giới hạn đã biết (làm tiếp)

- Chưa có kéo–thả Kanban; chưa có UI cập nhật trạng thái ticket / tick AC / cập nhật PR (đã có API `PATCH /api/tickets/[id]` và quy tắc chặn DONE ở tầng domain).
- Chưa có UI sửa/đóng Rủi ro–Vấn đề (hiện tạo, chuyển Risk→Issue, bổ sung nguyên nhân gốc, SLA tự động); chưa có sửa nội dung/giờ của cam kết Daily và chưa có CRUD cho Parking Lot / thẻ Retro / Action Item; chưa xóa hẳn tài khoản hay đặt lịch nghỉ lễ qua UI. Email đăng nhập của tài khoản được cố định.
- Chưa có UI thêm Parking Lot, tạo/sửa cam kết ngoài tick hoàn thành; cam kết Leader giao hiện chỉ áp dụng cho ngày làm việc hiện tại (mỗi ngày Leader mở Daily để giao tiếp).
- Chưa có UI cấu hình luân phiên Scrum Master / Quality Owner theo sprint (dữ liệu đã hỗ trợ; có thể bổ sung sau). Khi chưa gán SM/QA, quyền điều hành nằm ở Leader/PO.
- Demo chưa có ghi chú Mentor / tạo ticket từ góp ý; báo cáo chưa có burndown, velocity nhiều sprint, CSV.
- Responsive mới ở mức cơ bản (sidebar thu thành thanh trên, Daily cuộn ngang); luồng thao tác nhanh trên mobile chưa tối ưu.
- Hệ thống xác thực dùng session cookie; chưa có quên mật khẩu qua email (OTP/link), xác thực email, giới hạn đăng nhập sai. Hiện đổi mật khẩu được ở `/account`; Leader/PO có thể cấp lại mật khẩu tạm cho thành viên.

## Ghi chú Figma

- Thiết kế gọn: [`design/simplified-ui.md`](design/simplified-ui.md)
- Phân tích template: [`design/figma/template-analysis.md`](design/figma/template-analysis.md)
- Prototype tĩnh bấm được: [`design/prototype/index.html`](design/prototype/index.html) (dùng dữ liệu minh hoạ cho thiết kế)
- Personal Access Token của Figma được lưu ngoài repo tại `%USERPROFILE%\.figma\token`, không nằm trong mã nguồn.
