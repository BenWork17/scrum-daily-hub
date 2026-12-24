import type { Metadata } from "next";
import { cookies } from "next/headers";
import {
  ProjectsView,
  type ProjectSummary,
  type SelectedProjectDetails,
} from "@/components/ProjectsView";
import { requireUser } from "@/lib/auth";
import { canManageDaily } from "@/lib/domain/rbac";
import { prisma } from "@/lib/prisma";
import { PROJECT_COOKIE } from "@/lib/projects";
import { formatDate } from "@/lib/working-time";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dự án & Thành viên",
};

export default async function ProjectsPage() {
  const user = await requireUser();

  const memberships = await prisma.projectMember.findMany({
    where: { userId: user.id },
    include: {
      project: {
        include: {
          sprints: {
            orderBy: { startDate: "asc" },
            include: {
              _count: {
                select: {
                  tickets: true,
                  dailySessions: true,
                  risks: true,
                  issues: true,
                  retroSessions: true,
                  actionItems: true,
                },
              },
            },
          },
        },
      },
    },
  });
  memberships.sort((a, b) => a.project.name.localeCompare(b.project.name, "vi"));

  const store = await cookies();
  const selectedCookie = store.get(PROJECT_COOKIE)?.value;
  const selectedMembership =
    memberships.find((membership) => membership.projectId === selectedCookie) ??
    memberships[0] ??
    null;

  const projects: ProjectSummary[] = memberships.map((membership) => {
    const activeSprint =
      membership.project.sprints.find((sprint) => sprint.status === "ACTIVE") ??
      membership.project.sprints[membership.project.sprints.length - 1] ??
      null;
    return {
      id: membership.project.id,
      name: membership.project.name,
      role: membership.role,
      startDate: membership.project.startDate,
      endDate: membership.project.endDate,
      activeSprintName: activeSprint?.name ?? null,
    };
  });

  let selected: SelectedProjectDetails | null = null;
  if (selectedMembership) {
    const project = selectedMembership.project;
    const members = await prisma.projectMember.findMany({
      where: { projectId: project.id },
      include: { user: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
    const activeSprint =
      project.sprints.find((sprint) => sprint.status === "ACTIVE") ??
      project.sprints[project.sprints.length - 1] ??
      null;
    const canManageProject =
      selectedMembership.role === "LEADER" || selectedMembership.role === "PRODUCT_OWNER";
    const canManageSprints = activeSprint
      ? await canManageDaily(user.id, project.id, activeSprint.id)
      : canManageProject;

    selected = {
      id: project.id,
      name: project.name,
      startDate: project.startDate,
      endDate: project.endDate,
      dailyTime: project.dailyTime,
      weeklyTime: project.weeklyTime,
      canManageMembers: canManageProject,
      canManageProject,
      canManageSprints,
      sprints: project.sprints.map((sprint) => ({
        id: sprint.id,
        name: sprint.name,
        goal: sprint.goal,
        startDate: sprint.startDate,
        endDate: sprint.endDate,
        status: sprint.status,
        canDelete:
          sprint.status !== "ACTIVE" &&
          sprint._count.tickets +
            sprint._count.dailySessions +
            sprint._count.risks +
            sprint._count.issues +
            sprint._count.retroSessions +
            sprint._count.actionItems ===
            0,
      })),
      members: members.map((member) => ({
        id: member.userId,
        name: member.user.name,
        email: member.user.email,
        role: member.role,
        isSelf: member.userId === user.id,
      })),
      activeSprint: activeSprint
        ? {
            name: activeSprint.name,
            goal: activeSprint.goal,
            startDate: activeSprint.startDate,
            endDate: activeSprint.endDate,
          }
        : null,
    };
  }

  return (
    <div className="screen is-active">
      <ProjectsView projects={projects} selected={selected} today={formatDate(new Date())} />
    </div>
  );
}
