import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { deleteProject, updateProject } from "@/lib/domain/projects";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await params;
    const body = await readJson<{
      name?: string | null;
      startDate?: string | null;
      endDate?: string | null;
      dailyTime?: string | null;
      weeklyTime?: string | null;
    }>(request);

    const project = await updateProject(id, user.id, {
      name: body.name,
      startDate: body.startDate,
      endDate: body.endDate,
      dailyTime: body.dailyTime,
      weeklyTime: body.weeklyTime,
    });
    return NextResponse.json({ ok: true, projectId: project.id, name: project.name });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await params;
    await deleteProject(id, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
