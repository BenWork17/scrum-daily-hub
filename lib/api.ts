import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { DomainError } from "@/lib/domain/errors";

export async function getApiUser() {
  return getCurrentUser();
}

export function unauthorized() {
  return NextResponse.json({ error: "Bạn cần đăng nhập." }, { status: 401 });
}

export function apiError(error: unknown) {
  if (error instanceof DomainError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(error);
  return NextResponse.json({ error: "Có lỗi xảy ra, vui lòng thử lại." }, { status: 500 });
}

export async function readJson<T = Record<string, unknown>>(request: Request): Promise<T> {
  try {
    const data = await request.json();
    return (data ?? {}) as T;
  } catch {
    return {} as T;
  }
}
