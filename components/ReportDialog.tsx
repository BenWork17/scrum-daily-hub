"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { showToast } from "@/lib/client-toast";

type Member = { id: string; name: string };

export function ReportDialog({
  projectId,
  sprintId,
  members,
  currentUserId,
  onClose,
}: {
  projectId: string;
  sprintId: string;
  members: Member[];
  currentUserId: string;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<"issue" | "risk">("issue");
  const [title, setTitle] = useState("");
  const [ownerId, setOwnerId] = useState(currentUserId);
  const [severity, setSeverity] = useState("MAJOR");
  const [helperId, setHelperId] = useState("");
  const [actionPlan, setActionPlan] = useState("");
  const [rootCause, setRootCause] = useState("");
  const [mitigationPlan, setMitigationPlan] = useState("");
  const [probability, setProbability] = useState("MEDIUM");
  const [impact, setImpact] = useState("MEDIUM");
  const [triggerCondition, setTriggerCondition] = useState("");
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
    if (!title.trim()) {
      setError(kind === "issue" ? "Cần nhập mô tả vấn đề." : "Cần nhập mô tả rủi ro.");
      return;
    }
    if (kind === "risk" && !mitigationPlan.trim()) {
      setError("Cần nhập kế hoạch phòng ngừa cho rủi ro.");
      return;
    }
    setSaving(true);
    try {
      const endpoint = kind === "issue" ? "/api/issues" : "/api/risks";
      const payload =
        kind === "issue"
          ? {
              projectId,
              sprintId,
              ownerId,
              title,
              severity,
              helperId: helperId || null,
              actionPlan,
              rootCause,
            }
          : {
              projectId,
              sprintId,
              ownerId,
              title,
              mitigationPlan,
              probability,
              impact,
              triggerCondition,
            };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không khai báo được.");
      showToast(kind === "issue" ? "Đã khai báo vấn đề." : "Đã khai báo rủi ro.");
      onClose();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không khai báo được.");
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
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="report-dialog-title">
        <div className="dialog-head">
          <div>
            <h2 id="report-dialog-title">Khai báo mới</h2>
            <p className="dialog-sub">Chọn đúng bản chất: vấn đề đã xảy ra hay rủi ro chưa xảy ra.</p>
          </div>
          <button className="dialog-close" type="button" aria-label="Đóng" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={submit}>
          <div className="choice-group" role="group" aria-label="Loại hạng mục">
            <button
              type="button"
              className="choice"
              aria-pressed={kind === "issue"}
              onClick={() => setKind("issue")}
            >
              <span>
                <strong>Vấn đề</strong>
                <span>Đã xảy ra, đang chặn tiến độ</span>
              </span>
            </button>
            <button
              type="button"
              className="choice"
              aria-pressed={kind === "risk"}
              onClick={() => setKind("risk")}
            >
              <span>
                <strong>Rủi ro</strong>
                <span>Chưa xảy ra, có thể xảy ra</span>
              </span>
            </button>
          </div>

          <label className="field">
            <span>{kind === "issue" ? "Mô tả vấn đề" : "Mô tả rủi ro"}</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={kind === "issue" ? "Ví dụ: API dev trả 500 khi tạo Issue" : "Ví dụ: Thư viện OAuth chưa quen"}
              required
            />
          </label>

          <div className="inline-field">
            <label className="field">
              <span>Người phụ trách</span>
              <select value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </label>
            {kind === "issue" ? (
              <label className="field">
                <span>Mức độ</span>
                <select value={severity} onChange={(event) => setSeverity(event.target.value)}>
                  <option value="BLOCKER">BLOCKER</option>
                  <option value="MAJOR">MAJOR</option>
                  <option value="MINOR">MINOR</option>
                </select>
              </label>
            ) : (
              <label className="field">
                <span>Xác suất</span>
                <select value={probability} onChange={(event) => setProbability(event.target.value)}>
                  <option value="HIGH">Cao</option>
                  <option value="MEDIUM">Trung bình</option>
                  <option value="LOW">Thấp</option>
                </select>
              </label>
            )}
          </div>

          {kind === "issue" ? (
            <>
              <div className="inline-field">
                <label className="field">
                  <span>Người cần giúp</span>
                  <select value={helperId} onChange={(event) => setHelperId(event.target.value)}>
                    <option value="">Chưa có</option>
                    {members.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Nguyên nhân gốc (nếu đã rõ)</span>
                  <input value={rootCause} onChange={(event) => setRootCause(event.target.value)} placeholder="Chưa rõ" />
                </label>
              </div>
              <label className="field">
                <span>Hành động khắc phục</span>
                <textarea
                  value={actionPlan}
                  onChange={(event) => setActionPlan(event.target.value)}
                  placeholder="Ví dụ: kiểm tra log API dev và khởi động lại service"
                />
              </label>
            </>
          ) : (
            <>
              <div className="inline-field">
                <label className="field">
                  <span>Tác động</span>
                  <select value={impact} onChange={(event) => setImpact(event.target.value)}>
                    <option value="HIGH">Cao</option>
                    <option value="MEDIUM">Trung bình</option>
                    <option value="LOW">Thấp</option>
                  </select>
                </label>
                <label className="field">
                  <span>Dấu hiệu kích hoạt</span>
                  <input
                    value={triggerCondition}
                    onChange={(event) => setTriggerCondition(event.target.value)}
                    placeholder="Khi nào biết rủi ro xảy ra?"
                  />
                </label>
              </div>
              <label className="field">
                <span>Kế hoạch phòng ngừa (bắt buộc)</span>
                <textarea
                  value={mitigationPlan}
                  onChange={(event) => setMitigationPlan(event.target.value)}
                  placeholder="Ví dụ: dùng tài liệu mẫu và pair với Minh trong buổi sáng"
                  required
                />
              </label>
            </>
          )}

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
              {saving ? "Đang lưu…" : kind === "issue" ? "Khai báo vấn đề" : "Khai báo rủi ro"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
