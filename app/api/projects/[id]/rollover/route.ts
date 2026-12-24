import { NextResponse } from "next/server";
import { apiError, getApiUser, unauthorized } from "@/lib/api";
import { canManageDaily, getMembership } from "@/lib/domain/rbac";
import { runDayRollover } from "@/lib/domain/rollover";
import { getActiveSprint } from "@/lib/domain/sprints";
import { prisma } from "@/lib/prisma";
import { currentWorkDate } from "@/lib/working-time";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await params;

    const membership = await getMembership(user.id, id);
    if (!membership) return NextResponse.json({ error: "Bạn không phải thành viên dự án." }, { status: 403 });

    const project = await prisma.project.findUnique({ where: { id }, include: { holidays: true } });
    if (!project) return NextResponse.json({ error: "Không tìm thấy dự án." }, { status: 404 });

    const holidays = new Set(project.holidays.map((h) => h.date));
    const today = currentWorkDate(new Date(), holidays);
    const sprint = await getActiveSprint(id, today);
    if (!sprint) return NextResponse.json({ error: "Chưa có sprint đang chạy." }, { status: 400 });

    const allowed = await canManageDaily(user.id, id, sprint.id);
    if (!allowed) {
      return NextResponse.json(
        { error: "Chỉ Scrum Master, Leader hoặc Product Owner được chốt ngày." },
        { status: 403 },
      );
    }

    const result = await runDayRollover(id, today);
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error);
  }
}
