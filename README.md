# Scrum Daily Hub

Web app quản lý nhịp làm việc Agile Scrum hằng ngày cho nhóm 5 thành viên, trọng tâm là **buổi Daily 15 phút với mô hình tách bạch Rủi ro (chưa xảy ra) và Vấn đề (đã xảy ra)**.

Giao diện bản gọn lấy cảm hứng từ [template Figma](https://www.figma.com/design/rM1Iyl2FEAV70dRIPBcT20/AI-Project-Management-Views-UI-Kit--Kanban--Gantt---Calendar--Community-), đã cắt bớt phần AI/SaaS không cần thiết. Đặc tả thiết kế ở [`design/simplified-ui.md`](design/simplified-ui.md).

![Daily hôm nay](design/app-screenshots/daily.png)

## Chức năng đã có

- **Đăng nhập** email/mật khẩu (session cookie, mật khẩu băm scrypt) và đổi nhanh người dùng demo để thử phân quyền.
- **Daily hôm nay**: bảng 5 cột theo thành viên; tự động rollover cam kết quá hạn sang Issue (lazy, idempotent); đồng hồ 15 phút; lọc theo Issue/Risk; tick hoàn thành cam kết; bổ sung nguyên nhân gốc cho Issue tự động; chuyển Rủi ro thành Vấn đề bằng biểu mẫu; nút **Chốt ngày**; Parking Lot.
- **Sprint Board**: 4 cột, tiến độ AC, trạng thái PR và cảnh báo **PR quá 4h**.
- **Rủi ro & Vấn đề**: 2 tab, khai báo Rủi ro hoặc Vấn đề, chuyển Risk → Issue, hiển thị nguồn gốc + SLA.
- **Backlog & Planning**: danh sách story, cảnh báo `Thiếu AC` / `Nên tách nhỏ`, rail Sprint với velocity hint; tạo User Story kèm AC; **khóa phạm vi sprint đang chạy** (non-PO nhận 403).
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
npm run db:reset      # tạo DB + seed dữ liệu mẫu
npm run dev           # http://localhost:3000
```

> `npm run db:reset` sẽ **xóa dữ liệu hiện có** rồi seed lại. Không chạy nếu đang muốn giữ dữ liệu.

Build và chạy bản production:

```powershell
npm run build
npm run start
```

Chạy test:

```powershell
npm test
```

## Tài khoản mẫu

| Vai trò | Email |
| --- | --- |
| Product Owner (Mentor) | `mentor@scrum.local` |
| Leader | `bao@scrum.local` |
| Scrum Master (Sprint 1) | `chuong@scrum.local` |
| Quality Owner (Sprint 1) | `huy@scrum.local` |
| Developer | `minh@scrum.local` |
| Developer | `nam@scrum.local` |

Mật khẩu chung: `123456`. Trang đăng nhập cũng có nút vào nhanh từng tài khoản (có thể tắt bằng `ALLOW_DEV_SWITCH=0` trong `.env`).

## Dữ liệu mẫu

`prisma/seed.ts` sinh dữ liệu **theo ngày chạy lệnh**:

- Sprint 1 = tuần hiện tại (Thứ Hai → Chủ Nhật), Sprint 0 = tuần trước, Sprint 2–5 = các tuần sau; dự án dài 6 tuần. Ngày lễ `2027-01-01`.
- 5 thành viên + Mentor; phân công Scrum Master / Quality Owner luân phiên theo sprint.
- Ticket Sprint 0 đã DONE (tạo velocity cho sprint trước), ticket Sprint 1 đủ trạng thái, backlog 5 story.
- **Một cam kết chưa hoàn thành của ngày làm việc trước** được seed ở trạng thái `PLANNED`; lần đầu mở Daily, Rollover tự chuyển thành Issue `AUTO_OVERDUE_COMMITMENT` (chạy lại không tạo trùng).
- Retro Sprint 1 có sẵn thẻ + phiếu bầu; Retro Sprint 0 có Action Item để màn Retro hiển thị phần kiểm chứng.

Nếu chạy seed vào cuối tuần, mốc "hôm nay" lùi về ngày làm việc gần nhất.

## API chính

| Method & đường dẫn | Mục đích | Phân quyền |
| --- | --- | --- |
| `POST /api/auth/login` / `switch` / `logout` | Đăng nhập, đổi user demo, đăng xuất | công khai / session |
| `POST /api/projects/[id]/rollover` | Chạy Rollover + đánh giá SLA (idempotent) | SM/Leader/PO |
| `POST /api/risks` | Khai báo rủi ro | thành viên dự án |
| `POST /api/risks/[id]/materialize` | Risk → Issue | thành viên dự án |
| `POST /api/issues` | Tạo Issue đột xuất | thành viên dự án |
| `PATCH /api/issues/[id]` | Nguyên nhân gốc, hành động, người hỗ trợ, trạng thái | owner/helper/SM/Leader/PO |
| `PATCH /api/commitments/[id]` | Cập nhật cam kết | owner/SM/Leader/PO |
| `POST /api/tickets` | Tạo User Story; thêm vào sprint đang chạy | PO (khi sprint ACTIVE) |
| `PATCH /api/tickets/[id]` | Trạng thái ticket, PR, AC | thành viên dự án; chặn `DONE` khi AC/PR chưa đạt |
| `POST /api/retro/cards` | Thêm thẻ Retro | thành viên dự án |
| `POST /api/retro/cards/[id]/vote` | Bỏ / rút phiếu (tối đa 3) | thành viên dự án |
| `POST /api/retro/action-items` | Chốt 1 Action Item | SM/Leader/PO |
| `GET /api/reports/export` | Xuất báo cáo Markdown | thành viên dự án |

## Kiểm thử

`npm test` chạy 12 test Vitest:

- `tests/working-time.test.ts`: giờ làm việc qua nghỉ trưa, cuối tuần, ngày lễ; lùi giờ làm việc.
- `tests/domain.test.ts`: rollover tạo đúng 1 Issue và idempotent; Risk → Issue (kể cả chặn chuyển lần 2); RBAC 403 khi Developer thêm ticket vào sprint ACTIVE; chặn ticket 8 điểm vào sprint; DONE gate theo AC + PR.

## Cấu trúc thư mục

```
app/                 pages (login, (app)/daily|board|risks|backlog|retro|reports), API routes, globals.css
components/          Sidebar, DailyBoard, RisksView, BacklogView, RetroView, các dialog
lib/                 auth, prisma client, working-time, API helpers
lib/domain/          rollover, issues, risks, tickets, retro, reports, rbac, data loaders
prisma/              schema + seed
tests/               Vitest
design/              thiết kế + prototype + ảnh chụp
requirements_spec.md, implementation_plan.md
```

## Giới hạn đã biết (làm tiếp)

- Chưa có kéo–thả Kanban; chưa có UI cập nhật trạng thái ticket / tick AC / cập nhật PR (đã có API `PATCH /api/tickets/[id]` và quy tắc chặn DONE ở tầng domain).
- Chưa có UI thêm Parking Lot, tạo/sửa cam kết ngoài tick hoàn thành, điểm danh.
- Chưa có màn quản lý dự án/sprint/thành viên/lịch nghỉ lễ (dữ liệu nằm ở DB; rollover đã đọc bảng `Holiday`).
- Chưa có UI cấu hình luân phiên SM/QA (seed đã gán sẵn theo sprint).
- Demo chưa có ghi chú Mentor / tạo ticket từ góp ý; báo cáo chưa có burndown, velocity nhiều sprint, CSV.
- Responsive mới ở mức cơ bản (sidebar thu thành thanh trên, Daily cuộn ngang); luồng thao tác nhanh trên mobile chưa tối ưu.
- `ALLOW_DEV_SWITCH` chỉ dành cho demo/local; không bật ở môi trường thật.

## Ghi chú Figma

- Thiết kế gọn: [`design/simplified-ui.md`](design/simplified-ui.md)
- Phân tích template: [`design/figma/template-analysis.md`](design/figma/template-analysis.md)
- Prototype tĩnh bấm được: [`design/prototype/index.html`](design/prototype/index.html)
- Ảnh chụp app: [`design/app-screenshots/`](design/app-screenshots/)
- Personal Access Token của Figma được lưu ngoài repo tại `%USERPROFILE%\.figma\token`, không nằm trong mã nguồn.
