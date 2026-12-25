import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { reorderBoardTickets } from "@/lib/domain/tickets";

export async function PATCH(request: Request) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const body = await readJson<{
      projectId?: string;
      sprintId?: string;
      ticketId?: string;
      targetStatus?: string;
      orderedTicketIds?: string[];
    }>(request);

    if (!body.projectId || !body.sprintId || !body.ticketId || !body.targetStatus) {
      return NextResponse.json({ error: "Thiếu thông tin sắp xếp ticket." }, { status: 400 });
    }

    const result = await reorderBoardTickets({
      projectId: body.projectId,
      sprintId: body.sprintId,
      actorId: user.id,
      ticketId: body.ticketId,
      targetStatus: body.targetStatus,
      orderedTicketIds: Array.isArray(body.orderedTicketIds) ? body.orderedTicketIds : [],
    });
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error);
  }
}
