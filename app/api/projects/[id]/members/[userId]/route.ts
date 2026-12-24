import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { removeProjectMember, updateMemberRole } from "@/lib/domain/members";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; userId: string }> },
) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id, userId } = await params;
    const body = await readJson<{ role?: string | null }>(request);
    const membership = await updateMemberRole({
      projectId: id,
      actorId: user.id,
      memberId: userId,
      role: body.role,
    });
    return NextResponse.json({ ok: true, role: membership.role });
  } catch (error) {
    return apiError(error);
  }
}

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
