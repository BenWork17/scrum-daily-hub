import type { DailyBoardData, DailyCommitment, DailyMember } from "@/lib/domain/daily-data";

function acceptedToday(member: DailyMember): DailyCommitment[] {
  const items = member.commitments.filter(
    (c) => c.status === "COMPLETED" || c.acceptanceStatus === "ACCEPTED",
  );
  return [...items].sort((a, b) => {
    const doneA = a.status === "COMPLETED" ? 0 : 1;
    const doneB = b.status === "COMPLETED" ? 0 : 1;
    if (doneA !== doneB) return doneA - doneB;
    return a.title.localeCompare(b.title, "vi");
  });
}

function shortLabel(commitment: DailyCommitment): string {
  const bracket = /^(\[[^\]]+\])/.exec(commitment.title.trim());
  if (bracket) return bracket[1];
  if (commitment.code) return `[${commitment.code}]`;
  return commitment.title.trim();
}

/**
 * Báo cáo Daily gọn để Leader nộp cho Project Owner / Mentor.
 * Chỉ tính các công việc Dev đã nhận (ACCEPTED/COMPLETED), bỏ qua việc Lead giao nhưng Dev chưa nhận.
 */
export function formatMentorDailySummary(data: DailyBoardData, _shareUrl?: string): string {
  const acceptedByMember = new Map<string, DailyCommitment[]>();
  let acceptedTotal = 0;

  for (const member of data.members) {
    const items = acceptedToday(member);
    acceptedByMember.set(member.id, items);
    acceptedTotal += items.length;
  }

  const hasBlocker = data.members.some((m) =>
    m.issues.some((i) => i.severity === "BLOCKER"),
  );
  const overallStatus = hasBlocker
    ? `Có blocker (${data.stats.issues} vấn đề đang mở)`
    : data.stats.issues > 0
      ? `Đang theo dõi ${data.stats.issues} vấn đề`
      : "Đúng tiến độ";

  const lines: string[] = [
    `📋 [DAILY] ${data.projectName} — ${data.sprintName} | ${data.dateLabel}`,
    "1️⃣ Tổng quan hôm nay",
    `• Quân số: ${data.stats.attendance}/${data.stats.memberCount} check-in | Cam kết hôm nay: ${acceptedTotal} việc`,
    `• Trạng thái chung: ${overallStatus}`,
    "",
    "2️⃣ Việc của team hôm nay",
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
                const label = shortLabel(c);
                return c.status === "COMPLETED" ? `[x] ${label}` : label;
              })
              .join(" ; ")
          : "Chưa nhận việc nào trong hôm nay";

      lines.push(`• ${member.name} (${member.roleLabel}):`);
      lines.push(`  - Đã xong (hôm qua): ${doneYesterday}`);
      lines.push(`  - Hôm nay làm: ${todayText}`);
    }
  }

  lines.push("3️⃣ Rủi ro");
  const riskLines: string[] = [];
  for (const member of data.members) {
    for (const risk of member.risks) {
      riskLines.push(
        `• ${risk.title} — Hướng xử lý: ${risk.mitigationPlan} (Owner: ${member.name})`,
      );
    }
  }
  if (riskLines.length === 0) {
    lines.push("• N/a");
  } else {
    lines.push(...riskLines);
  }

  lines.push("4️⃣ Vấn đề / Blocker");
  const issueLines: string[] = [];
  for (const member of data.members) {
    for (const issue of member.issues) {
      const cause = issue.rootCause || "Đang cập nhật";
      const plan = issue.actionPlan || "Đang xử lý";
      issueLines.push(
        `• [${issue.severity}] ${issue.title} — Nguyên nhân: ${cause} | Hướng xử lý: ${plan} (Owner: ${member.name})`,
      );
    }
  }
  if (issueLines.length === 0) {
    lines.push("• N/a");
  } else {
    lines.push(...issueLines);
  }

  if (data.mentorName) {
    const org = data.mentorTitle?.trim() || "KDN.DEV";
    lines.push("cc: ");
    lines.push(`${data.mentorName} (${org})`);
  }

  return lines.join("\n");
}
