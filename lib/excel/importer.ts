import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { createCommitment } from "@/lib/domain/commitments";
import { DomainError } from "@/lib/domain/errors";
import { createUnplannedIssue } from "@/lib/domain/issues";
import { canManageDaily, canManageSprintScope, getMembership } from "@/lib/domain/rbac";
import { addRetroCard } from "@/lib/domain/retro";
import { createRisk } from "@/lib/domain/risks";
import { createSprint, getActiveSprint } from "@/lib/domain/sprints";
import { createTicket } from "@/lib/domain/tickets";
import { currentWorkDate, formatDate, pad2, parseDate } from "@/lib/working-time";
import {
  MAX_ROWS_PER_SHEET,
  type ExcelImportResult,
  type ExcelKind,
  type ExcelPreviewRow,
} from "@/lib/excel/types";

const VALID_POINTS = new Set([1, 2, 3, 5, 8]);
const VALID_TYPES = new Set(["STORY", "TASK", "BUG", "IMPROVEMENT"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DMY_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

function isExampleValue(text: string): boolean {
  return /^\[\s*mẫu\s*\]/i.test(text.trim());
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function cellToString(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val.trim();
  if (typeof val === "number" || typeof val === "boolean") return String(val).trim();
  if (val instanceof Date) {
    return `${val.getUTCFullYear()}-${pad2(val.getUTCMonth() + 1)}-${pad2(val.getUTCDate())}`;
  }
  if (typeof val === "object") {
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text ?? "").join("").trim();
    }
    if ("text" in val && typeof val.text === "string") {
      return val.text.trim();
    }
    if ("result" in val && val.result !== undefined && val.result !== null) {
      if (val.result instanceof Date) {
        return `${val.result.getUTCFullYear()}-${pad2(val.result.getUTCMonth() + 1)}-${pad2(val.result.getUTCDate())}`;
      }
      return String(val.result).trim();
    }
  }
  return String(val).trim();
}

function parseDateCell(cell: ExcelJS.Cell): { value: string | null; error?: string } {
  const raw = cell.value;
  if (raw === null || raw === undefined || raw === "") return { value: null };
  if (raw instanceof Date) {
    const formatted = `${raw.getUTCFullYear()}-${pad2(raw.getUTCMonth() + 1)}-${pad2(raw.getUTCDate())}`;
    return { value: formatted };
  }
  const text = cellToString(cell);
  if (!text) return { value: null };
  if (DATE_RE.test(text) && formatDate(parseDate(text)) === text) {
    return { value: text };
  }
  const dmy = DMY_RE.exec(text);
  if (dmy) {
    const candidate = `${dmy[3]}-${pad2(Number(dmy[2]))}-${pad2(Number(dmy[1]))}`;
    if (formatDate(parseDate(candidate)) === candidate) return { value: candidate };
  }
  return { value: null, error: `Ngày "${text}" không hợp lệ (dùng YYYY-MM-DD)` };
}

function parseTimeCell(cell: ExcelJS.Cell): { value: string | null; error?: string } {
  const raw = cell.value;
  if (raw === null || raw === undefined || raw === "") return { value: null };
  if (raw instanceof Date) {
    return { value: `${pad2(raw.getUTCHours())}:${pad2(raw.getUTCMinutes())}` };
  }
  if (typeof raw === "number" && raw >= 0 && raw < 1) {
    const totalMinutes = Math.round(raw * 24 * 60);
    const h = Math.floor(totalMinutes / 60) % 24;
    const m = totalMinutes % 60;
    return { value: `${pad2(h)}:${pad2(m)}` };
  }
  const text = cellToString(cell);
  if (!text) return { value: null };
  const match = TIME_RE.exec(text);
  if (!match) return { value: null, error: `Giờ mục tiêu "${text}" không hợp lệ (HH:mm)` };
  return { value: `${pad2(Number(match[1]))}:${match[2]}` };
}

function parseYesNo(text: string): boolean {
  const k = normalizeKey(text);
  return k === "có" || k === "co" || k === "yes" || k === "true" || k === "1" || k === "x";
}

function parseLevel(text: string): "LOW" | "MEDIUM" | "HIGH" | null {
  const k = normalizeKey(text);
  if (!k) return "MEDIUM";
  if (k === "low" || k === "thấp" || k === "thap") return "LOW";
  if (k === "medium" || k === "trung bình" || k === "trung binh" || k === "tb") return "MEDIUM";
  if (k === "high" || k === "cao") return "HIGH";
  return null;
}

function parseSeverity(text: string): "MINOR" | "MAJOR" | "BLOCKER" | null {
  const k = normalizeKey(text);
  if (!k) return "MAJOR";
  if (k === "minor" || k === "nhỏ" || k === "nho" || k === "thấp") return "MINOR";
  if (k === "major" || k === "vừa" || k === "trung bình" || k === "cao") return "MAJOR";
  if (k === "blocker" || k === "nghiêm trọng" || k === "nghiem trong" || k === "chặn") return "BLOCKER";
  return null;
}

function parseRetroColumn(text: string): "KEEP" | "DROP" | "TRY" | null {
  const k = normalizeKey(text);
  if (k === "keep" || k === "giữ" || k === "giu") return "KEEP";
  if (k === "drop" || k === "bỏ" || k === "bo" || k === "bỏ & sửa" || k === "bo & sua" || k === "sửa") {
    return "DROP";
  }
  if (k === "try" || k === "thử" || k === "thu") return "TRY";
  return null;
}

function parseTicketType(text: string): string | null {
  const k = normalizeKey(text);
  if (!k) return "STORY";
  const upper = k.toUpperCase();
  if (VALID_TYPES.has(upper)) return upper;
  if (k === "user story") return "STORY";
  if (k === "cải tiến" || k === "cai tien") return "IMPROVEMENT";
  return null;
}

function splitAcceptanceCriteria(text: string): string[] {
  if (!text.trim()) return [];
  return text
    .split(/\r?\n|;|\|/)
    .map((line) => line.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
}

function findSheet(wb: ExcelJS.Workbook, names: string[]): ExcelJS.Worksheet | undefined {
  for (const name of names) {
    const exact = wb.getWorksheet(name);
    if (exact) return exact;
    const lower = name.toLowerCase();
    const ci = wb.worksheets.find((s) => s.name.trim().toLowerCase() === lower);
    if (ci) return ci;
  }
  return wb.worksheets.find((s) => !s.name.startsWith("_") && s.name.toLowerCase() !== "huongdan");
}

function isRowEmpty(row: ExcelJS.Row, colCount: number): boolean {
  for (let c = 1; c <= colCount; c++) {
    if (cellToString(row.getCell(c))) return false;
  }
  return true;
}

export async function importExcelWorkbook(input: {
  kind: ExcelKind;
  projectId: string;
  actorId: string;
  buffer: Buffer | ArrayBuffer;
  mode: "preview" | "commit";
}): Promise<ExcelImportResult> {
  const membership = await getMembership(input.actorId, input.projectId);
  if (!membership) throw new DomainError("Bạn không phải thành viên dự án", 403);

  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    include: {
      holidays: true,
      members: { include: { user: true } },
      sprints: { orderBy: { startDate: "asc" } },
    },
  });
  if (!project) throw new DomainError("Không tìm thấy dự án", 404);

  const wb = new ExcelJS.Workbook();
  try {
    const nodeBuf = Buffer.isBuffer(input.buffer) ? input.buffer : Buffer.from(input.buffer);
    await wb.xlsx.load(nodeBuf as unknown as Parameters<typeof wb.xlsx.load>[0]);
  } catch {
    throw new DomainError("Không đọc được file Excel. Vui lòng dùng đúng định dạng .xlsx từ file mẫu.", 400);
  }

  const holidays = new Set(project.holidays.map((h) => h.date));
  const today = currentWorkDate(new Date(), holidays);
  const activeSprint = await getActiveSprint(project.id, today);

  const memberByName = new Map(project.members.map((m) => [normalizeKey(m.user.name), m]));
  const sprintByName = new Map(project.sprints.map((s) => [normalizeKey(s.name), s]));

  const canScope = await canManageSprintScope(input.actorId, project.id);
  const canDaily = activeSprint ? await canManageDaily(input.actorId, project.id, activeSprint.id) : false;

  const rows: ExcelPreviewRow[] = [];
  let skippedExamples = 0;
  let importedCount = 0;

  // ---------- 1. BACKLOG & SPRINT TICKETS ----------
  if (input.kind === "backlog") {
    const sheet = findSheet(wb, ["Backlog", "Tickets"]);
    if (!sheet) throw new DomainError("Không tìm thấy sheet Backlog trong file Excel", 400);

    type PreparedTicket = {
      rowNumber: number;
      title: string;
      description: string | null;
      type: string;
      points: number;
      sprintId: string | null;
      sprintLabel: string;
      assigneeId: string | null;
      targetDueDate: string | null;
      acceptanceCriteria: string[];
    };
    const validItems: PreparedTicket[] = [];
    const maxRow = Math.min(sheet.rowCount, MAX_ROWS_PER_SHEET + 1);

    for (let r = 2; r <= maxRow; r++) {
      const row = sheet.getRow(r);
      if (isRowEmpty(row, 8)) continue;

      const title = cellToString(row.getCell(1));
      if (isExampleValue(title)) {
        skippedExamples++;
        continue;
      }
      const description = cellToString(row.getCell(2)) || null;
      const typeRaw = cellToString(row.getCell(3));
      const pointsRaw = cellToString(row.getCell(4));
      const targetRaw = cellToString(row.getCell(5));
      const assigneeRaw = cellToString(row.getCell(6));
      const dueParsed = parseDateCell(row.getCell(7));
      const acRaw = cellToString(row.getCell(8));

      const errors: string[] = [];
      if (!title) errors.push("Thiếu Tiêu đề");
      if (title.length > 200) errors.push("Tiêu đề tối đa 200 ký tự");

      const type = parseTicketType(typeRaw);
      if (!type) errors.push(`Loại "${typeRaw}" không hợp lệ (STORY/TASK/BUG/IMPROVEMENT)`);

      const points = pointsRaw ? Number(pointsRaw) : 2;
      if (!Number.isInteger(points) || !VALID_POINTS.has(points)) {
        errors.push(`Điểm "${pointsRaw}" phải là 1, 2, 3, 5 hoặc 8`);
      }

      let sprintId: string | null = null;
      let sprintLabel = "Backlog";
      const targetKey = normalizeKey(targetRaw);
      if (targetKey && targetKey !== "backlog") {
        if (targetKey === "sprint_hien_tai" || targetKey === "sprint hiện tại") {
          if (!activeSprint) errors.push("Dự án chưa có sprint đang chạy");
          else {
            sprintId = activeSprint.id;
            sprintLabel = activeSprint.name;
          }
        } else {
          const matched = sprintByName.get(targetKey);
          if (!matched) {
            errors.push(`Không tìm thấy Sprint "${targetRaw}"`);
          } else if (matched.status === "COMPLETED") {
            errors.push(`Sprint "${matched.name}" đã kết thúc`);
          } else {
            if (matched.status === "ACTIVE" && !canScope) {
              errors.push("Chỉ Leader hoặc Product Owner được đưa ticket vào sprint đang chạy");
            }
            sprintId = matched.id;
            sprintLabel = matched.name;
          }
        }
      }

      if (sprintId && points === 8) {
        errors.push("Ticket 8 điểm phải tách nhỏ trước khi đưa vào Sprint (hãy đặt Đưa vào = BACKLOG)");
      }

      let assigneeId: string | null = null;
      if (assigneeRaw) {
        const matchedMember = memberByName.get(normalizeKey(assigneeRaw));
        if (!matchedMember) {
          errors.push(`Không tìm thấy thành viên "${assigneeRaw}" trong dự án`);
        } else {
          assigneeId = matchedMember.userId;
        }
      }

      if (dueParsed.error) errors.push(dueParsed.error);
      const acList = splitAcceptanceCriteria(acRaw);

      if (errors.length > 0) {
        rows.push({
          sheet: sheet.name,
          rowNumber: r,
          status: "error",
          summary: title || "(Chưa có tiêu đề)",
          error: errors.join("; "),
        });
      } else {
        rows.push({
          sheet: sheet.name,
          rowNumber: r,
          status: "valid",
          summary: `${title} (${type} · ${points}đ → ${sprintLabel})`,
          detail: acList.length > 0 ? `${acList.length} tiêu chí AC` : undefined,
        });
        validItems.push({
          rowNumber: r,
          title,
          description,
          type: type!,
          points,
          sprintId,
          sprintLabel,
          assigneeId,
          targetDueDate: dueParsed.value,
          acceptanceCriteria: acList,
        });
      }
    }

    if (input.mode === "commit") {
      for (const item of validItems) {
        await createTicket({
          projectId: project.id,
          actorId: input.actorId,
          title: item.title,
          description: item.description,
          type: item.type,
          points: item.points,
          sprintId: item.sprintId,
          assigneeId: item.assigneeId,
          targetDueDate: item.targetDueDate,
          acceptanceCriteria: item.acceptanceCriteria,
        });
        importedCount++;
      }
    }
  }

  // ---------- 2. DAILY COMMITMENTS ----------
  else if (input.kind === "daily") {
    if (!activeSprint) throw new DomainError("Dự án chưa có sprint đang chạy để nhập Daily", 400);
    const sheet = findSheet(wb, ["Daily"]);
    if (!sheet) throw new DomainError("Không tìm thấy sheet Daily trong file Excel", 400);

    const projectTickets = await prisma.ticket.findMany({
      where: { projectId: project.id },
      select: { id: true, code: true },
    });
    const ticketByCode = new Map(projectTickets.map((t) => [t.code.toUpperCase(), t.id]));

    type PreparedCommitment = {
      ownerId: string;
      ownerName: string;
      title: string;
      dueDate: string | null;
      targetTime: string | null;
      ticketId: string | null;
      createBoardTask: boolean;
    };
    const validItems: PreparedCommitment[] = [];
    const maxRow = Math.min(sheet.rowCount, MAX_ROWS_PER_SHEET + 1);

    for (let r = 2; r <= maxRow; r++) {
      const row = sheet.getRow(r);
      if (isRowEmpty(row, 6)) continue;

      const memberRaw = cellToString(row.getCell(1));
      const title = cellToString(row.getCell(2));
      if (isExampleValue(title) || isExampleValue(memberRaw)) {
        skippedExamples++;
        continue;
      }

      const timeParsed = parseTimeCell(row.getCell(3));
      const ticketCodeRaw = cellToString(row.getCell(4)).toUpperCase();
      const syncBoard = parseYesNo(cellToString(row.getCell(5)));
      const dueParsed = parseDateCell(row.getCell(6));

      const errors: string[] = [];
      if (!title) errors.push("Thiếu Nội dung công việc");
      if (title.length > 200) errors.push("Nội dung công việc tối đa 200 ký tự");

      let ownerId = input.actorId;
      let ownerName = project.members.find((m) => m.userId === input.actorId)?.user.name ?? "";
      if (memberRaw) {
        const matched = memberByName.get(normalizeKey(memberRaw));
        if (!matched) {
          errors.push(`Không tìm thấy thành viên "${memberRaw}" trong dự án`);
        } else if (matched.role === "PRODUCT_OWNER") {
          errors.push("Product Owner không có dòng Daily");
        } else {
          ownerId = matched.userId;
          ownerName = matched.user.name;
        }
      } else if (membership.role === "PRODUCT_OWNER") {
        errors.push("Cần chọn tên Thành viên nhận việc");
      }

      if (ownerId !== input.actorId && !canDaily) {
        errors.push("Chỉ Leader, PO hoặc Scrum Master được giao việc cho người khác");
      }
      if (timeParsed.error) errors.push(timeParsed.error);
      if (dueParsed.error) errors.push(dueParsed.error);
      if (dueParsed.value && dueParsed.value < today) {
        errors.push("Hạn hoàn thành không được trước ngày hôm nay");
      }

      let ticketId: string | null = null;
      if (ticketCodeRaw) {
        const foundId = ticketByCode.get(ticketCodeRaw);
        if (!foundId) errors.push(`Không tìm thấy mã Ticket "${ticketCodeRaw}"`);
        else ticketId = foundId;
      }

      const createBoardTask = !ticketId && syncBoard;
      if (createBoardTask && !canScope) {
        errors.push("Chỉ Leader hoặc Product Owner được bật Đồng bộ Sprint Board");
      }

      if (errors.length > 0) {
        rows.push({
          sheet: sheet.name,
          rowNumber: r,
          status: "error",
          summary: `${memberRaw || ownerName}: ${title || "(Trống)"}`,
          error: errors.join("; "),
        });
      } else {
        rows.push({
          sheet: sheet.name,
          rowNumber: r,
          status: "valid",
          summary: `${ownerName} — ${title}`,
          detail: [
            dueParsed.value && dueParsed.value > today ? `Hạn ${dueParsed.value}` : null,
            timeParsed.value ? `Mục tiêu ${timeParsed.value}` : null,
            ticketCodeRaw ? `Gắn ${ticketCodeRaw}` : null,
            createBoardTask ? "+ Tạo Task Board" : null,
          ]
            .filter(Boolean)
            .join(" · ") || undefined,
        });
        validItems.push({
          ownerId,
          ownerName,
          title,
          dueDate: dueParsed.value,
          targetTime: timeParsed.value,
          ticketId,
          createBoardTask,
        });
      }
    }

    if (input.mode === "commit") {
      for (const item of validItems) {
        await createCommitment({
          projectId: project.id,
          actorId: input.actorId,
          ownerId: item.ownerId,
          title: item.title,
          dueDate: item.dueDate,
          targetTime: item.targetTime,
          ticketId: item.ticketId,
          createBoardTask: item.createBoardTask,
        });
        importedCount++;
      }
    }
  }

  // ---------- 3. RISKS & ISSUES (2 SHEETS) ----------
  else if (input.kind === "risks") {
    if (!activeSprint) throw new DomainError("Dự án chưa có sprint đang chạy", 400);

    const riskSheet = wb.worksheets.find((s) => normalizeKey(s.name) === "ruiro");
    const issueSheet = wb.worksheets.find((s) => normalizeKey(s.name) === "vande");
    if (!riskSheet && !issueSheet) {
      throw new DomainError("File cần có ít nhất 1 sheet tên RuiRo hoặc VanDe", 400);
    }

    const projectTickets = await prisma.ticket.findMany({
      where: { projectId: project.id },
      select: { id: true, code: true },
    });
    const ticketByCode = new Map(projectTickets.map((t) => [t.code.toUpperCase(), t.id]));

    type PreparedRisk = {
      title: string;
      mitigationPlan: string;
      ownerId: string;
      ticketId: string | null;
      probability: string;
      impact: string;
      triggerCondition: string | null;
    };
    type PreparedIssue = {
      title: string;
      ownerId: string;
      ticketId: string | null;
      severity: string;
      helperId: string | null;
      rootCause: string | null;
      actionPlan: string | null;
    };

    const validRisks: PreparedRisk[] = [];
    const validIssues: PreparedIssue[] = [];

    if (riskSheet) {
      const maxRow = Math.min(riskSheet.rowCount, MAX_ROWS_PER_SHEET + 1);
      for (let r = 2; r <= maxRow; r++) {
        const row = riskSheet.getRow(r);
        if (isRowEmpty(row, 7)) continue;

        const title = cellToString(row.getCell(1));
        if (isExampleValue(title)) {
          skippedExamples++;
          continue;
        }
        const mitigation = cellToString(row.getCell(2));
        const ownerRaw = cellToString(row.getCell(3));
        const probRaw = cellToString(row.getCell(4));
        const impactRaw = cellToString(row.getCell(5));
        const trigger = cellToString(row.getCell(6)) || null;
        const ticketCodeRaw = cellToString(row.getCell(7)).toUpperCase();

        const errors: string[] = [];
        if (!title) errors.push("Thiếu Tiêu đề rủi ro");
        if (!mitigation) errors.push("Thiếu Kế hoạch phòng ngừa");

        let ownerId = input.actorId;
        if (ownerRaw) {
          const matched = memberByName.get(normalizeKey(ownerRaw));
          if (!matched) errors.push(`Không tìm thấy thành viên "${ownerRaw}"`);
          else ownerId = matched.userId;
        }

        const prob = parseLevel(probRaw);
        if (!prob) errors.push(`Xác suất "${probRaw}" không hợp lệ (LOW/MEDIUM/HIGH)`);
        const impact = parseLevel(impactRaw);
        if (!impact) errors.push(`Ảnh hưởng "${impactRaw}" không hợp lệ (LOW/MEDIUM/HIGH)`);

        let ticketId: string | null = null;
        if (ticketCodeRaw) {
          const found = ticketByCode.get(ticketCodeRaw);
          if (!found) errors.push(`Không tìm thấy mã Ticket "${ticketCodeRaw}"`);
          else ticketId = found;
        }

        if (errors.length > 0) {
          rows.push({
            sheet: riskSheet.name,
            rowNumber: r,
            status: "error",
            summary: title || "(Chưa có tiêu đề rủi ro)",
            error: errors.join("; "),
          });
        } else {
          rows.push({
            sheet: riskSheet.name,
            rowNumber: r,
            status: "valid",
            summary: `[Rủi ro${ticketCodeRaw ? ` · ${ticketCodeRaw}` : ""}] ${title}`,
            detail: `${prob}/${impact} · Phòng ngừa: ${mitigation.slice(0, 60)}`,
          });
          validRisks.push({
            title,
            mitigationPlan: mitigation,
            ownerId,
            ticketId,
            probability: prob!,
            impact: impact!,
            triggerCondition: trigger,
          });
        }
      }
    }

    if (issueSheet) {
      const maxRow = Math.min(issueSheet.rowCount, MAX_ROWS_PER_SHEET + 1);
      for (let r = 2; r <= maxRow; r++) {
        const row = issueSheet.getRow(r);
        if (isRowEmpty(row, 7)) continue;

        const title = cellToString(row.getCell(1));
        if (isExampleValue(title)) {
          skippedExamples++;
          continue;
        }
        const ownerRaw = cellToString(row.getCell(2));
        const sevRaw = cellToString(row.getCell(3));
        const helperRaw = cellToString(row.getCell(4));
        const rootCause = cellToString(row.getCell(5)) || null;
        const actionPlan = cellToString(row.getCell(6)) || null;
        const ticketCodeRaw = cellToString(row.getCell(7)).toUpperCase();

        const errors: string[] = [];
        if (!title) errors.push("Thiếu Tiêu đề vấn đề");

        let ownerId = input.actorId;
        if (ownerRaw) {
          const matched = memberByName.get(normalizeKey(ownerRaw));
          if (!matched) errors.push(`Không tìm thấy người gặp vấn đề "${ownerRaw}"`);
          else ownerId = matched.userId;
        }

        const severity = parseSeverity(sevRaw);
        if (!severity) errors.push(`Mức độ "${sevRaw}" không hợp lệ (MINOR/MAJOR/BLOCKER)`);

        let helperId: string | null = null;
        if (helperRaw) {
          const matched = memberByName.get(normalizeKey(helperRaw));
          if (!matched) errors.push(`Không tìm thấy người hỗ trợ "${helperRaw}"`);
          else helperId = matched.userId;
        }

        let ticketId: string | null = null;
        if (ticketCodeRaw) {
          const found = ticketByCode.get(ticketCodeRaw);
          if (!found) errors.push(`Không tìm thấy mã Ticket "${ticketCodeRaw}"`);
          else ticketId = found;
        }

        if (errors.length > 0) {
          rows.push({
            sheet: issueSheet.name,
            rowNumber: r,
            status: "error",
            summary: title || "(Chưa có tiêu đề vấn đề)",
            error: errors.join("; "),
          });
        } else {
          rows.push({
            sheet: issueSheet.name,
            rowNumber: r,
            status: "valid",
            summary: `[Vấn đề · ${severity}${ticketCodeRaw ? ` · ${ticketCodeRaw}` : ""}] ${title}`,
            detail: actionPlan ? `Khắc phục: ${actionPlan.slice(0, 60)}` : undefined,
          });
          validIssues.push({
            title,
            ownerId,
            ticketId,
            severity: severity!,
            helperId,
            rootCause,
            actionPlan,
          });
        }
      }
    }

    if (input.mode === "commit") {
      for (const rItem of validRisks) {
        await createRisk({
          projectId: project.id,
          sprintId: activeSprint.id,
          actorId: input.actorId,
          ...rItem,
        });
        importedCount++;
      }
      for (const iItem of validIssues) {
        await createUnplannedIssue({
          projectId: project.id,
          sprintId: activeSprint.id,
          actorId: input.actorId,
          ...iItem,
        });
        importedCount++;
      }
    }
  }

  // ---------- 4. SPRINTS ----------
  else if (input.kind === "sprints") {
    const canSprints =
      membership.role === "LEADER" || membership.role === "PRODUCT_OWNER" || canDaily;
    if (!canSprints) {
      throw new DomainError("Chỉ Leader, Product Owner hoặc Scrum Master được nhập Sprint", 403);
    }

    const sheet = findSheet(wb, ["Sprints", "Sprint"]);
    if (!sheet) throw new DomainError("Không tìm thấy sheet Sprints trong file Excel", 400);

    type PreparedSprint = { name: string; goal: string; startDate: string; endDate: string };
    const validItems: PreparedSprint[] = [];
    const seenNames = new Set(project.sprints.map((s) => normalizeKey(s.name)));
    const seenRanges: Array<{ name: string; startDate: string; endDate: string }> = project.sprints.map(
      (s) => ({ name: s.name, startDate: s.startDate, endDate: s.endDate }),
    );
    const maxRow = Math.min(sheet.rowCount, MAX_ROWS_PER_SHEET + 1);

    for (let r = 2; r <= maxRow; r++) {
      const row = sheet.getRow(r);
      if (isRowEmpty(row, 4)) continue;

      const name = cellToString(row.getCell(1));
      if (isExampleValue(name)) {
        skippedExamples++;
        continue;
      }
      const goal = cellToString(row.getCell(2)) || "Chưa đặt mục tiêu";
      const startParsed = parseDateCell(row.getCell(3));
      const endParsed = parseDateCell(row.getCell(4));

      const errors: string[] = [];
      if (name.length < 2) errors.push("Tên Sprint cần ít nhất 2 ký tự");
      if (name.length > 80) errors.push("Tên Sprint tối đa 80 ký tự");
      if (goal.length > 300) errors.push("Mục tiêu tối đa 300 ký tự");

      if (!startParsed.value) errors.push(startParsed.error ?? "Thiếu Ngày bắt đầu");
      if (!endParsed.value) errors.push(endParsed.error ?? "Thiếu Ngày kết thúc");
      if (startParsed.value && endParsed.value && startParsed.value > endParsed.value) {
        errors.push("Ngày bắt đầu phải trước ngày kết thúc");
      }

      const nameKey = normalizeKey(name);
      if (name && seenNames.has(nameKey)) {
        errors.push(`Trùng tên sprint "${name}"`);
      }

      if (startParsed.value && endParsed.value && startParsed.value <= endParsed.value) {
        const overlap = seenRanges.find(
          (range) => range.startDate <= endParsed.value! && range.endDate >= startParsed.value!,
        );
        if (overlap) {
          errors.push(`Trùng thời gian với ${overlap.name} (${overlap.startDate} – ${overlap.endDate})`);
        }
      }

      if (errors.length > 0) {
        rows.push({
          sheet: sheet.name,
          rowNumber: r,
          status: "error",
          summary: name || "(Chưa có tên Sprint)",
          error: errors.join("; "),
        });
      } else {
        seenNames.add(nameKey);
        seenRanges.push({ name, startDate: startParsed.value!, endDate: endParsed.value! });
        rows.push({
          sheet: sheet.name,
          rowNumber: r,
          status: "valid",
          summary: `${name} (${startParsed.value} → ${endParsed.value})`,
          detail: goal,
        });
        validItems.push({
          name,
          goal,
          startDate: startParsed.value!,
          endDate: endParsed.value!,
        });
      }
    }

    if (input.mode === "commit") {
      for (const item of validItems) {
        await createSprint({
          projectId: project.id,
          actorId: input.actorId,
          ...item,
        });
        importedCount++;
      }
    }
  }

  // ---------- 5. RETRO CARDS ----------
  else if (input.kind === "retro") {
    if (!activeSprint) throw new DomainError("Dự án chưa có sprint đang chạy", 400);
    const sheet = findSheet(wb, ["Retro"]);
    if (!sheet) throw new DomainError("Không tìm thấy sheet Retro trong file Excel", 400);

    type PreparedCard = { column: "KEEP" | "DROP" | "TRY"; text: string };
    const validItems: PreparedCard[] = [];
    const maxRow = Math.min(sheet.rowCount, MAX_ROWS_PER_SHEET + 1);

    for (let r = 2; r <= maxRow; r++) {
      const row = sheet.getRow(r);
      if (isRowEmpty(row, 2)) continue;

      const colRaw = cellToString(row.getCell(1));
      const text = cellToString(row.getCell(2));
      if (isExampleValue(text) || isExampleValue(colRaw)) {
        skippedExamples++;
        continue;
      }

      const errors: string[] = [];
      const column = parseRetroColumn(colRaw);
      if (!column) errors.push(`Cột "${colRaw}" không hợp lệ (dùng KEEP/DROP/TRY hoặc Giữ/Bỏ & sửa/Thử)`);
      if (!text) errors.push("Thiếu Nội dung ý kiến");

      if (errors.length > 0) {
        rows.push({
          sheet: sheet.name,
          rowNumber: r,
          status: "error",
          summary: text || "(Trống)",
          error: errors.join("; "),
        });
      } else {
        rows.push({
          sheet: sheet.name,
          rowNumber: r,
          status: "valid",
          summary: `[${column}] ${text}`,
        });
        validItems.push({ column: column!, text });
      }
    }

    if (input.mode === "commit" && validItems.length > 0) {
      const retro = await prisma.retroSession.upsert({
        where: { sprintId: activeSprint.id },
        update: {},
        create: { sprintId: activeSprint.id },
      });
      for (const item of validItems) {
        await addRetroCard({
          retroId: retro.id,
          actorId: input.actorId,
          column: item.column,
          text: item.text,
        });
        importedCount++;
      }
    }
  }

  const validCount = rows.filter((r) => r.status === "valid").length;
  const errorCount = rows.filter((r) => r.status === "error").length;

  return {
    kind: input.kind,
    mode: input.mode,
    totalRows: rows.length,
    validCount,
    errorCount,
    skippedExamples,
    importedCount,
    rows,
  };
}
