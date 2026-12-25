import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { updateRiskStatus } from "@/lib/domain/risks";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await context.params;
    const body = await readJson<{ status?: string | null }>(request);
    const updated = await updateRiskStatus(id, user.id, body.status);
    return NextResponse.json({ ok: true, id: updated.id, status: updated.status });
  } catch (error) {
    return apiError(error);
  }
}
