import type { DailyBoardData, DailyCommitment, DailyMember } from "@/lib/domain/daily-data";

function shortDate(dateStr: string): string {
  return `${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)}`;
}

function acceptedToday(member: DailyMember): DailyCommitment[] {
  return member.commitments.filter(
    (c) => c.status === "COMPLETED" || c.acceptanceStatus === "ACCEPTED",
  );
}

export function formatMentorDailySummary(data: DailyBoardData, shareUrl: string): string {
  const acceptedByMember = new Map<string, DailyCommitment[]>();
  let acceptedTotal = 0;
  let doneTotal = 0;

  for (const member of data.members) {
    const items = acceptedToday(member);
    acceptedByMember.set(member.id, items);
    acceptedTotal += items.length;
    doneTotal += items.filter((c) => c.status === "COMPLETED").length;
  }
  const openTotal = Math.max(0, acceptedTotal - doneTotal);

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
    `• Quân số: ${data.stats.attendance}/${data.stats.memberCount} check-in | Việc Dev đã nhận hôm nay: ${acceptedTotal} việc (${doneTotal} xong, ${openTotal} chưa xong)`,
    `• Trạng thái chung: ${overallStatus}`,
    "",
    "2️⃣ Việc của team hôm nay (chỉ tính việc Dev đã nhận)",
  ];

  if (data.members.length === 0) {
    lines.push("• Chưa có thành viên");
  } else {
    for (const member of data.members) {
      const doneYesterday =
        member.done.length > 0
          ? member.done.map((d) => (d.code ? `[${d.code}] ${d.title}` : d.title)).join("; ")
          : "Chưa có";

      const accepted = acceptedByMember.get(member.id) ?? [];
      const todayText =
        accepted.length > 0
          ? accepted
              .map((c) => {
                const tag = c.status === "COMPLETED" ? "[Đã xong]" : "[Chưa xong]";
                const due = c.isMultiDay ? ` (hạn ${shortDate(c.dueDate)})` : "";
                return `${tag} ${c.title}${due}`;
              })
              .join("; ")
          : "Chưa nhận việc nào trong hôm nay";

      lines.push(`• ${member.name} (${member.roleLabel}):`);
      lines.push(`  - Đã xong (hôm qua): ${doneYesterday}`);
      lines.push(`  - Hôm nay làm: ${todayText}`);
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
