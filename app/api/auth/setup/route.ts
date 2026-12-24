import { NextResponse } from "next/server";
import { apiError, readJson } from "@/lib/api";
import { cookieOptions, createSessionToken, SESSION_COOKIE, sessionExpiry } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Thiết lập ban đầu: tạo tài khoản đầu tiên (Leader). Chỉ chạy khi DB chưa có người dùng. */
export async function POST(request: Request) {
  try {
    const userCount = await prisma.user.count();
    if (userCount > 0) {
      return NextResponse.json(
        { error: "Hệ thống đã có tài khoản. Hãy đăng nhập." },
        { status: 409 },
      );
    }

    const body = await readJson<{ name?: string; email?: string; password?: string }>(request);
    const name = (body.name ?? "").trim();
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (name.length < 2) return NextResponse.json({ error: "Cần nhập tên (ít nhất 2 ký tự)." }, { status: 400 });
    if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "Email không hợp lệ." }, { status: 400 });
    if (password.length < 6) return NextResponse.json({ error: "Mật khẩu cần ít nhất 6 ký tự." }, { status: 400 });

    const user = await prisma.user.create({
      data: { name, email, passwordHash: hashPassword(password) },
    });

    const id = createSessionToken();
    await prisma.appSession.create({ data: { id, userId: user.id, expiresAt: sessionExpiry() } });
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE, id, cookieOptions());
    return response;
  } catch (error) {
    return apiError(error);
  }
}
