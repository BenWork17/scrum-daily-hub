import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { SESSION_COOKIE } from "@/lib/auth";
import { changePassword } from "@/lib/domain/account";

export async function POST(request: Request) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const body = await readJson<{ currentPassword?: string | null; newPassword?: string | null }>(
      request,
    );

    const store = await cookies();
    const currentSessionId = store.get(SESSION_COOKIE)?.value ?? null;

    await changePassword(user.id, {
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
      keepSessionId: currentSessionId,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
