import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { finalizeActionItem } from "@/lib/domain/retro";

export async function POST(request: Request) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const body = await readJson<{
      sprintId?: string;
      title?: string | null;
      ownerId?: string | null;
      verificationMetric?: string | null;
    }>(request);
    if (!body.sprintId) return NextResponse.json({ error: "Thiếu sprint." }, { status: 400 });

    const result = await finalizeActionItem({
      sprintId: body.sprintId,
      actorId: user.id,
      title: body.title,
      ownerId: body.ownerId,
      verificationMetric: body.verificationMetric,
    });
    return NextResponse.json({
      ok: true,
      actionItemId: result.actionItem.id,
      ticketCode: result.improvementTicket?.code ?? null,
    });
  } catch (error) {
    return apiError(error);
  }
}
