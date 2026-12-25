import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { createRisk } from "@/lib/domain/risks";

export async function POST(request: Request) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const body = await readJson<{
      projectId?: string;
      sprintId?: string | null;
      ownerId?: string | null;
      ticketId?: string | null;
      commitmentId?: string | null;
      requestedDueDate?: string | null;
      title?: string | null;
      mitigationPlan?: string | null;
      probability?: string | null;
      impact?: string | null;
      triggerCondition?: string | null;
    }>(request);

    if (!body.projectId) return NextResponse.json({ error: "Thiếu dự án." }, { status: 400 });

    const risk = await createRisk({
      projectId: body.projectId,
      sprintId: body.sprintId ?? null,
      actorId: user.id,
      ownerId: body.ownerId,
      ticketId: body.ticketId ?? null,
      commitmentId: body.commitmentId ?? null,
      requestedDueDate: body.requestedDueDate ?? null,
      title: body.title,
      mitigationPlan: body.mitigationPlan,
      probability: body.probability,
      impact: body.impact,
      triggerCondition: body.triggerCondition,
    });
    return NextResponse.json({ ok: true, riskId: risk.id });
  } catch (error) {
    return apiError(error);
  }
}
