import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { materializeRisk } from "@/lib/domain/issues";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await params;
    const body = await readJson<{
      severity?: string | null;
      helperId?: string | null;
      actionPlan?: string | null;
    }>(request);

    const issue = await materializeRisk({
      riskId: id,
      actorId: user.id,
      severity: body.severity,
      helperId: body.helperId ?? null,
      actionPlan: body.actionPlan,
    });
    return NextResponse.json({ ok: true, issueId: issue.id });
  } catch (error) {
    return apiError(error);
  }
}
