import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { createSprint } from "@/lib/domain/sprints";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await params;
    const body = await readJson<{
      name?: string | null;
      goal?: string | null;
      startDate?: string | null;
      endDate?: string | null;
    }>(request);

    const sprint = await createSprint({
      projectId: id,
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
