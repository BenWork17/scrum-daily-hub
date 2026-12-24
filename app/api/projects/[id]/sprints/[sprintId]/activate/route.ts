import { NextResponse } from "next/server";
import { apiError, getApiUser, unauthorized } from "@/lib/api";
import { activateSprint } from "@/lib/domain/sprints";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string; sprintId: string }> },
) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id, sprintId } = await params;
    const sprint = await activateSprint({ projectId: id, sprintId, actorId: user.id });
    return NextResponse.json({ ok: true, sprintId: sprint.id, name: sprint.name });
  } catch (error) {
    return apiError(error);
  }
}
