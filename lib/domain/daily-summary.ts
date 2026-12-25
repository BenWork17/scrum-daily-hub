import type { DailyBoardData } from "@/lib/domain/daily-data";

export function formatMentorDailySummary(data: DailyBoardData, shareUrl: string): string {
  const hasBlocker = data.members.some((m) =>
    m.issues.some((i) => i.severity === "BLOCKER")
  );
  const overallStatus = hasBlocker
    ? `Có blocker (${data.stats.issues} vấn đề đang mở)`
    : data.stats.issues > 0
      ? `Đang theo dõi ${data.stats.issues} vấn đề`
      : "Đúng tiến độ";

  const lines: string[] = [
    `📋 [DAILY] ${data.projectName} — ${data.sprintName} | ${data.dateLabel}`,
    `🔗 Xem chi tiết: ${shareUrl}`,
    "",
    "1️⃣ Tổng quan hôm nay",
    `• Quân số: ${data.stats.attendance}/${data.stats.memberCount} check-in | Cam kết hôm nay: ${data.stats.commitments} việc`,
    `• Trạng thái chung: ${overallStatus}`,
    "",
    "2️⃣ Việc của team hôm nay",
  ];

  if (data.members.length === 0) {
    lines.push("• Chưa có thành viên");
  } else {
    for (const member of data.members) {
      const doneText =
        member.done.length > 0
          ? member.done.map((d) => (d.code ? `[${d.code}] ${d.title}` : d.title)).join("; ")
          : "Chưa có";
      const todoText =
        member.commitments.length > 0
          ? member.commitments
              .map((c) => {
                const prefix = c.status === "COMPLETED" ? "[x] " : "";
                const time = c.targetTime ? ` (mục tiêu ${c.targetTime})` : "";
                return `${prefix}${c.title}${time}`;
              })
              .join("; ")
          : "Chưa giao việc";

      lines.push(`• ${member.name} (${member.roleLabel}):`);
      lines.push(`  - Đã xong (hôm qua): ${doneText}`);
      lines.push(`  - Hôm nay làm: ${todoText}`);
    }
  }

  lines.push("", "3️⃣ Rủi ro (chưa xảy ra — đang theo dõi)");
  const riskLines: string[] = [];
  for (const member of data.members) {
    for (const risk of member.risks) {
      riskLines.push(
        `• ${risk.title} — Hướng xử lý: ${risk.mitigationPlan} (Owner: ${member.name})`
      );
    }
  }
  if (riskLines.length === 0) {
    lines.push("• Không có rủi ro mới");
  } else {
    lines.push(...riskLines);
  }

  lines.push("", "4️⃣ Vấn đề / Blocker (đã xảy ra — cần lưu ý hoặc nhờ mentor hỗ trợ)");
  const issueLines: string[] = [];
  for (const member of data.members) {
    for (const issue of member.issues) {
      const cause = issue.rootCause || "Đang cập nhật";
      const plan = issue.actionPlan || "Đang xử lý";
      issueLines.push(
        `• [${issue.severity}] ${issue.title} — Nguyên nhân: ${cause} | Hướng xử lý: ${plan} (Owner: ${member.name})`
      );
    }
  }
  if (issueLines.length === 0) {
    lines.push("• Không có");
  } else {
    lines.push(...issueLines);
  }

  return lines.join("\n");
}
