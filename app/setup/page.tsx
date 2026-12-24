import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SetupForm } from "./SetupForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Thiết lập ban đầu",
};

export default async function SetupPage() {
  const userCount = await prisma.user.count();
  if (userCount > 0) redirect("/login");

  const user = await getCurrentUser();
  if (user) redirect("/projects");

  return <SetupForm />;
}
