"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ExcelImportDialog } from "@/components/ExcelImportDialog";
import { showToast } from "@/lib/client-toast";
import type { ActionItemView, RetroCardView, RetroData } from "@/lib/domain/retro-data";

const COLUMNS = [
  { key: "KEEP", label: "Giữ", color: "#10b981" },
  { key: "DROP", label: "Bỏ & sửa", color: "#fb7185" },
  { key: "TRY", label: "Thử", color: "#6366f1" },
] as const;

const STATUS_META: Record<string, { label: string; tone: string }> = {
  MET: { label: "Đạt", tone: "emerald" },
  UNMET: { label: "Chưa đạt", tone: "amber" },
  PENDING: { label: "Đang theo dõi", tone: "" },
};

function statusMeta(status: string) {
  return STATUS_META[status] ?? { label: status, tone: "" };
}

function AddCardForm({ retroId, column }: { retroId: string; column: string }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    setSaving(true);
    try {
      const response = await fetch("/api/retro/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ retroId, column, text: value }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không thêm được thẻ.");
      setText("");
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thêm được thẻ.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="retro-add" onSubmit={submit}>
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Thêm ý kiến…"
        aria-label={`Thêm thẻ vào cột ${column}`}
      />
      <button className="btn ghost sm" type="submit" disabled={saving || !text.trim()}>
        {saving ? "…" : "Thêm"}
      </button>
    </form>
  );
}

