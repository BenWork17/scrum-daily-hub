# Phân tích template Figma — AI Project Management Views UI Kit

- **File:** [AI Project Management Views UI Kit – Kanban, Gantt & Calendar](https://www.figma.com/design/rM1Iyl2FEAV70dRIPBcT20/AI-Project-Management-Views-UI-Kit--Kanban--Gantt---Calendar--Community-)
- **File key:** `rM1Iyl2FEAV70dRIPBcT20` · **Fetched:** 24/12/2026 qua Figma REST API
- **Preview đã render:** `design/figma/frame-1-1184.png` (AI Kanban), `frame-1-1183.png` (Kanban gốc), `frame-1-1930.png` (AI Gantt), `frame-1-3205.png` (AI Calendar)
- **Token:** lưu ngoài repo tại `%USERPROFILE%\.figma\token` (không commit).

## Cấu trúc file

| Trang | Nội dung |
| --- | --- |
| Cover Page | Ảnh bìa |
| AI Project Management Views – Kanban, Gantt, Calendar | 3 section, mỗi section gồm bản thường + bản “AI-Powered”: Kanban (`1:1184` / `1:1183`), Gantt (`1:1930` / `1:1929`), Calendar (`1:3205` / `1:3204`) |
| Full Version | Ảnh giới thiệu bản trả phí (không dùng) |
| Thank you Note | Lời cảm ơn |

Các frame là HTML được chuyển thành vector (`Html → Body`), **chữ đã bị outline** nên API không trả về `fontFamily`. Typography dưới đây suy ra từ ảnh render: sans-serif kiểu Inter, tiêu đề 600, body 400/500.

## Token trích xuất từ frame Kanban gốc (`1:1183`)

**Màu (đếm theo số lần dùng):**

| Vai trò | Màu | Ghi chú |
| --- | --- | --- |
| Nền chính | `#f8fafc` | slate-50 |
| Mặt thẻ | `#ffffff` | |
| Sidebar | `#0f172a` | slate-900, rộng **256px** |
| Chữ chính | `#0f172a` | |
| Chữ phụ | `#64748b` | |
| Chữ mờ | `#94a3b8` | |
| Viền / đường chia | `#e2e8f0`, `#f1f5f9` | |
| Nhấn chính | `#4f46e5` / `#6366f1` | indigo-600/500 |
| Nhấn nhạt | `#eef2ff` | |
| Thành công | `#10b981` / `#059669` | emerald |
| Cảnh báo (rủi ro) | `#f59e0b`, nền `#fffbeb` | amber |
| Nguy hiểm (vấn đề) | `#f43f5e` / `#e11d48`, nền `#fff1f2` | rose |

Bảng màu trùng khớp Tailwind (slate + indigo + emerald/amber/rose) — dùng lại làm nền design system.

**Bố cục & hình khối:**

- Sidebar 256px · top bar 64px · lề nội dung 24px · khoảng cách section 24px
- Cột Kanban 304px · thẻ 296px · gap 12px giữa thẻ, 24px giữa cột · thẻ cao 118–157px
- Bo góc: thẻ 12px, badge 4px, pill 9999px, button 8px
- Badge dạng pill nhỏ 19px cao, chữ ~11–12px
- 6 thẻ KPI đầu trang (Tasks, Completed, In Progress, Overdue, Team Workload, Velocity)
- Thẻ “Task Card”: tiêu đề → mô tả → hàng badge ưu tiên + avatar/ngày

## Giữ lại khi làm bản gọn

- Sidebar tối để tách khu vực điều hướng khỏi nội dung.
- Nền sáng `#f8fafc`, thẻ trắng viền mảnh, bo 12px, bóng rất nhẹ.
- Accent indigo cho hành động chính và trạng thái đang chọn.
- Bảng màu semantic rõ: xanh lá = xong, hổ phách = rủi ro/chờ, đỏ hồng = vấn đề/quá hạn.
- Bố cục Kanban 4 cột và thẻ ticket có badge + avatar + tiến độ.
- Thanh thống kê đầu trang (rút gọn từ 6 thẻ KPI thành 1 dải chip).

## Cắt bỏ để “gọn và dễ dùng nhất”

| Trong template | Xử lý |
| --- | --- |
| Ảnh bìa, trang thank-you, quảng cáo bản Pro | Bỏ |
| AI Assistant panel bên phải | Bỏ — không cần cho MVP, thêm sau |
| AI Quick Actions nổi (Prioritize, Generate Report, Breakdown Task…) | Bỏ |
| AI Suggestions, Workload Balance | Bỏ |
| Tìm kiếm toàn cục, Product switcher, Team/Projects/Portfolios | Bỏ — chỉ còn 1 dự án + bộ chọn sprint |
| Gantt / Timeline / Calendar view switcher | Bỏ khỏi bản gọn (spec MVP không cần) |
| 6 thẻ KPI + biểu đồ Velocity ngay trên Kanban | Gộp còn 1 dải chip trạng thái |
| Tab Board / Table / All Tasks | Chỉ giữ Kanban (bảng danh sách nằm ở màn Backlog/Rủi ro–Vấn đề) |
| Nhãn ưu tiên 3 mức High/Medium/Low | Dùng đúng mô hình: Risk (xác suất/tác động) và Issue (MINOR/MAJOR/BLOCKER) |
| Avatar ảnh thật | Avatar chữ cái (không cần ảnh) |
| Nút “+ Add task” ở mọi cột | Thu gọn thành 1 liên kết mờ ở cuối cột |

## Điểm cần thay cho đúng nghiệp vụ Scrum Daily

Template là UI kit chung (task, backlog, AI). Sản phẩm của nhóm cần điểm nhấn riêng:

1. **Bảng Daily 5 cột** (Thành viên · Đã xong · Cam kết hôm nay · Rủi ro chưa xảy ra · Vấn đề đã xảy ra) là màn hình trung tâm, thay vì Kanban.
2. Cột **Rủi ro** (hổ phách) và **Vấn đề** (đỏ hồng) luôn tách bạch bằng màu + nhãn, có nút “Đã xảy ra →”.
3. Nhãn nguồn gốc Issue: `Tự động` (quá hạn), `Từ rủi ro`, `Ngoài dự kiến`.
4. Nhấn mạnh đồng hồ 15 phút và Parking Lot trong buổi Daily.

Chi tiết bản thiết kế đơn giản hóa: [`../simplified-ui.md`](../simplified-ui.md) · Bản xem thử: [`../prototype/index.html`](../prototype/index.html)
