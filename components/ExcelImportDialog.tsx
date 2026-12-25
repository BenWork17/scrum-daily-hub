"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { showToast } from "@/lib/client-toast";
import { EXCEL_KIND_META, type ExcelImportResult, type ExcelKind } from "@/lib/excel/types";

export function ExcelImportDialog({
  kind,
  projectId,
  onClose,
}: {
  kind: ExcelKind;
  projectId: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<ExcelImportResult | null>(null);
  const [busy, setBusy] = useState<"preview" | "commit" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const meta = EXCEL_KIND_META[kind];
  const templateUrl = `/api/excel/template?kind=${encodeURIComponent(kind)}&projectId=${encodeURIComponent(projectId)}`;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function runImport(selectedFile: File, mode: "preview" | "commit") {
    setError(null);
    setBusy(mode);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("kind", kind);
      formData.append("projectId", projectId);
      formData.append("mode", mode);

      const response = await fetch("/api/excel/import", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json().catch(() => ({}))) as ExcelImportResult & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "Không xử lý được file Excel.");
      }

      if (mode === "preview") {
        setPreview(payload);
      } else {
        showToast(
          payload.importedCount > 0
            ? `Đã nhập thành công ${payload.importedCount} mục từ Excel.`
            : "Không có dòng hợp lệ nào được nhập.",
        );
        onClose();
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không xử lý được file Excel.");
      if (mode === "preview") setPreview(null);
    } finally {
      setBusy(null);
    }
  }

  function pickFile(nextFile: File | null | undefined) {
    if (!nextFile) return;
    setFile(nextFile);
    setPreview(null);
    void runImport(nextFile, "preview");
  }

  function onFileInput(event: ChangeEvent<HTMLInputElement>) {
    pickFile(event.target.files?.[0]);
    event.target.value = "";
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    pickFile(event.dataTransfer.files?.[0]);
  }

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="dialog wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="excel-import-title"
      >
        <div className="dialog-head">
          <div>
            <h2 id="excel-import-title">Nhập Excel · {meta.label}</h2>
            <p className="dialog-sub">{meta.description}</p>
          </div>
          <button className="dialog-close" type="button" aria-label="Đóng" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="excel-step-bar">
          <div>
            <strong>Bước 1:</strong> Tải mẫu đã gắn sẵn dropdown thành viên, sprint &amp; quy tắc của dự án
          </div>
          <a className="btn soft sm" href={templateUrl} download={meta.filename}>
            ↓ Tải file mẫu (.xlsx)
          </a>
        </div>

        <div
          className={`excel-dropzone${dragging ? " is-over" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              fileInputRef.current?.click();
            }
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            hidden
            onChange={onFileInput}
          />
          <div className="excel-drop-title">
            {busy === "preview"
              ? "Đang kiểm tra dữ liệu trong file…"
              : file
                ? `Đã chọn: ${file.name}`
                : "Bước 2: Kéo thả file .xlsx vào đây hoặc bấm để chọn file"}
          </div>
          <p className="form-hint">
            Tối đa 2 MB · Các dòng có tiền tố <code>[MẪU]</code> sẽ tự động được bỏ qua.
          </p>
        </div>

        {error && (
          <p className="form-error" role="alert" style={{ marginTop: 10 }}>
            {error}
          </p>
        )}

        {preview && (
          <div className="excel-preview">
            <div className="excel-stat-row">
              <span className="chip emerald">Hợp lệ: {preview.validCount}</span>
              <span className={preview.errorCount > 0 ? "chip rose" : "chip"}>
                Lỗi: {preview.errorCount}
              </span>
              {preview.skippedExamples > 0 && (
                <span className="chip">Bỏ qua {preview.skippedExamples} dòng [MẪU]</span>
              )}
            </div>

            {preview.rows.length === 0 ? (
              <p className="form-hint" style={{ marginTop: 8 }}>
                Chưa có dòng dữ liệu nào để nhập (hãy điền thêm bên dưới dòng tiêu đề rồi tải lại).
              </p>
            ) : (
              <div className="excel-preview-scroll">
                <table className="excel-preview-table">
                  <thead>
                    <tr>
                      <th>Sheet / Dòng</th>
                      <th>Nội dung</th>
                      <th>Kết quả</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => (
                      <tr
                        key={`${row.sheet}-${row.rowNumber}`}
                        className={row.status === "error" ? "is-error" : undefined}
                      >
                        <td className="muted" style={{ whiteSpace: "nowrap" }}>
                          {row.sheet} #{row.rowNumber}
                        </td>
                        <td>
                          <div style={{ fontWeight: 500 }}>{row.summary}</div>
                          {row.detail && <div className="muted" style={{ fontSize: 10.5 }}>{row.detail}</div>}
                        </td>
                        <td>
                          {row.status === "valid" ? (
                            <span className="chip emerald">Hợp lệ</span>
                          ) : (
                            <span className="excel-row-err">{row.error}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        <div className="dialog-actions" style={{ marginTop: 14 }}>
          <button className="btn ghost" type="button" onClick={onClose}>
            Đóng
          </button>
          <button
            className="btn primary"
            type="button"
            disabled={!file || !preview || preview.validCount === 0 || busy !== null}
            onClick={() => {
              if (file) void runImport(file, "commit");
            }}
          >
            {busy === "commit"
              ? "Đang nhập…"
              : preview && preview.validCount > 0
                ? `Xác nhận nhập ${preview.validCount} mục hợp lệ`
                : "Xác nhận nhập"}
          </button>
        </div>
      </div>
    </div>
  );
}
