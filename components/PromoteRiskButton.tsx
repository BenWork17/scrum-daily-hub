"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { showToast } from "@/lib/client-toast";

type Member = { id: string; name: string };

export function PromoteRiskButton({
  risk,
  members,
  label = "Đã xảy ra →",
}: {
  risk: { id: string; title: string };
  members: Member[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [severity, setSeverity] = useState("MAJOR");
  const [helperId, setHelperId] = useState("");
  const [actionPlan, setActionPlan] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!actionPlan.trim()) {
      setError("Cần nhập hành động khắc phục.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/risks/${risk.id}/materialize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ severity, helperId: helperId || null, actionPlan }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không chuyển được rủi ro.");
      setOpen(false);
      setActionPlan("");
      setHelperId("");
      setSeverity("MAJOR");
      showToast("Đã chuyển rủi ro thành vấn đề.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không chuyển được rủi ro.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        className="promote"
        type="button"
        onClick={() => {
          setOpen(true);
          setError(null);
        }}
      >
        {label}
      </button>

      {open && (
        <div
          className="dialog-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={`promote-${risk.id}`}>
            <div className="dialog-head">
              <div>
                <h2 id={`promote-${risk.id}`}>Chuyển rủi ro thành vấn đề</h2>
                <p className="dialog-sub">{risk.title}</p>
              </div>
              <button className="dialog-close" type="button" aria-label="Đóng" onClick={() => setOpen(false)}>
                ×
              </button>
            </div>

            <form onSubmit={submit}>
              <div className="inline-field">
                <label className="field">
                  <span>Mức độ</span>
                  <select value={severity} onChange={(event) => setSeverity(event.target.value)}>
                    <option value="MAJOR">MAJOR — cần xử lý</option>
                    <option value="BLOCKER">BLOCKER — chặn công việc</option>
                    <option value="MINOR">MINOR — chưa gấp</option>
                  </select>
                </label>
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
              </div>
              <label className="field">
                <span>Hành động khắc phục (bắt buộc)</span>
                <textarea
                  value={actionPlan}
                  onChange={(event) => setActionPlan(event.target.value)}
                  placeholder="Ví dụ: chốt phương án xử lý và người hỗ trợ trong hôm nay"
                  required
                />
              </label>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <div className="dialog-actions">
                <button className="btn ghost" type="button" onClick={() => setOpen(false)}>
                  Hủy
                </button>
                <button className="btn primary" type="submit" disabled={saving}>
                  {saving ? "Đang chuyển…" : "Chuyển thành vấn đề"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
