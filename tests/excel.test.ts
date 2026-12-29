import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { importExcelWorkbook } from "@/lib/excel/importer";
import { generateExcelTemplate } from "@/lib/excel/templates";
import { EXCEL_KINDS } from "@/lib/excel/types";
import { createBaseProject, resetDatabase } from "./helpers";

beforeEach(async () => {
  await resetDatabase();
});

async function workbookToBuffer(wb: ExcelJS.Workbook): Promise<Buffer> {
  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab);
}

describe("Excel templates & non-PII bulk import", () => {
  it("generates all 5 templates with dropdowns, HuongDan sheet, and zero email/PII", async () => {
    const { leader, project } = await createBaseProject();

    for (const kind of EXCEL_KINDS) {
      const { buffer, filename } = await generateExcelTemplate(kind, project.id, leader.id);
      expect(filename.endsWith(".xlsx")).toBe(true);
      expect(buffer.length).toBeGreaterThan(500);

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);

      expect(wb.getWorksheet("HuongDan")).toBeTruthy();
      expect(wb.getWorksheet("_DanhMuc")).toBeTruthy();

      // Đảm bảo không rò rỉ email hay thông tin tài khoản vào file mẫu
      wb.worksheets.forEach((ws) => {
        ws.eachRow((row) => {
          row.eachCell((cell) => {
            const val = String(cell.value ?? "");
            expect(val).not.toContain("@test.local");
          });
        });
      });

      // Tự động bỏ qua dòng [MẪU] khi import lại file gốc chưa sửa
      const preview = await importExcelWorkbook({
        kind,
        projectId: project.id,
        actorId: leader.id,
        buffer,
        mode: "preview",
      });
      expect(preview.totalRows).toBe(0);
      expect(preview.skippedExamples).toBeGreaterThanOrEqual(1);
    }
  });

  it("imports backlog tickets with AC, multi-assignees and RBAC (no points column)", async () => {
    const { leader, dev, project, sprint } = await createBaseProject();
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet("Backlog");
    sheet.addRow(["Tiêu đề", "Mô tả", "Loại", "Đưa vào", "Người làm", "Hạn chót", "AC"]);
    sheet.addRow(["[MẪU] Dòng ví dụ", "", "STORY", "BACKLOG", "", "", ""]);
    sheet.addRow(["Thiết kế API giỏ hàng", "CRUD giỏ hàng", "STORY", sprint.name, `${dev.name}; ${leader.name}`, "2026-01-12", "Thêm SP; Xóa SP"]);
    sheet.addRow(["Tối ưu DB index", "", "TASK", "BACKLOG", leader.name, "", "Query < 100ms"]);
    sheet.addRow(["Ticket sai người", "", "STORY", "BACKLOG", "Người Không Tồn Tại", "", ""]);

    const buf = await workbookToBuffer(wb);

    // Developer không được đưa vào Sprint ACTIVE -> 1 lỗi RBAC + 1 lỗi thành viên không tồn tại
    const devPreview = await importExcelWorkbook({
      kind: "backlog",
      projectId: project.id,
      actorId: dev.id,
      buffer: buf,
      mode: "preview",
    });
    expect(devPreview.validCount).toBe(1);
    expect(devPreview.errorCount).toBe(2);

    // Leader: 2 dòng hợp lệ (1 ticket giao 2 người + 1 backlog), 1 lỗi, 1 dòng mẫu bỏ qua
    const leaderCommit = await importExcelWorkbook({
      kind: "backlog",
      projectId: project.id,
      actorId: leader.id,
      buffer: buf,
      mode: "commit",
    });
    expect(leaderCommit.skippedExamples).toBe(1);
    expect(leaderCommit.validCount).toBe(2);
    expect(leaderCommit.errorCount).toBe(1);
    expect(leaderCommit.importedCount).toBe(2);

    const tickets = await prisma.ticket.findMany({
      where: { projectId: project.id },
      include: { acceptanceCriteria: true, assignees: true },
      orderBy: { code: "asc" },
    });
    expect(tickets).toHaveLength(2);
    expect(tickets[0].sprintId).toBe(sprint.id);
    expect(tickets[0].status).toBe("TODO");
    expect(tickets[0].acceptanceCriteria).toHaveLength(2);
    expect(tickets[0].assignees.map((a) => a.userId).sort()).toEqual([dev.id, leader.id].sort());
    expect(tickets[1].sprintId).toBeNull();
    expect(tickets[1].status).toBe("BACKLOG");
  });

  it("imports daily commitments with Sprint Board sync and rejects unknown members", async () => {
    const { leader, dev, project } = await createBaseProject();
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet("Daily");
    sheet.addRow(["Thành viên", "Nội dung", "Mã Ticket", "Đồng bộ Board", "Hạn hoàn thành"]);
    sheet.addRow([dev.name, "Làm form đăng ký", "", "Có", ""]);
    sheet.addRow(["Người Không Tồn Tại", "Việc lỗi", "", "Không", ""]);

    const buf = await workbookToBuffer(wb);
    const result = await importExcelWorkbook({
      kind: "daily",
      projectId: project.id,
      actorId: leader.id,
      buffer: buf,
      mode: "commit",
    });

    expect(result.validCount).toBe(1);
    expect(result.errorCount).toBe(1);
    expect(result.importedCount).toBe(1);

    const commitments = await prisma.dailyCommitment.findMany({ where: { ownerId: dev.id } });
    expect(commitments).toHaveLength(1);
    expect(commitments[0].ticketId).toBeTruthy();
  });

  it("imports both RuiRo & VanDe sheets, Sprints (catching overlaps), and Retro cards", async () => {
    const { leader, dev, project } = await createBaseProject();

    // Risks & Issues
    const riskWb = new ExcelJS.Workbook();
    const rs = riskWb.addWorksheet("RuiRo");
    rs.addRow(["Tiêu đề", "Phòng ngừa", "Phụ trách", "Xác suất", "Ảnh hưởng", "Trigger"]);
    rs.addRow(["Thiếu tài liệu API", "Họp chốt spec sáng mai", dev.name, "Cao", "Trung bình", "Quá 10h chưa có"]);
    const is = riskWb.addWorksheet("VanDe");
    is.addRow(["Tiêu đề", "Người gặp", "Mức độ", "Hỗ trợ", "Nguyên nhân", "Khắc phục"]);
    is.addRow(["Staging bị sập", dev.name, "BLOCKER", leader.name, "Hết RAM", "Restart & tăng RAM"]);

    const riskRes = await importExcelWorkbook({
      kind: "risks",
      projectId: project.id,
      actorId: leader.id,
      buffer: await workbookToBuffer(riskWb),
      mode: "commit",
    });
    expect(riskRes.importedCount).toBe(2);
    expect(await prisma.risk.count({ where: { projectId: project.id } })).toBe(1);
    expect(await prisma.issue.count({ where: { projectId: project.id } })).toBe(1);

    // Sprints (1 valid + 1 overlapping in same file)
    const sprintWb = new ExcelJS.Workbook();
    const ss = sprintWb.addWorksheet("Sprints");
    ss.addRow(["Tên", "Mục tiêu", "Bắt đầu", "Kết thúc"]);
    ss.addRow(["Sprint 2", "Tích hợp thanh toán", "2026-01-19", "2026-01-25"]);
    ss.addRow(["Sprint 3 bị trùng", "Mục tiêu", "2026-01-24", "2026-01-30"]);

    const sprintRes = await importExcelWorkbook({
      kind: "sprints",
      projectId: project.id,
      actorId: leader.id,
      buffer: await workbookToBuffer(sprintWb),
      mode: "commit",
    });
    expect(sprintRes.validCount).toBe(1);
    expect(sprintRes.errorCount).toBe(1);
    expect(sprintRes.importedCount).toBe(1);

    // Retro cards (Vietnamese + English columns)
    const retroWb = new ExcelJS.Workbook();
    const ret = retroWb.addWorksheet("Retro");
    ret.addRow(["Cột", "Nội dung"]);
    ret.addRow(["Giữ", "Team phối hợp review PR rất nhanh"]);
    ret.addRow(["TRY", "Dùng mẫu Excel để chuẩn bị Backlog trước buổi Planning"]);

    const retroRes = await importExcelWorkbook({
      kind: "retro",
      projectId: project.id,
      actorId: dev.id,
      buffer: await workbookToBuffer(retroWb),
      mode: "commit",
    });
    expect(retroRes.importedCount).toBe(2);
    expect(await prisma.retroCard.count()).toBe(2);
  });
});
