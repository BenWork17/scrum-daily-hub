"use client";

import { useEffect, useState, type FormEvent } from "react";

export function CreateProjectDialog({ today, onClose }: { today: string; onClose: () => void }) {
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [weeks, setWeeks] = useState(6);
  const [dailyTime, setDailyTime] = useState("08:30");
  const [weeklyTime, setWeeklyTime] = useState("16:00");
  const [sprintGoal, setSprintGoal] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
    if (name.trim().length < 2) {
      setError("Cần nhập tên dự án.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, startDate, weeks, dailyTime, weeklyTime, sprintGoal }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không tạo được dự án.");
      window.location.assign("/projects");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tạo được dự án.");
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
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="create-project-title">
        <div className="dialog-head">
          <div>
            <h2 id="create-project-title">Tạo dự án mới</h2>
            <p className="dialog-sub">
              Bạn sẽ là Leader của dự án. Hệ thống tạo sẵn các sprint theo tuần (Sprint 1 đang chạy); chưa có thành viên hay công việc mẫu.
            </p>
          </div>
          <button className="dialog-close" type="button" aria-label="Đóng" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={submit}>
          <label className="field">
            <span>Tên dự án</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ví dụ: Website đặt lịch khám"
              required
            />
          </label>

          <div className="inline-field">
            <label className="field">
              <span>Ngày bắt đầu</span>
              <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required />
            </label>
            <label className="field">
              <span>Số tuần</span>
              <input
                type="number"
                min={1}
                max={26}
                value={weeks}
                onChange={(event) => setWeeks(Number(event.target.value))}
                required
              />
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

          <label className="field">
            <span>Mục tiêu Sprint 1</span>
            <input
              value={sprintGoal}
              onChange={(event) => setSprintGoal(event.target.value)}
              placeholder="Ví dụ: Hoàn thành luồng đặt lịch cơ bản"
            />
          </label>

          <p className="form-hint">
            {weeks} tuần = {weeks} sprint; Sprint 1 bắt đầu {startDate}. Có thể thêm thành viên và giao việc Daily ngay sau khi tạo.
          </p>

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
              {saving ? "Đang tạo…" : "Tạo dự án"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
