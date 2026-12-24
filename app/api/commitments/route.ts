import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { createCommitment } from "@/lib/domain/commitments";

export async function POST(request: Request) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const body = await readJson<{
      projectId?: string;
      ownerId?: string;
      title?: string | null;
      targetTime?: string | null;
    }>(request);
    if (!body.projectId || !body.ownerId) {
      return NextResponse.json({ error: "Thiếu dự án hoặc thành viên." }, { status: 400 });
    }

    const commitment = await createCommitment({
      projectId: body.projectId,
      actorId: user.id,
      ownerId: body.ownerId,
      title: body.title,
      targetTime: body.targetTime,
    });
    return NextResponse.json({ ok: true, commitmentId: commitment.id });
  } catch (error) {
    return apiError(error);
  }
}
