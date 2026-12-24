import { NextResponse } from "next/server";
import { cookieOptions, createSessionToken, SESSION_COOKIE, sessionExpiry } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiError, readJson } from "@/lib/api";

/** Đổi nhanh người dùng demo. Chỉ dùng cho môi trường local/demo. */
export async function POST(request: Request) {
  try {
    if (process.env.ALLOW_DEV_SWITCH === "0") {
      return NextResponse.json({ error: "Chế độ đổi người dùng nhanh đang tắt." }, { status: 403 });
    }
    const body = await readJson<{ userId?: string }>(request);
    if (!body.userId) {
      return NextResponse.json({ error: "Thiếu người dùng." }, { status: 400 });
    }
    const user = await prisma.user.findUnique({ where: { id: body.userId } });
    if (!user) {
      return NextResponse.json({ error: "Không tìm thấy người dùng." }, { status: 404 });
    }

    const id = createSessionToken();
    await prisma.appSession.create({ data: { id, userId: user.id, expiresAt: sessionExpiry() } });
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE, id, cookieOptions());
    return response;
  } catch (error) {
    return apiError(error);
  }
}
