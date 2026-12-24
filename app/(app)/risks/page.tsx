import type { Metadata } from "next";
import { RisksView } from "@/components/RisksView";
import { requireUser } from "@/lib/auth";
import { getRisksData } from "@/lib/domain/risks-data";
import { getWorkspaceContext } from "@/lib/domain/workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Rủi ro & Vấn đề",
};

export default async function RisksPage() {
  const user = await requireUser();
  const context = await getWorkspaceContext(user.id);
  if (!context) return null;
  const data = await getRisksData(context);

  return (
    <div className="screen is-active">
      <RisksView data={data} />
    </div>
  );
}
