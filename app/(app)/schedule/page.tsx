import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getScheduleData } from "@/lib/domain/schedule-data";
import { getWorkspaceContext } from "@/lib/domain/workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Master Schedule",
};

function shortDate(dateStr: string): string {
  return `${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)}`;
}

export default async function SchedulePage() {
  const user = await requireUser();
  const context = await getWorkspaceContext(user.id);
  if (!context) redirect("/projects");
  const data = await getScheduleData(context);

  return (
    <div className="screen is-active">
      <header className="page-head">
        <div>
          <h1>Master Schedule</h1>
          <p className="sub">
            {data.projectName} · {data.activeSprintName} · Hôm nay {shortDate(data.today)}
          </p>
        </div>
        <div className="head-actions">
          <Link className="btn ghost" href="/backlog">
            Backlog &amp; Planning
          </Link>
          <Link className="btn ghost" href="/board">
            Sprint Board
          </Link>
        </div>
      </header>

      <div className="strip compact">
        <div className="goal">
          <span className="goal-dot" />
          <span>
            <strong>{data.activeSprintName}</strong> · {data.doneTickets}/{data.totalTickets} ticket đã hoàn thành
          </span>
        </div>
        <div className="metrics">
          <span>
            <b>{data.totalTickets - data.doneTickets}</b> ticket còn mở
          </span>
          <span>
            <b>{data.sprints.length}</b> sprint trong dự án
          </span>
        </div>
      </div>

      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="panel-head">
          <h2>Lộ trình các Sprint</h2>
          <span className="muted" style={{ fontSize: 11.5 }}>
            Tổng quan toàn bộ mốc thời gian của dự án
          </span>
        </div>
        <div className="sprint-timeline">
          {data.sprints.map((sprint) => (
            <div
              className={`sprint-timeline-item${sprint.isActive ? " is-active" : ""}`}
              key={sprint.id}
            >
              <div className="sprint-timeline-top">
                <strong>{sprint.name}</strong>
                <span
                  className={`chip ${
                    sprint.status === "ACTIVE"
                      ? "indigo"
                      : sprint.status === "COMPLETED"
                        ? "emerald"
                        : ""
                  }`}
                >
                  {sprint.statusLabel}
                </span>
              </div>
              <div className="sprint-timeline-range">
                {shortDate(sprint.startDate)}/{sprint.startDate.slice(0, 4)} →{" "}
                {shortDate(sprint.endDate)}/{sprint.endDate.slice(0, 4)}
              </div>
              <div className="sprint-timeline-meta">
                {sprint.doneCount}/{sprint.ticketCount} ticket hoàn thành
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="section-title">Lịch công việc theo ngày — {data.activeSprintName}</div>
      <div className="schedule-days">
        {data.days.map((day) => (
          <section
            className={`schedule-day${day.isToday ? " is-today" : ""}${day.isWeekend || day.isHoliday ? " is-off" : ""}`}
            key={day.date}
          >
            <div className="schedule-day-head">
              <div className="schedule-day-date">
                <span className="schedule-day-weekday">{day.weekday}</span>
                <strong>
                  {shortDate(day.date)}/{day.date.slice(0, 4)}
                </strong>
              </div>
              <div className="schedule-day-tags">
                {day.isToday && <span className="chip indigo">Hôm nay</span>}
                {day.isHoliday && <span className="chip amber">Ngày lễ</span>}
                {!day.isHoliday && day.isWeekend && <span className="chip">Cuối tuần</span>}
                <span className="chip">{day.tasks.length} việc</span>
              </div>
            </div>

            {day.tasks.length === 0 ? (
              <div className="schedule-empty">Không có công việc đến hạn</div>
            ) : (
              <div className="schedule-task-list">
                {day.tasks.map((task) => (
                  <article className="schedule-task" key={task.id}>
                    <div className="schedule-task-main">
                      <div className="schedule-task-title">
                        <span className="code">{task.code}</span>
                        <span>{task.title}</span>
                      </div>
                      <div className="schedule-task-meta">
                        <span>
                          {task.assignees.length > 0
                            ? task.assignees.map((assignee) => assignee.name).join(", ")
                            : "Chưa giao"}
                        </span>
                        <span>
                          AC {task.acPassed}/{task.acTotal}
                        </span>
                      </div>
                    </div>
                    <span className={`chip ${task.statusTone}`}>{task.statusLabel}</span>
                  </article>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>

      {data.unscheduled.length > 0 && (
        <section className="panel" style={{ marginTop: 14 }}>
          <div className="panel-head">
            <h2>Chưa đặt hạn</h2>
            <span className="count">{data.unscheduled.length}</span>
          </div>
          <div className="schedule-task-list">
            {data.unscheduled.map((task) => (
              <article className="schedule-task" key={task.id}>
                <div className="schedule-task-main">
                  <div className="schedule-task-title">
                    <span className="code">{task.code}</span>
                    <span>{task.title}</span>
                  </div>
                  <div className="schedule-task-meta">
                    <span>
                      {task.assignees.length > 0
                        ? task.assignees.map((assignee) => assignee.name).join(", ")
                        : "Chưa giao"}
                    </span>
                  </div>
                </div>
                <span className={`chip ${task.statusTone}`}>{task.statusLabel}</span>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
