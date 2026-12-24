import { prisma } from "@/lib/prisma";
import { currentWorkDate, dayNumberInSprint, parseDate } from "@/lib/working-time";
import { getActiveSprint } from "@/lib/domain/sprints";
import { SPRINT_ROLE_QA, SPRINT_ROLE_SM } from "@/lib/domain/rbac";
import { getSelectedProjectId } from "@/lib/projects";

const BASE_ROLE_LABELS: Record<string, string> = {
  PRODUCT_OWNER: "Product Owner (Mentor)",
  LEADER: "Leader",
  DEVELOPER: "Developer",
};

export function roleLabelFor(membershipRole: string, sprintRoles: string[]): string {
  if (membershipRole === "PRODUCT_OWNER") return "Product Owner (Mentor)";
  if (sprintRoles.includes(SPRINT_ROLE_SM)) return "Scrum Master";
  if (sprintRoles.includes(SPRINT_ROLE_QA)) return "Quality Owner";
  return BASE_ROLE_LABELS[membershipRole] ?? "Developer";
}

export type WorkspaceProject = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  dailyTime: string;
  weeklyTime: string;
  workStart: string;
  lunchStart: string;
  lunchEnd: string;
  workEnd: string;
};

export type WorkspaceSprint = {
  id: string;
  name: string;
  goal: string;
  startDate: string;
  endDate: string;
  status: string;
};

export type WorkspaceContext = {
  userId: string;
  project: WorkspaceProject;
  sprint: WorkspaceSprint;
  membershipRole: string;
  roleLabel: string;
  today: string;
  holidays: string[];
  sprintDay: number;
  sprintLength: number;
  scrumMasterName: string | null;
  qualityOwnerName: string | null;
};

export async function getWorkspaceContext(userId: string): Promise<WorkspaceContext | null> {
  const projectId = await getSelectedProjectId(userId);
  if (!projectId) return null;
  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
    include: { project: { include: { holidays: true } } },
  });
  if (!membership) return null;

  const project = membership.project;
  const holidays = project.holidays.map((h) => h.date);
  const today = currentWorkDate(new Date(), new Set(holidays));
  const sprint = await getActiveSprint(project.id, today);
  if (!sprint) return null;

  const roleRows = await prisma.sprintRoleAssignment.findMany({
    where: { sprintId: sprint.id },
    include: { user: true },
  });
  const sprintRoles = roleRows.filter((r) => r.userId === userId).map((r) => r.role);
  const sm = roleRows.find((r) => r.role === SPRINT_ROLE_SM);
  const qa = roleRows.find((r) => r.role === SPRINT_ROLE_QA);

  const start = parseDate(sprint.startDate).getTime();
  const end = parseDate(sprint.endDate).getTime();
  const sprintLength = Math.max(1, Math.floor((end - start) / 86400000) + 1);
  const sprintDay = Math.min(Math.max(dayNumberInSprint(sprint.startDate, today), 1), sprintLength);

  return {
    userId,
    project: {
      id: project.id,
      name: project.name,
      startDate: project.startDate,
      endDate: project.endDate,
      dailyTime: project.dailyTime,
      weeklyTime: project.weeklyTime,
      workStart: project.workStart,
      lunchStart: project.lunchStart,
      lunchEnd: project.lunchEnd,
      workEnd: project.workEnd,
    },
    sprint: {
      id: sprint.id,
      name: sprint.name,
      goal: sprint.goal,
      startDate: sprint.startDate,
      endDate: sprint.endDate,
      status: sprint.status,
    },
    membershipRole: membership.role,
    roleLabel: roleLabelFor(membership.role, sprintRoles),
    today,
    holidays,
    sprintDay,
    sprintLength,
    scrumMasterName: sm?.user.name ?? null,
    qualityOwnerName: qa?.user.name ?? null,
  };
}
