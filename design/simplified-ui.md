# Thiết kế gọn cho Scrum Daily Hub

Mục tiêu của bản này: **một chỗ để chạy buổi Daily 15 phút thật nhanh**, nhìn ra ngay ai đang vướng, phân biệt rạch ròi Rủi ro với Vấn đề, rồi mới mở dần các màn khác. Lấy nền từ [template Figma](https://www.figma.com/design/rM1Iyl2FEAV70dRIPBcT20) nhưng cắt hết phần “AI/SaaS kit” không phục vụ nghiệp vụ.

Bản xem thử bấm được: [`prototype/index.html`](prototype/index.html) — dữ liệu mẫu ngày Thứ Hai 28/12/2026, Sprint 1 ngày 5/7.

Ảnh chụp: [Daily](prototype/screenshots/daily.png) · [Sprint Board](prototype/screenshots/board.png) · [Rủi ro & Vấn đề](prototype/screenshots/risks.png) · [Backlog](prototype/screenshots/backlog.png) · [Demo & Retro](prototype/screenshots/retro.png) · [Báo cáo](prototype/screenshots/reports.png)

## Nguyên tắc

1. **Một màn hình = một việc.** Daily để chạy họp; Board để nhìn dòng chảy; Rủi ro & Vấn đề để tra cứu; Backlog để chuẩn bị; Demo & Retro để chốt; Báo cáo để nhìn xu hướng.
2. **Trạng thái phải đọc được không cần chú thích.** Hổ phách = Rủi ro (chưa xảy ra), đỏ hồng = Vấn đề (đã xảy ra), xanh lá = xong, indigo = hành động chính.
3. **Không thêm lớp chrome.** Bỏ AI assistant, tìm kiếm toàn cục, view switcher, dashboard KPI lớn. Tổng cộng 1 sidebar + 1 page-head + nội dung.
4. **Đọc trước, sửa tại chỗ.** Bảng Daily là bảng đọc; thao tác hiếm (chuyển Risk → Issue, bổ sung nguyên nhân) nằm ngay trên thẻ, không mở modal lớn.
5. **Nội dung ngắn.** Tiêu đề 1 dòng, mô tả 1–2 dòng; phần giải thích dài để trong tooltip/side panel sau.

## Design token

```css
/* Nền & chữ */
--canvas: #f8fafc;        /* nền nội dung */
--surface: #ffffff;       /* thẻ, panel */
--sidebar: #0f172a;       /* sidebar tối */
--line: #e2e8f0;          /* viền thẻ */
--line-soft: #f1f5f9;     /* đường chia hàng */
--text: #0f172a;
--text-2: #334155;
--muted: #64748b;
--faint: #94a3b8;

/* Nhấn */
--indigo: #4f46e5;
--indigo-hover: #4338ca;
--indigo-soft: #eef2ff;

/* Ngữ nghĩa nghiệp vụ */
--amber: #b45309;  --amber-bg: #fffbeb;  --amber-line: #fde68a;   /* Rủi ro */
--rose: #be123c;   --rose-bg: #fff1f2;   --rose-line: #fecdd3;    /* Vấn đề */
--emerald: #047857; --emerald-bg: #ecfdf5; --emerald-line: #a7f3d0; /* Xong */

/* Hình khối */
--r-sm: 8px; --r-md: 12px; --r-lg: 14px;
--shadow: 0 1px 2px rgba(15, 23, 42, .04);
```

- **Chữ:** Be Vietnam Pro (hỗ trợ tiếng Việt tốt, dáng gần template); heading 600, body 400/500; số liệu dùng `font-variant-numeric: tabular-nums`.
- **Cỡ chữ:** 12 (nhãn nhỏ) · 13 (body) · 14 (body chính) · 16 (tiêu đề thẻ) · 20 (tiêu đề trang).
- **Bố cục:** sidebar 236px cố định; nội dung padding 24px; max-width 1280px; lưới 4/12 cột.
- **Bo góc:** thẻ 12px, chip/pill 999px, nút 8px. Chỉ dùng đúng 2 mức bóng (không bóng cho chip).

## Điều hướng

```
Sidebar (236px, #0f172a)
├─ Scrum Hub
├─ [Dự án] Scrum Daily Hub · Sprint 1 ▾
├─ Daily            ← mặc định
├─ Sprint Board
├─ Rủi ro & Vấn đề
├─ Backlog
├─ Demo & Retro
├─ Báo cáo
├─ (legend) Rủi ro — chưa xảy ra / Vấn đề — đã xảy ra
└─ Phan Gia Bảo · Leader ▾
```

Bỏ khỏi sidebar: Home, Inbox, Dashboard, Timeline, Workload, Files, Team, Settings, Projects, Time Tracking, AI Assistant. Những mục này nếu cần sẽ là cài đặt trong menu tài khoản, không chiếm chỗ trên điều hướng chính.

## Các màn hình

### 1. Daily hôm nay (mặc định)

```
┌ Daily hôm nay ─ Sprint 1 · Thứ Hai 28/12/2026 ───────── [15:00 Bắt đầu] [Chốt ngày] ┐
│ Mục tiêu Sprint 1: …                                        5/5 · 6 cam kết · 2 rủi ro · 2 vấn đề │
│ [ Tất cả | Có Issue | Có Risk ]                                                      │
│ ┌ Thành viên ┬ Đã xong ┬ Cam kết hôm nay ┬ Rủi ro (chưa xảy ra) ┬ Vấn đề (đã xảy ra) ┐ │
│ │ PB Bảo     │ ✓ …     │ ☐ … 16:00       │ ! Thư viện OAuth…    │ —                  │ │
│ │ NC Chương  │ ✓ …     │ ☐ … 17:00       │ —                    │ ! [Tự động] …      │ │
│ │ …          │         │                  │                      │                    │ │
│ └────────────┴─────────┴──────────────────┴──────────────────────┴────────────────────┘ │
│ Bàn sau: OAuth flow (Bảo, Minh) · Migration Postgres (Chương)                    + Thêm  │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

- **Cột:** 5 cột cố định: 188px · 1fr · 1.15fr · 1fr · 1.2fr; cuộn ngang dưới 1100px.
- **Ô Thành viên:** avatar chữ cái, tên, chip vai trò trong sprint (SM/QA/Leader), trạng thái check-in.
- **Đã xong:** dòng gọn có dấu ✓ và mã ticket.
- **Cam kết:** thẻ nhỏ, checkbox hoàn thành, giờ mục tiêu.
- **Rủi ro:** thẻ nền `#fffbeb`, chip mức (Cao/Trung bình), dòng “Phòng ngừa”, nút **Đã xảy ra →**. Khi bấm: thẻ chuyển sang cột Vấn đề với nhãn `Từ rủi ro`, rủi ro biến mất khỏi cột Rủi ro.
- **Vấn đề:** thẻ nền `#fff1f2`, chip mức (BLOCKER/MAJOR/MINOR), chip nguồn (`Tự động` / `Từ rủi ro` / `Ngoài dự kiến`), chip SLA (`Vướng 1h05`, `Đã báo Mentor`), người hỗ trợ.
- **Issue tự động quá hạn:** nhãn `Quá hạn 23/12`, ô nhập **Nguyên nhân gốc** ngay trên thẻ; chưa nhập thì thẻ vẫn là Issue (không thể đổi lại thành Rủi ro).
- **Đồng hồ:** 15:00, Bắt đầu/Tạm dừng, Chốt ngày (Rollover) là nút phụ.
- **Bộ lọc:** 3 chip phân đoạn Tất cả / Có Issue / Có Risk; lọc ẩn cả hàng thành viên không khớp.
- **Parking Lot:** dải chip cuối bảng; 1 dòng, không chiếm card riêng.
- **Vắng/đi muộn:** thay chip check-in bằng trạng thái màu; không tạo thêm cột.

### 2. Sprint Board

- 4 cột: Cần làm · Đang làm · Chờ review · Hoàn tất (giữ đúng Kanban gốc, Việt hóa nhãn).
- Thẻ: mã ticket + điểm (chip), tiêu đề, tiến độ AC (thanh + `AC 2/3`), chân thẻ: avatar người làm + chip PR.
- **PR quá 4h** hiện chip đỏ hồng `PR quá 4h`; Done hiện `Đã merge` xanh.
- Đầu trang chỉ còn: tổng điểm cam kết / đã xong, số ticket còn mở, số PR quá hạn. Không có tab Board/Table.

### 3. Rủi ro & Vấn đề

- 2 tab phân đoạn: **Rủi ro** (đang mở) · **Vấn đề**. Bỏ hẳn khái niệm “chuyển Issue về Risk”.
- Dòng bảng: nội dung · phụ trách · mức · trạng thái/nguồn · thời điểm · hành động.
- Rủi ro: mức xác suất × tác động, nút “Đã xảy ra →”.
- Vấn đề: chip nguồn, chip SLA, người hỗ trợ; viền trái đỏ hồng.
- Không cần biểu đồ hay bộ lọc nâng cao ở bản gọn (chỉ lọc theo tab).

### 4. Backlog & Planning

- Danh sách User Story gọn: mã, tiêu đề, tiến độ AC, điểm, trạng thái. Cảnh báo mềm bằng chip: `Thiếu AC`, `Nên tách nhỏ` (5 điểm).
- Rail phải: thẻ Sprint 1 (Sprint Goal, điểm cam kết / mục tiêu, số ngày còn lại, gợi ý velocity).
- Việc thêm/bớt ticket giữa sprint (khóa phạm vi) là luồng phụ, sẽ làm sau — bản gọn chưa đưa nút “Xin thay đổi” lên.

### 5. Demo & Retro

- Tab **Demo**: checklist ticket Done + trạng thái AC + nút “Tạo ticket từ góp ý” (ghost). (Có trong prototype dạng đơn giản.)
- Tab **Retro**: banner Action Item sprint trước kèm chỉ số; 3 cột Giữ / Bỏ & Sửa / Thử; thẻ có số phiếu.
- Thẻ “Chốt 1 Action Item” ngay dưới bảng: nội dung, người phụ trách (chip), tiêu chí Có/Không, nút chốt.

### 6. Báo cáo (bản gọn)

- 4 thẻ chỉ số: tỷ lệ giữ cam kết ngày, PR review trong 4h, Risk → Issue dự báo, Action Item Retro.
- 2 biểu đồ đơn giản: cam kết theo ngày (cột), nguồn gốc Issue (thanh ngang).
- Chưa làm bộ lọc, export PDF hay so sánh nhiều sprint; chỉ một nút “Xuất Markdown”.

## Trạng thái & tương tác tối thiểu

| Thành phần | Trạng thái |
| --- | --- |
| Nút chính | indigo → hover `#4338ca`; focus ring indigo mờ |
| Chip lọc | viền nhạt → chọn nền indigo nhạt |
| Thẻ Rủi ro | hổ phách; hover hiện rõ “Đã xảy ra →” |
| Thẻ Vấn đề | đỏ hồng; nhấp nháy khi mới chuyển (200ms) |
| Issue chưa có nguyên nhân | chip cảnh báo “Cần bổ sung nguyên nhân” |
| Ô trống | dấu “—” màu mờ; không thêm nút ở bản gọn |
| Toast | góc dưới trái, tự ẩn 2.5s |

Chuyển động: chỉ dùng khi phản hồi thao tác (chuyển Risk → Issue, toast, đồng hồ). Tôn trọng `prefers-reduced-motion`.

## Hoãn lại (làm sau khi UX cơ bản ổn)

- Kéo–thả Kanban, kéo–thả Risk ↔ Issue.
- Bộ lọc nâng cao, tìm kiếm, nhóm, chế độ xem danh sách.
- AI assistant / gợi ý thông minh như template.
- Gantt, Timeline, Calendar view.
- Bảng workload, velocity nhiều sprint, export PDF.
- Luồng xin thay đổi phạm vi sprint, phê duyệt PO nhiều bước.
- Cài đặt dự án, quản lý thành viên, lịch nghỉ lễ (màn cấu hình riêng).
- Responsive chi tiết cho mobile (bản gọn: sidebar thu thành thanh trên, bảng Daily cuộn ngang).

## Điểm cần chốt trước khi code

1. Thứ tự ưu tiên màn hình: Daily → Board → Rủi ro & Vấn đề → Retro → Backlog → Báo cáo (đúng thứ tự prototype). Nếu đồng ý, code theo thứ tự này.
2. Font **Be Vietnam Pro** thay cho Inter (gần giống template, tiếng Việt đẹp hơn). Nếu muốn giữ nguyên Inter thì đổi 1 dòng.
3. Có giữ màn **Báo cáo** trong bản đầu không, hay ẩn vào “Sắp có” để bản gọn còn 5 mục?
