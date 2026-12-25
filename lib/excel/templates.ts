import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/domain/errors";
import { getMembership } from "@/lib/domain/rbac";
import { getActiveSprint } from "@/lib/domain/sprints";
import { addDays, currentWorkDate } from "@/lib/working-time";
import { EXCEL_KIND_META, type ExcelKind } from "@/lib/excel/types";

const MAX_VALIDATION_ROW = 200;

function styleHeaderRow(sheet: ExcelJS.Worksheet) {
  const header = sheet.getRow(1);
  header.height = 28;
  header.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF3730A3" },
    };
    cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FF1E1B4B" } },
    };
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}

function styleExampleRow(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.font = { italic: true, color: { argb: "FF64748B" }, size: 10.5 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFF8FAFC" },
    };
    cell.alignment = { vertical: "top", wrapText: true };
  });
}

function addDropdownFromLookup(
  sheet: ExcelJS.Worksheet,
  colLetter: string,
  lookupColLetter: string,
  count: number,
  allowBlank = true,
) {
  if (count <= 0) return;
  const formula = `'_DanhMuc'!$${lookupColLetter}$2:$${lookupColLetter}$${count + 1}`;
  for (let r = 2; r <= MAX_VALIDATION_ROW; r++) {
    sheet.getCell(`${colLetter}${r}`).dataValidation = {
      type: "list",
      allowBlank,
      formulae: [formula],
      showErrorMessage: false,
    };
  }
}

function writeLookupColumn(
  lookup: ExcelJS.Worksheet,
  colIndex: number,
  header: string,
  values: string[],
): number {
  lookup.getCell(1, colIndex).value = header;
  const unique = Array.from(new Set(values.map((v) => v.trim()).filter(Boolean)));
  unique.forEach((value, idx) => {
    lookup.getCell(idx + 2, colIndex).value = value;
  });
  return unique.length;
}

function addInstructionsSheet(
  wb: ExcelJS.Workbook,
  title: string,
  projectName: string,
  notes: string[],
) {
  const sheet = wb.addWorksheet("HuongDan");
  sheet.columns = [
    { header: "Mục", key: "k", width: 24 },
    { header: "Chi tiết hướng dẫn", key: "v", width: 88 },
  ];
  styleHeaderRow(sheet);

  sheet.addRow({ k: "Mẫu nhập liệu", v: title });
  sheet.addRow({ k: "Dự án áp dụng", v: projectName });
  sheet.addRow({
    k: "Bảo mật & Riêng tư",
    v: "Mẫu chỉ dùng tên hiển thị thành viên trong dự án (không chứa email, mật khẩu hay thông tin cá nhân).",
  });
  sheet.addRow({
    k: "Dòng ví dụ [MẪU]",
    v: "Các dòng bắt đầu bằng [MẪU] sẽ tự động được bỏ qua khi tải lên. Anh có thể xóa hoặc ghi tiếp từ dòng dưới.",
  });
  for (let i = 0; i < notes.length; i++) {
    sheet.addRow({ k: `Quy tắc ${i + 1}`, v: notes[i] });
  }
  sheet.eachRow((row, idx) => {
    if (idx > 1) {
      row.alignment = { vertical: "top", wrapText: true };
      row.getCell(1).font = { bold: true };
    }
  });
}

