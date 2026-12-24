import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { cookieOptions } from "@/lib/auth";
import { getMembership } from "@/lib/domain/rbac";
import { PROJECT_COOKIE, PROJECT_COOKIE_MAX_AGE } from "@/lib/projects";

/** Chọn dự án đang làm việc (lưu vào cookie). */
export async function POST(request: Request) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const body = await readJson<{ projectId?: string }>(request);
    if (!body.projectId) return NextResponse.json({ error: "Thiếu dự án." }, { status: 400 });

    const membership = await getMembership(user.id, body.projectId);
    if (!membership) {
      return NextResponse.json({ error: "Bạn không thuộc dự án này." }, { status: 403 });
    }

    const response = NextResponse.json({ ok: true });
    response.cookies.set(PROJECT_COOKIE, body.projectId, {
      ...cookieOptions(),
      maxAge: PROJECT_COOKIE_MAX_AGE,
    });
    return response;
  } catch (error) {
    return apiError(error);
  }
}
