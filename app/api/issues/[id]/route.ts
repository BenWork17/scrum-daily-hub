import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { updateIssue } from "@/lib/domain/issues";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await params;
    const body = await readJson<{
      rootCause?: string | null;
      actionPlan?: string | null;
      helperId?: string | null;
      severity?: string | null;
      status?: string | null;
    }>(request);

    const updated = await updateIssue(id, user.id, {
      rootCause: body.rootCause,
      actionPlan: body.actionPlan,
      helperId: body.helperId,
      severity: body.severity,
      status: body.status,
    });
    return NextResponse.json({ ok: true, issueId: updated.id });
  } catch (error) {
    return apiError(error);
  }
}
