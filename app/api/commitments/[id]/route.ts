import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { updateCommitment } from "@/lib/domain/issues";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await params;
    const body = await readJson<{
      status?: string | null;
      title?: string | null;
      targetTime?: string | null;
    }>(request);

    const commitment = await updateCommitment(id, user.id, {
      status: body.status,
      title: body.title,
      targetTime: body.targetTime,
    });
    return NextResponse.json({ ok: true, commitmentId: commitment.id });
  } catch (error) {
    return apiError(error);
  }
}
