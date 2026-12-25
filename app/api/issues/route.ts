import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { createUnplannedIssue } from "@/lib/domain/issues";

export async function POST(request: Request) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const body = await readJson<{
      projectId?: string;
      sprintId?: string | null;
      ownerId?: string | null;
      ticketId?: string | null;
      title?: string | null;
      severity?: string | null;
      helperId?: string | null;
      actionPlan?: string | null;
      rootCause?: string | null;
    }>(request);

    if (!body.projectId) return NextResponse.json({ error: "Thiếu dự án." }, { status: 400 });

    const issue = await createUnplannedIssue({
      projectId: body.projectId,
      sprintId: body.sprintId ?? null,
      actorId: user.id,
      ownerId: body.ownerId,
      ticketId: body.ticketId ?? null,
      title: body.title,
      severity: body.severity,
      helperId: body.helperId ?? null,
      actionPlan: body.actionPlan,
      rootCause: body.rootCause,
    });
    return NextResponse.json({ ok: true, issueId: issue.id });
  } catch (error) {
    return apiError(error);
  }
}
