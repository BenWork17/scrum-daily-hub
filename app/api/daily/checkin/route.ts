import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { checkInMember } from "@/lib/domain/daily";

export async function POST(request: Request) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const body = await readJson<{ projectId?: string; memberId?: string | null }>(request);
    if (!body.projectId) return NextResponse.json({ error: "Thiếu dự án." }, { status: 400 });

    const entry = await checkInMember({
      projectId: body.projectId,
      actorId: user.id,
      memberId: body.memberId ?? null,
    });
    return NextResponse.json({ ok: true, entryId: entry.id });
  } catch (error) {
    return apiError(error);
  }
}