export async function generateExcelTemplate(
  kind: ExcelKind,
  projectId: string,
  actorId: string,
): Promise<{ buffer: Buffer; filename: string }> {
  const membership = await getMembership(actorId, projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      holidays: true,
      members: { include: { user: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
      sprints: { orderBy: { startDate: "asc" } },
    },
  });
  if (!project) throw new DomainError("Không tìm thấy dự án", 404);

  const holidays = new Set(project.holidays.map((h) => h.date));
  const today = currentWorkDate(new Date(), holidays);
  const activeSprint = await getActiveSprint(project.id, today);

  const openTickets = activeSprint
    ? await prisma.ticket.findMany({
        where: {
          projectId: project.id,
          sprintId: activeSprint.id,
          status: { in: ["TODO", "IN_PROGRESS", "IN_REVIEW"] },
        },
        select: { code: true, title: true },
        orderBy: { code: "asc" },
      })
    : [];

  const allMemberNames = project.members.map((m) => m.user.name);
  const dailyMemberNames = project.members
    .filter((m) => m.role !== "PRODUCT_OWNER")
    .map((m) => m.user.name);
  const openSprintNames = project.sprints
    .filter((s) => s.status !== "COMPLETED")
    .map((s) => s.name);
  const ticketCodes = openTickets.map((t) => t.code);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Scrum Daily Hub";
  wb.created = new Date();

  const lookup = wb.addWorksheet("_DanhMuc", { state: "veryHidden" });
  const cMembersAll = writeLookupColumn(lookup, 1, "ThanhVien", allMemberNames);
  const cMembersDaily = writeLookupColumn(lookup, 2, "ThanhVienDaily", dailyMemberNames);
  const cTargets = writeLookupColumn(lookup, 3, "ViTri", ["BACKLOG", ...openSprintNames]);
  const cTicketCodes = writeLookupColumn(lookup, 4, "MaTicket", ticketCodes);
  const cTypes = writeLookupColumn(lookup, 5, "Loai", ["STORY", "TASK", "BUG", "IMPROVEMENT"]);
  const cPoints = writeLookupColumn(lookup, 6, "Diem", ["1", "2", "3", "5", "8"]);
  const cLevels = writeLookupColumn(lookup, 7, "Muc", ["LOW", "MEDIUM", "HIGH"]);
  const cSeverities = writeLookupColumn(lookup, 8, "MucDo", ["MINOR", "MAJOR", "BLOCKER"]);
  const cYesNo = writeLookupColumn(lookup, 9, "CoKhong", ["Có", "Không"]);
  const cRetroCols = writeLookupColumn(lookup, 10, "CotRetro", ["KEEP", "DROP", "TRY"]);

  const sampleMember = dailyMemberNames[0] ?? allMemberNames[0] ?? "";
  const sampleHelper = allMemberNames[1] ?? sampleMember;

  if (kind === "backlog") {
    const sheet = wb.addWorksheet("Backlog");
    sheet.columns = [
      { header: "Tiêu đề (*)", key: "title", width: 38 },
      { header: "Mô tả", key: "description", width: 36 },
      { header: "Loại", key: "type", width: 15 },
      { header: "Điểm (*)", key: "points", width: 12 },
      { header: "Đưa vào", key: "target", width: 22 },
      { header: "Người làm", key: "assignee", width: 22 },
      { header: "Hạn chót (YYYY-MM-DD)", key: "due", width: 22 },
      { header: "Tiêu chí nghiệm thu (AC)", key: "ac", width: 44 },
    ];
    styleHeaderRow(sheet);

    const r1 = sheet.addRow({
      title: "[MẪU] Xây dựng màn hình đăng nhập",
      description: "Cho phép thành viên đăng nhập bằng email và mật khẩu",
      type: "STORY",
      points: 3,
      target: activeSprint?.name ?? "BACKLOG",
      assignee: sampleMember,
      due: addDays(today, 3),
      ac: "Hiển thị lỗi khi sai mật khẩu; Chuyển về /daily sau khi đăng nhập thành công",
    });
    const r2 = sheet.addRow({
      title: "[MẪU] Tối ưu truy vấn báo cáo sprint",
      description: "Giảm thời gian tải trang báo cáo dưới 500ms",
      type: "TASK",
      points: 2,
      target: "BACKLOG",
      assignee: sampleMember,
      due: "",
      ac: "Thời gian phản hồi API < 500ms",
    });
    styleExampleRow(r1);
    styleExampleRow(r2);

    addDropdownFromLookup(sheet, "C", "E", cTypes, true);
    addDropdownFromLookup(sheet, "D", "F", cPoints, false);
    addDropdownFromLookup(sheet, "E", "C", cTargets, true);
    addDropdownFromLookup(sheet, "F", "A", cMembersAll, true);

    addInstructionsSheet(wb, EXCEL_KIND_META.backlog.label, project.name, [
      "Cột bắt buộc: Tiêu đề và Điểm (chỉ nhận 1, 2, 3, 5 hoặc 8).",
      "Ticket 8 điểm chỉ được đưa vào BACKLOG (phải tách nhỏ trước khi đưa vào Sprint).",
      "Đưa vào Sprint đang chạy cần quyền Leader hoặc Product Owner.",
      "Cột Tiêu chí nghiệm thu (AC): nhập nhiều tiêu chí cách nhau bằng xuống dòng (Alt+Enter) hoặc dấu chấm phẩy (;).",
      "Cột Người làm: chọn từ dropdown tên thành viên đã có trong dự án (có thể để trống).",
    ]);
  } else if (kind === "daily") {
    const sheet = wb.addWorksheet("Daily");
    sheet.columns = [
      { header: "Thành viên (*)", key: "member", width: 24 },
      { header: "Nội dung công việc (*)", key: "title", width: 44 },
      { header: "Giờ mục tiêu (HH:mm)", key: "time", width: 20 },
      { header: "Mã Ticket (tuỳ chọn)", key: "ticket", width: 20 },
      { header: "Đồng bộ Sprint Board", key: "sync", width: 22 },
      { header: "Hạn hoàn thành (YYYY-MM-DD)", key: "dueDate", width: 26 },
    ];
    styleHeaderRow(sheet);

    const r1 = sheet.addRow({
      member: sampleMember,
      title: "[MẪU] Hoàn thiện API danh sách đơn hàng + viết unit test",
      time: "16:30",
      ticket: ticketCodes[0] ?? "",
      sync: ticketCodes[0] ? "Không" : "Có",
      dueDate: addDays(today, 2),
    });
    styleExampleRow(r1);

    addDropdownFromLookup(sheet, "A", "B", cMembersDaily, false);
    addDropdownFromLookup(sheet, "D", "D", cTicketCodes, true);
    addDropdownFromLookup(sheet, "E", "I", cYesNo, true);

    addInstructionsSheet(wb, EXCEL_KIND_META.daily.label, project.name, [
      "Cam kết sẽ được thêm vào phiên Daily của ngày làm việc hiện tại. Khi Leader giao cho thành viên khác, việc sẽ ở trạng thái Chờ xác nhận để Dev bấm nhận hoặc báo rủi ro xin thêm hạn.",
      "Thành viên phải chọn đúng tên trong nhóm (không gồm Product Owner). Developer chỉ được nhập cho chính mình.",
      "Cột Hạn hoàn thành (YYYY-MM-DD): để trống nếu xong trong hôm nay, hoặc chọn ngày lớn hơn nếu là việc kéo dài nhiều ngày.",
      "Nếu điền Mã Ticket (vd SDH-01), cam kết sẽ gắn vào ticket đó. Nếu để trống Mã Ticket và chọn Đồng bộ Sprint Board = Có (quyền Leader/PO), hệ thống tự tạo thêm 1 Task trên Sprint Board.",
    ]);
  } else if (kind === "risks") {
    const riskSheet = wb.addWorksheet("RuiRo");
    riskSheet.columns = [
      { header: "Tiêu đề rủi ro (*)", key: "title", width: 38 },
      { header: "Kế hoạch phòng ngừa (*)", key: "mitigation", width: 42 },
      { header: "Người phụ trách", key: "owner", width: 22 },
      { header: "Xác suất", key: "prob", width: 14 },
      { header: "Ảnh hưởng", key: "impact", width: 14 },
      { header: "Điều kiện kích hoạt", key: "trigger", width: 32 },
      { header: "Mã Ticket liên quan", key: "ticket", width: 20 },
    ];
    styleHeaderRow(riskSheet);
    const rr1 = riskSheet.addRow({
      title: "[MẪU] API thanh toán sandbox hay bảo trì cuối tuần",
      mitigation: "Chuẩn bị sẵn mock response để không nghẽn test giao diện",
      owner: sampleMember,
      prob: "MEDIUM",
      impact: "HIGH",
      trigger: "Sandbox trả lỗi 503 liên tục > 15 phút",
      ticket: ticketCodes[0] ?? "",
    });
    styleExampleRow(rr1);
    addDropdownFromLookup(riskSheet, "C", "A", cMembersAll, true);
    addDropdownFromLookup(riskSheet, "D", "G", cLevels, true);
    addDropdownFromLookup(riskSheet, "E", "G", cLevels, true);
    addDropdownFromLookup(riskSheet, "G", "D", cTicketCodes, true);

    const issueSheet = wb.addWorksheet("VanDe");
    issueSheet.columns = [
      { header: "Tiêu đề vấn đề (*)", key: "title", width: 38 },
      { header: "Người gặp vấn đề", key: "owner", width: 22 },
      { header: "Mức độ", key: "severity", width: 14 },
      { header: "Người hỗ trợ", key: "helper", width: 22 },
      { header: "Nguyên nhân gốc", key: "rootCause", width: 34 },
      { header: "Hành động khắc phục", key: "actionPlan", width: 36 },
      { header: "Mã Ticket liên quan", key: "ticket", width: 20 },
    ];
    styleHeaderRow(issueSheet);
    const ir1 = issueSheet.addRow({
      title: "[MẪU] Lỗi CORS khi gọi API từ môi trường preview",
      owner: sampleMember,
      severity: "MAJOR",
      helper: sampleHelper,
      rootCause: "Thiếu domain preview trong danh sách allowed origins",
      actionPlan: "Bổ sung domain vào biến môi trường và redeploy",
      ticket: ticketCodes[0] ?? "",
    });
    styleExampleRow(ir1);
    addDropdownFromLookup(issueSheet, "B", "A", cMembersAll, true);
    addDropdownFromLookup(issueSheet, "C", "H", cSeverities, true);
    addDropdownFromLookup(issueSheet, "D", "A", cMembersAll, true);
    addDropdownFromLookup(issueSheet, "G", "D", cTicketCodes, true);

    addInstructionsSheet(wb, EXCEL_KIND_META.risks.label, project.name, [
      "File gồm 2 sheet: RuiRo (báo sớm cho Tech Lead khi nhận việc) và VanDe (gắn Task liên quan hoặc lỗi phát sinh).",
      "Sheet RuiRo bắt buộc: Tiêu đề rủi ro và Kế hoạch phòng ngừa. Xác suất / Ảnh hưởng nhận LOW, MEDIUM, HIGH.",
      "Sheet VanDe bắt buộc: Tiêu đề vấn đề. Mức độ nhận MINOR, MAJOR hoặc BLOCKER.",
      "Cột Mã Ticket liên quan (tuỳ chọn): chọn mã Task (vd SDH-01) để gắn trực tiếp vào công việc đang làm.",
    ]);
  } else if (kind === "sprints") {
    const sheet = wb.addWorksheet("Sprints");
    sheet.columns = [
      { header: "Tên Sprint (*)", key: "name", width: 24 },
      { header: "Mục tiêu", key: "goal", width: 46 },
      { header: "Ngày bắt đầu (YYYY-MM-DD) (*)", key: "start", width: 28 },
      { header: "Ngày kết thúc (YYYY-MM-DD) (*)", key: "end", width: 28 },
    ];
    styleHeaderRow(sheet);

    const lastSprint = project.sprints[project.sprints.length - 1];
    const nextStart = lastSprint ? addDays(lastSprint.endDate, 1) : today;
    const nextEnd = addDays(nextStart, 6);
    const r1 = sheet.addRow({
      name: `[MẪU] Sprint ${project.sprints.length + 1}`,
      goal: "Hoàn thiện luồng lõi và kiểm thử tích hợp",
      start: nextStart,
      end: nextEnd,
    });
    styleExampleRow(r1);

    addInstructionsSheet(wb, EXCEL_KIND_META.sprints.label, project.name, [
      "Chỉ dùng để tạo lộ trình Sprint (không bao gồm thông tin cá nhân hay tài khoản thành viên).",
      "Yêu cầu quyền Leader, Product Owner hoặc Scrum Master.",
      "Tên Sprint không được trùng nhau; khoảng thời gian giữa các Sprint không được chồng chéo.",
      "Định dạng ngày khuyến nghị: YYYY-MM-DD (ví dụ 2026-12-28).",
    ]);
  } else if (kind === "retro") {
    const sheet = wb.addWorksheet("Retro");
    sheet.columns = [
      { header: "Cột (*)", key: "column", width: 18 },
      { header: "Nội dung ý kiến (*)", key: "text", width: 64 },
    ];
    styleHeaderRow(sheet);

    const r1 = sheet.addRow({
      column: "KEEP",
      text: "[MẪU] Buổi Daily đúng giờ và chốt việc rõ ràng trong 15 phút",
    });
    const r2 = sheet.addRow({
      column: "TRY",
      text: "[MẪU] Tạo sẵn checklist review PR trước khi gửi reviewer",
    });
    styleExampleRow(r1);
    styleExampleRow(r2);
    addDropdownFromLookup(sheet, "A", "J", cRetroCols, false);

    addInstructionsSheet(wb, EXCEL_KIND_META.retro.label, project.name, [
      "Cột nhận: KEEP (hoặc Giữ), DROP (hoặc Bỏ & sửa), TRY (hoặc Thử).",
      "Các thẻ sẽ được thêm vào phiên Retro của Sprint đang chạy dưới tên người thực hiện upload.",
    ]);
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    filename: EXCEL_KIND_META[kind].filename,
  };
}
