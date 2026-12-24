import { NextResponse } from "next/server";
import { apiError, getApiUser, unauthorized } from "@/lib/api";
import { toggleRetroVote } from "@/lib/domain/retro";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await params;
    const result = await toggleRetroVote(id, user.id);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return apiError(error);
  }
}
