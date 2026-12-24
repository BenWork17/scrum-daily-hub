import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Đăng nhập",
};

export default async function LoginPage() {
  const userCount = await prisma.user.count();
  if (userCount === 0) redirect("/setup");

  const user = await getCurrentUser();
  if (user) redirect("/daily");

  return <LoginForm />;
}
