# Thử nghiệm `agent-skill-baohoanhao` trong Antigravity 2.0 (workspace `scrum-daily-hub`)

## Vị trí đã cài (workspace-scoped, không đụng source dự án)

```text
E:\2026\kaopiz\scrum\.agents\plugins\agent-skill-baohoanhao\
├── plugin.json      # manifest từ BenWork17/agent-skill-baohoanhao (v0.6.21, name "agent-skills")
├── skills\          # 26 SKILL.md
├── agents\          # 5 persona (code-reviewer, test-engineer, security-auditor,
│                    #             web-performance-auditor, accessibility-auditor)
└── references\      # 7 checklist dùng chung
```

- Antigravity 2.0 tự discover workspace customizations dưới `.agents/` khi mở đúng workspace `E:\2026\kaopiz\scrum`.
- Không sửa `app/`, `components/`, `lib/`, `prisma/`, `tests/`, `scripts/`, `.env*` hay bất kỳ file nguồn nào của project.

## Cách kiểm tra trong Antigravity 2.0

1. Mở workspace `E:\2026\kaopiz\scrum` trong Antigravity 2.0 (nếu session đang mở sẵn từ trước khi cài thì reload/mở lại).
2. Kiểm tra plugin/skill đã được nạp:
   - Manifest name: `agent-skills` → namespace `/agent-skills:<skill>`
   - Gõ thử `/agent-skills:` để xem danh sách 26 skill.
3. Có thể gọi tường minh khi cần chắc chắn: `/agent-skills:test-driven-development`, `/agent-skills:code-review-and-quality`, `/agent-skills:security-and-hardening`...
4. Không dán `using-agent-skills` vào `AGENTS.md`/`GEMINI.md` vì Antigravity 2.0 đã có native router theo `description`.

## Prompt smoke test gợi ý cho repo `scrum` (Next.js + TypeScript + Vitest + Prisma)

| # | Prompt thử | Kỳ vọng |
|---|---|---|
| 1 | `Tôi muốn thêm tính năng lọc standup theo sprint; hãy viết spec rõ ràng trước khi sửa code.` | `spec-driven-development` |
| 2 | `Đọc requirements_spec.md, chia tính năng daily standup export CSV thành các task nhỏ có tiêu chí nghiệm thu.` | `planning-and-task-breakdown` |
| 3 | `Viết test Vitest cho logic trong lib/ trước khi sửa; đảm bảo test fail trước rồi mới fix.` | `test-driven-development` |
| 4 | `Review diff hiện tại trong app/ và components/ trước khi tôi merge.` | `code-review-and-quality` |
| 5 | `Rà soát bảo mật các API route và truy vấn Prisma xem có lỗ hổng injection/auth hay không.` | `security-and-hardening` |
| 6 | `Test Vitest đang fail ở tests/ — tìm nguyên nhân theo hướng reproduce → fix → regression test.` | `debugging-and-error-recovery` |
| 7 | `Trang dashboard đang tải chậm; đo Core Web Vitals và tối ưu Next.js.` | `performance-optimization` + có thể dùng `browser-testing-with-devtools` nếu chạy dev server |
| 8 | `Rà accessibility WCAG cho các component form trong components/.` | `accessibility-engineering` |
| 9 | `Đơn giản hoá hàm đang rối trong lib/ mà không đổi hành vi.` | `code-simplification` |
| 10 | `Hôm nay có bao nhiêu sprint?` (negative test) | Không kích hoạt workflow nặng nào |

## Lệnh kiểm chứng nhanh

```powershell
agy plugin validate E:\2026\kaopiz\scrum\.agents\plugins\agent-skill-baohoanhao --json
```
