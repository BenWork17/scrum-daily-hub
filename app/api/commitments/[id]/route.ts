import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { deleteCommitment } from "@/lib/domain/commitments";
import { updateCommitment } from "@/lib/domain/issues";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await params;
    const body = await readJson<{
      action?: "ACCEPT" | "APPROVE_EXTENSION" | "REJECT_EXTENSION" | null;
      status?: string | null;
      title?: string | null;
      dueDate?: string | null;
      targetTime?: string | null;
    }>(request);

    const commitment = await updateCommitment(id, user.id, {
      action: body.action,
      status: body.status,
      title: body.title,
      dueDate: body.dueDate,
      targetTime: body.targetTime,
    });
    return NextResponse.json({ ok: true, commitmentId: commitment.id });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await params;
    await deleteCommitment(id, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
