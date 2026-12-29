"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { showToast } from "@/lib/client-toast";

type Member = { id: string; name: string };

type TicketInitial = {
  id: string;
  title: string;
  description: string | null;
  type: string;
  status: string;
  assigneeIds: string[];
  targetDueDate: string | null;
  sprintId: string | null;
  prStatus: string | null;
  prUrl: string | null;
  acceptanceCriteria: { id: string; text: string; passed: boolean }[];
};

type AcRow = { id?: string; text: string; passed: boolean };

const STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "TODO", label: "Cần làm" },
  { value: "IN_PROGRESS", label: "Đang làm" },
  { value: "IN_REVIEW", label: "Chờ review" },
  { value: "DONE", label: "Hoàn tất" },
];

const PR_STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "Chưa có PR" },
  { value: "OPEN", label: "OPEN" },
  { value: "CHANGES_REQUESTED", label: "CHANGES_REQUESTED" },
  { value: "APPROVED", label: "APPROVED" },
  { value: "MERGED", label: "MERGED" },
];

export function TicketDialog({
  projectId,
  sprintId,
  sprintName,
  members,
  mode,
  ticket,
  canAssignSprint = true,
  defaultDestination,
  onClose,
}: {
  projectId: string;
  sprintId: string | null;
  sprintName: string | null;
  members: Member[];
  mode: "create" | "edit";
  ticket?: TicketInitial;
  canAssignSprint?: boolean;
  defaultDestination?: "backlog" | "sprint";
  onClose: () => void;
}) {
  const [title, setTitle] = useState(ticket?.title ?? "");
  const [description, setDescription] = useState(ticket?.description ?? "");
  const [type, setType] = useState(ticket?.type ?? "STORY");
  const [assigneeIds, setAssigneeIds] = useState<string[]>(ticket?.assigneeIds ?? []);
  const [destination, setDestination] = useState<"backlog" | "sprint">(
    ticket
      ? ticket.sprintId
        ? "sprint"
        : "backlog"
      : defaultDestination === "sprint" && sprintId && canAssignSprint
        ? "sprint"
        : "backlog",
  );
  const [status, setStatus] = useState(
    ticket?.sprintId ? ticket.status : "TODO",
  );
  const [targetDueDate, setTargetDueDate] = useState(ticket?.targetDueDate ?? "");
  const [prUrl, setPrUrl] = useState(ticket?.prUrl ?? "");
  const [prStatus, setPrStatus] = useState(ticket?.prStatus ?? "");
  const [acRows, setAcRows] = useState<AcRow[]>(
    ticket?.acceptanceCriteria.map((ac) => ({ id: ac.id, text: ac.text, passed: ac.passed })) ?? [],
  );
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

  function toggleAssignee(id: string) {
    setAssigneeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function addAcRow() {
    setAcRows((rows) => [...rows, { text: "", passed: false }]);
  }

  function updateAcRow(index: number, patch: Partial<AcRow>) {
    setAcRows((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function removeAcRow(index: number) {
    setAcRows((rows) => rows.filter((_, i) => i !== index));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("Cần nhập tiêu đề ticket.");
      return;
    }
    if (destination === "sprint" && !sprintId) {
      setError("Dự án chưa có sprint đang chạy.");
      return;
    }
    if (acRows.some((row) => row.id && !row.text.trim())) {
      setError("Tiêu chí nghiệm thu đã có không được để trống — hãy nhập nội dung hoặc xóa tiêu chí.");
      return;
    }

    const cleanAc = acRows
      .map((row) => ({ ...row, text: row.text.trim() }))
      .filter((row) => row.text.length > 0);

    setSaving(true);
    try {
      if (mode === "create") {
        const response = await fetch("/api/tickets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId,
            title,
            description,
            type,
            sprintId: destination === "sprint" ? sprintId : null,
            assigneeIds,
            targetDueDate: targetDueDate || null,
            acceptanceCriteria: cleanAc.map((row) => row.text),
          }),
        });
        const data = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
        if (!response.ok) throw new Error(data.error ?? "Không tạo được ticket.");
        showToast(`Đã tạo ${data.code ?? "ticket"} kèm tiêu chí AC.`);
      } else if (ticket) {
        const response = await fetch(`/api/tickets/${ticket.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            description,
            type,
            assigneeIds,
            sprintId: destination === "sprint" ? sprintId : null,
            status: destination === "sprint" ? status : undefined,
            targetDueDate: targetDueDate || null,
            prUrl: prUrl || null,
            prStatus: prStatus || null,
            acceptanceCriteria: cleanAc.map((row) => ({
              id: row.id,
              text: row.text,
              passed: row.passed,
            })),
          }),
        });
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        if (!response.ok) throw new Error(data.error ?? "Không lưu được ticket.");
        showToast("Đã cập nhật ticket.");
      }
      onClose();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không lưu được ticket.");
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
      <div
        className="dialog wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ticket-dialog-title"
      >
        <div className="dialog-head">
          <div>
            <h2 id="ticket-dialog-title">{mode === "edit" ? "Sửa ticket" : "Tạo User Story"}</h2>
            <p className="dialog-sub">
              {mode === "edit"
                ? "Cập nhật nội dung, người làm, trạng thái, PR và tiêu chí nghiệm thu."
                : "Mỗi tiêu chí nghiệm thu là một dòng — dùng để kiểm tra Có/Không khi Demo."}
            </p>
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
              <span>Loại</span>
              <select value={type} onChange={(event) => setType(event.target.value)}>
                <option value="STORY">User Story</option>
                <option value="TASK">Task</option>
                <option value="BUG">Bug</option>
                <option value="IMPROVEMENT">Cải tiến</option>
              </select>
            </label>
            <label className="field">
              <span>Đưa vào</span>
              <select
                value={destination}
                disabled={!canAssignSprint && (mode === "create" || Boolean(ticket?.sprintId))}
                onChange={(event) => setDestination(event.target.value as "backlog" | "sprint")}
              >
                <option value="backlog">Backlog</option>
                <option value="sprint" disabled={!sprintId || !canAssignSprint}>
                  {sprintName ? `${sprintName} (sprint đang chạy)` : "Chưa có sprint đang chạy"}
                </option>
              </select>
            </label>
          </div>

          <div className="field">
            <span>Người làm (chọn 1 hoặc nhiều người)</span>
            <div className="assignee-picker" role="group" aria-label="Chọn người làm ticket">
              {members.map((member) => {
                const checked = assigneeIds.includes(member.id);
                return (
                  <label
                    key={member.id}
                    className={`assignee-option${checked ? " is-selected" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAssignee(member.id)}
                    />
                    <span>{member.name}</span>
                  </label>
                );
              })}
              {members.length === 0 && (
                <span className="muted" style={{ fontSize: 11.5 }}>
                  Chưa có thành viên trong dự án
                </span>
              )}
            </div>
          </div>

          <div className="inline-field">
            <label className="field">
              <span>Hạn chót (chỉ chọn ngày)</span>
              <input
                type="date"
                value={targetDueDate}
                onChange={(event) => setTargetDueDate(event.target.value)}
              />
            </label>
            {mode === "edit" && destination === "sprint" && (
              <label className="field">
                <span>Trạng thái</span>
                <select
                  value={status}
                  aria-label="Trạng thái ticket"
                  onChange={(event) => setStatus(event.target.value)}
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {mode === "edit" && (
            <div className="inline-field">
              <label className="field">
                <span>Link PR (tuỳ chọn)</span>
                <input
                  value={prUrl}
                  onChange={(event) => setPrUrl(event.target.value)}
                  placeholder="https://github.com/.../pull/21"
                />
              </label>
              <label className="field">
                <span>Trạng thái PR</span>
                <select value={prStatus} onChange={(event) => setPrStatus(event.target.value)}>
                  {PR_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <div className="field">
            <span>Tiêu chí nghiệm thu (AC)</span>
            <div className="ac-edit-list">
              {acRows.map((row, index) => (
                <div className="ac-edit-row" key={row.id ?? `new-${index}`}>
                  <input
                    type="checkbox"
                    checked={row.passed}
                    aria-label={`Tiêu chí ${index + 1} đã đạt`}
                    onChange={(event) => updateAcRow(index, { passed: event.target.checked })}
                  />
                  <input
                    type="text"
                    value={row.text}
                    aria-label={`Nội dung tiêu chí ${index + 1}`}
                    placeholder="Mô tả tiêu chí kiểm tra Có/Không"
                    onChange={(event) => updateAcRow(index, { text: event.target.value })}
                  />
                  <button
                    className="remove-ac"
                    type="button"
                    aria-label={`Xóa tiêu chí ${index + 1}`}
                    title="Xóa tiêu chí"
                    onClick={() => removeAcRow(index)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <button className="ac-add" type="button" onClick={addAcRow} style={{ marginTop: 6 }}>
              + Thêm tiêu chí
            </button>
          </div>

          <p className="form-hint">
            Leader và Product Owner được đưa ticket vào/rời sprint đang chạy. Có thể chọn nhiều người làm cho cùng
            một ticket. Trạng thái Đạt của AC có thể tick ngay trong danh sách trên khi sửa ticket.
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
              {saving ? "Đang lưu…" : mode === "edit" ? "Lưu thay đổi" : "Tạo ticket"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
