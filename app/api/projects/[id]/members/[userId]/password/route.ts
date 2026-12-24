import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { apiError, getApiUser, unauthorized } from "@/lib/api";
import { SESSION_COOKIE } from "@/lib/auth";
import { resetMemberPassword } from "@/lib/domain/members";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string; userId: string }> },
) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id, userId } = await params;

    const store = await cookies();
    const currentSessionId = store.get(SESSION_COOKIE)?.value ?? null;

    const result = await resetMemberPassword({
      projectId: id,
      actorId: user.id,
      memberId: userId,
      keepSessionId: user.id === userId ? currentSessionId : null,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return apiError(error);
  }
}
