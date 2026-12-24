import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { cookieOptions } from "@/lib/auth";
import { createProject } from "@/lib/domain/projects";
import { PROJECT_COOKIE, PROJECT_COOKIE_MAX_AGE } from "@/lib/projects";

export async function POST(request: Request) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const body = await readJson<{
      name?: string | null;
      startDate?: string | null;
      weeks?: number | string | null;
      dailyTime?: string | null;
      weeklyTime?: string | null;
      sprintGoal?: string | null;
    }>(request);

    const project = await createProject({
      actorId: user.id,
      name: body.name,
      startDate: body.startDate,
      weeks: body.weeks,
      dailyTime: body.dailyTime,
      weeklyTime: body.weeklyTime,
      sprintGoal: body.sprintGoal,
    });

    const response = NextResponse.json({ ok: true, projectId: project.id, name: project.name });
    response.cookies.set(PROJECT_COOKIE, project.id, {
      ...cookieOptions(),
      maxAge: PROJECT_COOKIE_MAX_AGE,
    });
    return response;
  } catch (error) {
    return apiError(error);
  }
}
