"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { showToast } from "@/lib/client-toast";

type ProjectInitial = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  dailyTime: string;
  weeklyTime: string;
};

export function EditProjectDialog({
  project,
  onClose,
}: {
  project: ProjectInitial;
  onClose: () => void;
}) {
  const [name, setName] = useState(project.name);
  const [startDate, setStartDate] = useState(project.startDate);
  const [endDate, setEndDate] = useState(project.endDate);
  const [dailyTime, setDailyTime] = useState(project.dailyTime);
  const [weeklyTime, setWeeklyTime] = useState(project.weeklyTime);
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
      const response = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, startDate, endDate, dailyTime, weeklyTime }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không lưu được dự án.");
      showToast("Đã lưu thông tin dự án.");
      onClose();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không lưu được dự án.");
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
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="edit-project-title">
        <div className="dialog-head">
          <div>
            <h2 id="edit-project-title">Sửa dự án</h2>
            <p className="dialog-sub">Đổi ngày dự án không tự đổi lịch sprint — hãy sửa sprint nếu cần.</p>
          </div>
          <button className="dialog-close" type="button" aria-label="Đóng" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={submit}>
          <label className="field">
            <span>Tên dự án</span>
            <input value={name} onChange={(event) => setName(event.target.value)} required />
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
          <div className="inline-field">
            <label className="field">
              <span>Giờ họp Daily</span>
              <input type="time" value={dailyTime} onChange={(event) => setDailyTime(event.target.value)} />
            </label>
            <label className="field">
              <span>Giờ họp cuối tuần</span>
              <input type="time" value={weeklyTime} onChange={(event) => setWeeklyTime(event.target.value)} />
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
              {saving ? "Đang lưu…" : "Lưu thay đổi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
