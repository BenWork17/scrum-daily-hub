import { NextResponse } from "next/server";
import { apiError, getApiUser, unauthorized } from "@/lib/api";
import { removeProjectMember } from "@/lib/domain/members";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; userId: string }> },
) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id, userId } = await params;
    const result = await removeProjectMember({
      projectId: id,
      actorId: user.id,
      memberId: userId,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return apiError(error);
  }
}
