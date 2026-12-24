import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BacklogView } from "@/components/BacklogView";
import { requireUser } from "@/lib/auth";
import { getBacklogData } from "@/lib/domain/backlog-data";
import { getWorkspaceContext } from "@/lib/domain/workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Backlog & Planning",
};

export default async function BacklogPage() {
  const user = await requireUser();
  const context = await getWorkspaceContext(user.id);
  if (!context) redirect("/projects");
  const data = await getBacklogData(context);

  return (
    <div className="screen is-active">
      <BacklogView data={data} />
    </div>
  );
}
