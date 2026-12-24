import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE = "scrum_session";
const SESSION_DAYS = 7;

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  jobTitle: string | null;
};

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const store = await cookies();
  const sid = store.get(SESSION_COOKIE)?.value;
  if (!sid) return null;
  const session = await prisma.appSession.findUnique({
    where: { id: sid },
    include: { user: true },
  });
  if (!session || session.expiresAt.getTime() < Date.now()) return null;
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    jobTitle: session.user.jobTitle,
  };
}

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export function createSessionToken(): string {
  return randomBytes(24).toString("hex");
}

export function sessionExpiry(): Date {
  return new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
}

export function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    // Bật COOKIE_SECURE=1 khi chạy sau HTTPS; local/demo qua HTTP vẫn đăng nhập được.
    secure: process.env.COOKIE_SECURE === "1",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}
