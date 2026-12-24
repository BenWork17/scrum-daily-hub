"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { showToast } from "@/lib/client-toast";

type SprintInitial = {
  id: string;
  name: string;
  goal: string;
  startDate: string;
  endDate: string;
};

export function SprintDialog({
  projectId,
  mode,
  sprint,
  defaultStartDate,
  defaultEndDate,
  onClose,
}: {
  projectId: string;
  mode: "create" | "edit";
  sprint?: SprintInitial;
  defaultStartDate: string;
  defaultEndDate: string;
  onClose: () => void;
}) {
  const [name, setName] = useState(sprint?.name ?? "");
  const [goal, setGoal] = useState(sprint?.goal ?? "");
  const [startDate, setStartDate] = useState(sprint?.startDate ?? defaultStartDate);
  const [endDate, setEndDate] = useState(sprint?.endDate ?? defaultEndDate);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const router = useRouter();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const url =
        mode === "edit" && sprint
          ? `/api/projects/${projectId}/sprints/${sprint.id}`
          : `/api/projects/${projectId}/sprints`;
      const response = await fetch(url, {
        method: mode === "edit" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, goal, startDate, endDate }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không lưu được sprint.");
      showToast(mode === "edit" ? "Đã cập nhật sprint." : "Đã thêm sprint.");
      onClose();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không lưu được sprint.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="sprint-dialog-title">
        <div className="dialog-head">
          <div>
            <h2 id="sprint-dialog-title">{mode === "edit" ? "Sửa sprint" : "Thêm sprint"}</h2>
            <p className="dialog-sub">
              Sprint mới được tạo ở trạng thái Dự kiến; bấm “Kích hoạt” trong danh sách để chuyển thành sprint đang chạy.
            </p>
          </div>
          <button className="dialog-close" type="button" aria-label="Đóng" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={submit}>
          <label className="field">
            <span>Tên sprint</span>
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ví dụ: Sprint 2" required />
          </label>
          <label className="field">
            <span>Mục tiêu sprint</span>
            <textarea
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="Mục tiêu ngắn gọn của sprint"
            />
          </label>
          <div className="inline-field">
            <label className="field">
              <span>Ngày bắt đầu</span>
              <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required />
            </label>
            <label className="field">
              <span>Ngày kết thúc</span>
              <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} required />
            </label>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <button className="btn ghost" type="button" onClick={onClose}>
              Hủy
            </button>
            <button className="btn primary" type="submit" disabled={saving}>
              {saving ? "Đang lưu…" : mode === "edit" ? "Lưu thay đổi" : "Thêm sprint"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
