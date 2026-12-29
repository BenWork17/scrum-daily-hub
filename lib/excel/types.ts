export type ExcelKind = "backlog" | "daily" | "risks" | "sprints" | "retro";

export const EXCEL_KINDS: readonly ExcelKind[] = [
  "backlog",
  "daily",
  "risks",
  "sprints",
  "retro",
] as const;

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_ROWS_PER_SHEET = 500;

export const EXCEL_KIND_META: Record<
  ExcelKind,
  { label: string; filename: string; description: string }
> = {
  backlog: {
    label: "Backlog & Sprint Tickets",
    filename: "mau-backlog-tickets.xlsx",
    description:
      "Nhập hàng loạt User Story, Task, Bug kèm người làm (có thể nhiều người), hạn chót ngày và tiêu chí nghiệm thu (AC).",
  },
  daily: {
    label: "Giao việc Daily hôm nay",
    filename: "mau-daily-giao-viec.xlsx",
    description:
      "Nhập nhanh cam kết trong ngày cho các thành viên, có thể gắn mã Ticket hoặc tự tạo Task lên Sprint Board.",
  },
  risks: {
    label: "Rủi ro & Vấn đề",
    filename: "mau-rui-ro-van-de.xlsx",
    description:
      "1 file gồm 2 sheet (RuiRo và VanDe) để khai báo nhanh danh sách rủi ro phòng ngừa và vấn đề đang mở.",
  },
  sprints: {
    label: "Lộ trình Sprint",
    filename: "mau-lo-trinh-sprint.xlsx",
    description:
      "Tạo nhanh nhiều Sprint (tên, mục tiêu, ngày bắt đầu/kết thúc). Không bao gồm thông tin cá nhân hay tài khoản.",
  },
  retro: {
    label: "Thẻ Retro",
    filename: "mau-retro-cards.xlsx",
    description:
      "Nhập nhanh danh sách ý kiến vào 3 cột Giữ (KEEP), Bỏ & sửa (DROP), Thử (TRY) của phiên Retro hiện tại.",
  },
};

export function isExcelKind(value?: string | null): value is ExcelKind {
  return Boolean(value && (EXCEL_KINDS as readonly string[]).includes(value));
}

export type ExcelPreviewRow = {
  sheet: string;
  rowNumber: number;
  status: "valid" | "error";
  summary: string;
  detail?: string;
  error?: string;
};

export type ExcelImportResult = {
  kind: ExcelKind;
  mode: "preview" | "commit";
  totalRows: number;
  validCount: number;
  errorCount: number;
  skippedExamples: number;
  importedCount: number;
  rows: ExcelPreviewRow[];
};
