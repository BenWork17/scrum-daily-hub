import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { updateTicket } from "@/lib/domain/tickets";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await params;
    const body = await readJson<{
      status?: string | null;
      prUrl?: string | null;
      prStatus?: string | null;
      prOpenedAt?: string | null;
      addAc?: string | null;
      passedAcId?: string | null;
      passed?: boolean | null;
    }>(request);

    const ticket = await updateTicket(id, user.id, {
      status: body.status,
      prUrl: body.prUrl,
      prStatus: body.prStatus,
      prOpenedAt: body.prOpenedAt,
      addAc: body.addAc,
      passedAcId: body.passedAcId,
      passed: body.passed,
    });
    return NextResponse.json({ ok: true, ticketId: ticket.id });
  } catch (error) {
    return apiError(error);
  }
}
