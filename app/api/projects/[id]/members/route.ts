import { NextResponse } from "next/server";
import { apiError, getApiUser, readJson, unauthorized } from "@/lib/api";
import { addProjectMember } from "@/lib/domain/members";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();
    const { id } = await params;
    const body = await readJson<{
      email?: string | null;
      name?: string | null;
      role?: string | null;
      password?: string | null;
    }>(request);

    const result = await addProjectMember({
      projectId: id,
      actorId: user.id,
      email: body.email,
      name: body.name,
      role: body.role,
      password: body.password,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return apiError(error);
  }
}
