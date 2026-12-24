import { NextResponse } from "next/server";
import { cookieOptions, createSessionToken, SESSION_COOKIE, sessionExpiry } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { apiError, readJson } from "@/lib/api";

export async function POST(request: Request) {
  try {
    const body = await readJson<{ email?: string; password?: string }>(request);
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (!email || !password) {
      return NextResponse.json({ error: "Cần nhập email và mật khẩu." }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ error: "Email hoặc mật khẩu không đúng." }, { status: 401 });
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