function VoteButton({ card, votesUsed, maxVotes }: { card: RetroCardView; votesUsed: number; maxVotes: number }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const disabled = busy || (!card.votedByMe && votesUsed >= maxVotes);

  async function toggle() {
    setBusy(true);
    try {
      const response = await fetch(`/api/retro/cards/${card.id}/vote`, { method: "POST" });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Không bỏ được phiếu.");
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không bỏ được phiếu.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      className="vote-btn"
      type="button"
      aria-pressed={card.votedByMe}
      disabled={disabled}
      title={disabled && !card.votedByMe ? `Đã dùng hết ${maxVotes} phiếu` : undefined}
      onClick={() => void toggle()}
    >
      {card.votedByMe ? "Đã bỏ phiếu" : "Bỏ phiếu"} · {card.votes}
    </button>
  );
}

function ActionItemForm({ data }: { data: RetroData }) {
  const [title, setTitle] = useState("");
  const [ownerId, setOwnerId] = useState(data.members[0]?.id ?? "");
  const [metric, setMetric] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!title.trim() || !ownerId || !metric.trim()) {
      setError("Cần nhập hành động, người phụ trách và tiêu chí kiểm tra.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/retro/action-items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sprintId: data.sprintId, title, ownerId, verificationMetric: metric }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string; ticketCode?: string | null };
      if (!response.ok) throw new Error(payload.error ?? "Không chốt được Action Item.");
      showToast(
        payload.ticketCode
          ? `Đã chốt Action Item và tạo thẻ cải tiến ${payload.ticketCode}.`
          : "Đã chốt Action Item.",
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không chốt được Action Item.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="form-grid">
        <label className="field">
          <span>Hành động</span>
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ví dụ: Review PR trước 14:00 mỗi ngày" required />
        </label>
        <label className="field">
          <span>Người phụ trách</span>
          <select value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
            {data.members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Tiêu chí kiểm tra (Có/Không)</span>
          <input
            value={metric}
            onChange={(event) => setMetric(event.target.value)}
            placeholder="Ví dụ: 100% PR được review trong 4 giờ"
            required
          />
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert" style={{ marginTop: 10 }}>
          {error}
        </p>
      )}
      <div className="form-foot">
        <span className="hint">Sẽ tạo thẻ cải tiến ở đầu sprint kế tiếp.</span>
        <button className="btn primary" type="submit" disabled={saving}>
          {saving ? "Đang chốt…" : "Chốt Action Item"}
        </button>
      </div>
    </form>
  );
}

function ActionItemCard({ item, label }: { item: ActionItemView; label: string }) {
  const meta = statusMeta(item.status);
  return (
    <div className="panel">
      <div className="panel-head">
        <h2>{label}</h2>
        <span className={meta.tone ? `chip ${meta.tone}` : "chip"}>{meta.label}</span>
      </div>
      <p className="goal-text" style={{ marginBottom: 6 }}>
        <strong>{item.title}</strong>
      </p>
      <div className="kv">
        <span>Người phụ trách</span>
        <b>{item.ownerName}</b>
      </div>
      <div className="kv">
        <span>Tiêu chí kiểm chứng</span>
        <b style={{ textAlign: "right", maxWidth: 260 }}>{item.verificationMetric}</b>
      </div>
    </div>
  );
}

export function RetroView({ data }: { data: RetroData }) {
  const [tab, setTab] = useState<"demo" | "retro">("retro");
  const [excelOpen, setExcelOpen] = useState(false);
  const previous = data.previousActionItems[0] ?? null;
  const previousMeta = previous ? statusMeta(previous.status) : null;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Demo &amp; Retro</h1>
          <p className="sub">{data.sprintName} · Demo 15 phút, Retro 15 phút</p>
        </div>
        <div className="head-actions">
          {tab === "retro" && (
            <button className="btn ghost" type="button" onClick={() => setExcelOpen(true)}>
              ↑ Nhập thẻ (Excel)
            </button>
          )}
          <span className="chip">{data.sprintName}</span>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="Demo và Retro">
        <button
          className="tab"
          type="button"
          role="tab"
          id="tab-demo"
          aria-controls="panel-demo"
          aria-selected={tab === "demo"}
          onClick={() => setTab("demo")}
        >
          Demo
        </button>
        <button
          className="tab"
          type="button"
          role="tab"
          id="tab-retro"
          aria-controls="panel-retro"
          aria-selected={tab === "retro"}
          onClick={() => setTab("retro")}
        >
          Retro
        </button>
      </div>

      {tab === "demo" && (
        <div role="tabpanel" id="panel-demo" aria-labelledby="tab-demo">
          <div className="demo-note">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v18M5 8l7-5 7 5M5 16l7 5 7-5" />
            </svg>
            Checklist ticket hoàn tất trong sprint — dùng để nghiệm thu cùng Mentor/Product Owner.
          </div>
          <div className="table-card">
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Ticket hoàn tất</th>
                    <th scope="col">Tiêu chí AC</th>
                    <th scope="col">Kết quả demo</th>
                    <th scope="col">Người làm</th>
                  </tr>
                </thead>
                <tbody>
                  {data.doneTickets.length === 0 && (
                    <tr>
                      <td colSpan={4} className="muted">
                        Chưa có ticket nào chuyển DONE trong sprint.
                      </td>
                    </tr>
                  )}
                  {data.doneTickets.map((ticket) => {
                    const allPassed = ticket.acTotal > 0 && ticket.acPassed === ticket.acTotal;
                    const pct = ticket.acTotal > 0 ? Math.round((ticket.acPassed / ticket.acTotal) * 100) : 0;
                    return (
                      <tr key={ticket.id}>
                        <td>
                          <div className="title">
                            <span className="code">{ticket.code}</span> · {ticket.title}
                          </div>
                        </td>
                        <td>
                          <div className="ac">
                            <span className="bar">
                              <i style={{ width: `${pct}%` }} />
                            </span>
                            <span>
                              AC {ticket.acPassed}/{ticket.acTotal}
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className={allPassed ? "chip emerald" : "chip amber"}>
                            {allPassed ? "Đạt" : ticket.acTotal === 0 ? "Thiếu AC" : "Chưa đủ AC"}
                          </span>
                        </td>
                        <td>{ticket.assigneeName ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "retro" && (
        <div role="tabpanel" id="panel-retro" aria-labelledby="tab-retro">
          {previous ? (
            <div className="action-banner">
              <span className="icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 11a8 8 0 0 0-14.7-3.6L4 9" />
                  <path d="M4 4v5h5" />
                  <path d="M4 13a8 8 0 0 0 14.7 3.6L20 15" />
                  <path d="M20 20v-5h-5" />
                </svg>
              </span>
              <div className="ab-body">
                <div className="ab-label">Action Item sprint trước</div>
                <div className="ab-title">
                  {previous.title} · Phụ trách: {previous.ownerName}
                </div>
              </div>
              <div className="ab-result">
                <span className={previousMeta?.tone ? `chip ${previousMeta.tone}` : "chip"}>
                  {previousMeta?.label}
                </span>
              </div>
            </div>
          ) : (
            <div className="demo-note">Sprint trước chưa có Action Item để kiểm chứng.</div>
          )}

          <div className="tools">
            <span className="hint">
              Mỗi người tối đa {data.maxVotes} phiếu · bạn đã dùng {data.votesUsed}/{data.maxVotes}
            </span>
          </div>

          <div className="retro-grid">
            {COLUMNS.map((column) => {
              const cards = data.cards.filter((card) => card.column === column.key);
              return (
                <div className="rcol" key={column.key}>
                  <div className="rcol-head">
                    <h2>
                      <span className="dot" style={{ background: column.color }} />
                      {column.label}
                    </h2>
                    <span className="count">{cards.length}</span>
                  </div>
                  {cards.map((card) => (
                    <article className={`rcard${card.votedByMe ? " is-voted" : ""}`} key={card.id}>
                      {card.text}
                      <div className="rcard-foot">
                        <span className="who">
                          <span className="avatar sm">{card.authorInitials}</span>
                          {card.authorName}
                        </span>
                        <VoteButton card={card} votesUsed={data.votesUsed} maxVotes={data.maxVotes} />
                      </div>
                    </article>
                  ))}
                  <AddCardForm retroId={data.retroId} column={column.key} />
                </div>
              );
            })}
          </div>

          {data.currentActionItem ? (
            <ActionItemCard item={data.currentActionItem} label="Action Item đã chốt" />
          ) : data.canManage ? (
            <div className="panel">
              <div className="panel-head">
                <h2>Chốt Action Item cho sprint tới</h2>
                <span className="chip amber">Bắt buộc đúng 1 mục</span>
              </div>
              <ActionItemForm data={data} />
            </div>
          ) : (
            <div className="demo-note">
              Chỉ Scrum Master, Leader hoặc Product Owner được chốt Action Item. Bạn vẫn có thể thêm thẻ và bỏ phiếu.
            </div>
          )}
        </div>
      )}
      {excelOpen && (
        <ExcelImportDialog
          kind="retro"
          projectId={data.projectId}
          onClose={() => setExcelOpen(false)}
        />
      )}
    </>
  );
}
