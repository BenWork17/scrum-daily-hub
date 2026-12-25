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
      dueDate?: string | null;
      targetTime?: string | null;
      ticketId?: string | null;
      createBoardTask?: boolean;
    }>(request);
    if (!body.projectId || !body.ownerId) {
      return NextResponse.json({ error: "Thiếu dự án hoặc thành viên." }, { status: 400 });
    }

    const commitment = await createCommitment({
      projectId: body.projectId,
      actorId: user.id,
      ownerId: body.ownerId,
      title: body.title,
      dueDate: body.dueDate,
      targetTime: body.targetTime,
      ticketId: body.ticketId,
      createBoardTask: Boolean(body.createBoardTask),
    });
    return NextResponse.json({
      ok: true,
      commitmentId: commitment.id,
      ticketId: commitment.ticketId,
    });
  } catch (error) {
    return apiError(error);
  }
}
