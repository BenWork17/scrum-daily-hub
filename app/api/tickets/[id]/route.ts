import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { deleteTicket, updateTicket, type AcceptanceCriterionInput } from "@/lib/domain/tickets";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await params;
    const body = await readJson<{
      status?: string | null;
      title?: string | null;
      description?: string | null;
      type?: string | null;
      assigneeId?: string | null;
      assigneeIds?: string[] | null;
      sprintId?: string | null;
      targetDueDate?: string | null;
      prUrl?: string | null;
      prStatus?: string | null;
      prOpenedAt?: string | null;
      acceptanceCriteria?: AcceptanceCriterionInput[] | string | null;
      addAc?: string | null;
      passedAcId?: string | null;
      passed?: boolean | null;
    }>(request);

    const ticket = await updateTicket(id, user.id, {
      status: body.status,
      title: body.title,
      description: body.description,
      type: body.type,
      assigneeId: body.assigneeId === undefined ? undefined : body.assigneeId,
      assigneeIds: body.assigneeIds === undefined ? undefined : body.assigneeIds,
      sprintId: body.sprintId === undefined ? undefined : body.sprintId,
      targetDueDate: body.targetDueDate === undefined ? undefined : body.targetDueDate,
      prUrl: body.prUrl,
      prStatus: body.prStatus,
      prOpenedAt: body.prOpenedAt,
      acceptanceCriteria: body.acceptanceCriteria,
      addAc: body.addAc,
      passedAcId: body.passedAcId,
      passed: body.passed,
    });
    return NextResponse.json({ ok: true, ticketId: ticket.id, code: ticket.code });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await params;
    await deleteTicket(id, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
