import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { addRetroCard } from "@/lib/domain/retro";

export async function POST(request: Request) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const body = await readJson<{ retroId?: string; column?: string | null; text?: string | null }>(request);
    if (!body.retroId) return NextResponse.json({ error: "Thiếu phiên Retro." }, { status: 400 });

    const card = await addRetroCard({
      retroId: body.retroId,
      actorId: user.id,
      column: body.column,
      text: body.text,
    });
    return NextResponse.json({ ok: true, cardId: card.id });
  } catch (error) {
    return apiError(error);
  }
}
