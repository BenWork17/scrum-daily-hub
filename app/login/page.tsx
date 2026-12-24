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
  const user = await getCurrentUser();
  if (user) redirect("/daily");

  const users = await prisma.user.findMany({
    select: { id: true, name: true, email: true, jobTitle: true },
    orderBy: { createdAt: "asc" },
  });

  return <LoginForm users={users} demosEnabled={process.env.ALLOW_DEV_SWITCH !== "0"} />;
}
