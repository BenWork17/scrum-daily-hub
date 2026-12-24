"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { showToast } from "@/lib/client-toast";

type Member = { id: string; name: string };

export function CreateStoryDialog({
  projectId,
  sprintId,
  sprintName,
  members,
  currentUserId,
  onClose,
}: {
  projectId: string;
  sprintId: string;
  sprintName: string;
  members: Member[];
  currentUserId: string;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [points, setPoints] = useState(2);
  const [destination, setDestination] = useState<"backlog" | "sprint">("backlog");
  const [assigneeId, setAssigneeId] = useState("");
  const [acText, setAcText] = useState("");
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

  void currentUserId;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError("Cần nhập tiêu đề User Story.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          title,
          description,
          points,
          sprintId: destination === "sprint" ? sprintId : null,
          assigneeId: assigneeId || null,
          acceptanceCriteria: acText,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
      if (!response.ok) throw new Error(data.error ?? "Không tạo được ticket.");
      showToast(`Đã tạo ${data.code ?? "ticket"} kèm tiêu chí AC.`);
      onClose();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tạo được ticket.");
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
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="story-dialog-title">
        <div className="dialog-head">
          <div>
            <h2 id="story-dialog-title">Tạo User Story</h2>
            <p className="dialog-sub">Mỗi tiêu chí nghiệm thu một dòng — dùng để kiểm tra Có/Không khi Demo.</p>
          </div>
          <button className="dialog-close" type="button" aria-label="Đóng" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={submit}>
          <label className="field">
            <span>Tiêu đề</span>
            <input value={title} onChange={(event) => setTitle(event.target.value)} required />
          </label>
          <label className="field">
            <span>Mô tả ngắn (tuỳ chọn)</span>
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
          <div className="inline-field">
            <label className="field">
              <span>Story Point</span>
              <select value={points} onChange={(event) => setPoints(Number(event.target.value))}>
                <option value={1}>1 điểm</option>
                <option value={2}>2 điểm</option>
                <option value={3}>3 điểm</option>
                <option value={5}>5 điểm · cân nhắc tách nhỏ</option>
                <option value={8}>8 điểm · cần tách nhỏ</option>
              </select>
            </label>
            <label className="field">
              <span>Đưa vào sprint</span>
              <select value={destination} onChange={(event) => setDestination(event.target.value as "backlog" | "sprint")}>
                <option value="backlog">Backlog</option>
                <option value="sprint">
                  {sprintName} (chỉ PO được thêm khi đang chạy)
                </option>
              </select>
            </label>
          </div>
          <label className="field">
            <span>Người làm (tuỳ chọn)</span>
            <select value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
              <option value="">Chưa giao</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Tiêu chí nghiệm thu (mỗi dòng một tiêu chí)</span>
            <textarea
              value={acText}
              onChange={(event) => setAcText(event.target.value)}
              placeholder={"Ví dụ:\nHiển thị đủ 5 cột\nKhông tràn ngang trên màn hình nhỏ"}
            />
          </label>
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
              {saving ? "Đang tạo…" : "Tạo ticket"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
