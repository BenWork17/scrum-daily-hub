import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { updateAccount } from "@/lib/domain/account";

export async function PATCH(request: Request) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const body = await readJson<{ name?: string | null; email?: string | null; jobTitle?: string | null }>(
      request,
    );

    const updated = await updateAccount(user.id, {
      name: body.name,
      email: body.email,
      jobTitle: body.jobTitle,
    });

    return NextResponse.json({
      ok: true,
      user: {
        name: updated.name,
        email: updated.email,
        jobTitle: updated.jobTitle,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
