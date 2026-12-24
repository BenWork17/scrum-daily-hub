import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { deleteSprint, updateSprint } from "@/lib/domain/sprints";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; sprintId: string }> },
) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id, sprintId } = await params;
    const body = await readJson<{
      name?: string | null;
      goal?: string | null;
      startDate?: string | null;
      endDate?: string | null;
    }>(request);

    const sprint = await updateSprint({
      projectId: id,
      sprintId,
      actorId: user.id,
      name: body.name,
      goal: body.goal,
      startDate: body.startDate,
      endDate: body.endDate,
    });
    return NextResponse.json({ ok: true, sprintId: sprint.id, name: sprint.name });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; sprintId: string }> },
) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id, sprintId } = await params;
    await deleteSprint({ projectId: id, sprintId, actorId: user.id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
