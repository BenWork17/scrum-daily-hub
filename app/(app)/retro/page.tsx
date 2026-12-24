import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RetroView } from "@/components/RetroView";
import { requireUser } from "@/lib/auth";
import { getRetroData } from "@/lib/domain/retro-data";
import { getWorkspaceContext } from "@/lib/domain/workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Demo & Retro",
};

export default async function RetroPage() {
  const user = await requireUser();
  const context = await getWorkspaceContext(user.id);
  if (!context) redirect("/projects");
  const data = await getRetroData(context);

  return (
    <div className="screen is-active">
      <RetroView data={data} />
    </div>
  );
}
