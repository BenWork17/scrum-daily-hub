import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { createTicket } from "@/lib/domain/tickets";

export async function POST(request: Request) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const body = await readJson<{
      projectId?: string;
      title?: string | null;
      description?: string | null;
      type?: string | null;
      points?: number | null;
      sprintId?: string | null;
      assigneeId?: string | null;
      targetDueDate?: string | null;
      acceptanceCriteria?: string[] | string | null;
    }>(request);

    if (!body.projectId) return NextResponse.json({ error: "Thiếu dự án." }, { status: 400 });

    const ticket = await createTicket({
      projectId: body.projectId,
      actorId: user.id,
      title: body.title,
      description: body.description,
      type: body.type,
      points: body.points,
      sprintId: body.sprintId ?? null,
      assigneeId: body.assigneeId ?? null,
      targetDueDate: body.targetDueDate ?? null,
      acceptanceCriteria: body.acceptanceCriteria ?? null,
    });
    return NextResponse.json({ ok: true, ticketId: ticket.id, code: ticket.code });
  } catch (error) {
    return apiError(error);
  }
}
