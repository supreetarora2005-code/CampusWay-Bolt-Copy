import { supabase } from '@/lib/supabase';

export type AcademicTaskType =
  | 'internal_test'
  | 'assignment'
  | 'presentation'
  | 'lab_submission'
  | 'record_submission'
  | 'project_deadline'
  | 'announcement';

export interface AcademicSection {
  id: string;
  owner_id: string;
  branch: string;
  semester: number;
  section: string;
  created_at: string;
}

export interface AcademicTask {
  id: string;
  section_id: string;
  created_by: string;
  title: string;
  subject: string;
  description: string;
  task_type: AcademicTaskType;
  due_at: string | null;
  resource_url: string | null;
  reminder_enabled: boolean;
  reminder_minutes_before: number;
  created_at: string;
  updated_at: string;
}

export interface StudentSection extends AcademicSection {
  joined_at: string;
}

export interface StudentTask extends AcademicTask {
  section: AcademicSection;
  status: 'pending' | 'completed';
}

export interface ProfessorSection extends AcademicSection {
  studentCount: number;
  invite: { id: string; code: string; invite_token: string } | null;
  roster: Array<{ user_id: string; full_name: string | null; joined_at: string }>;
  tasks: AcademicTask[];
}

export interface ProfessorAccessRequest {
  request_id: string;
  user_id: string;
  full_name: string | null;
  email: string;
  requested_at: string;
}

async function unwrap<T>(result: { data: T | null; error: { message: string } | null }): Promise<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

export async function getProfessorRequest(userId: string) {
  const result = await supabase
    .from('academic_professor_requests')
    .select('status')
    .eq('user_id', userId)
    .maybeSingle();
  return unwrap(result) as Promise<{ status: 'pending' | 'approved' | 'rejected' } | null>;
}

export async function getStudentDashboard(userId: string) {
  const memberRows = await unwrap(
    await supabase.from('section_members').select('section_id, joined_at').eq('user_id', userId)
  ) as Array<{ section_id: string; joined_at: string }>;
  if (!memberRows.length) return { sections: [] as StudentSection[], tasks: [] as StudentTask[] };

  const ids = memberRows.map((row) => row.section_id);
  const sections = await unwrap(
    await supabase
      .from('academic_sections')
      .select('id, owner_id, branch, semester, section, created_at')
      .in('id', ids)
  ) as AcademicSection[];
  const joinedAt = new Map(memberRows.map((row) => [row.section_id, row.joined_at]));
  const sectionById = new Map(sections.map((section) => [section.id, section]));
  const studentSections = sections.map((section) => ({
    ...section,
    joined_at: joinedAt.get(section.id) ?? '',
  }));
  const taskRows = await unwrap(
    await supabase
      .from('academic_tasks')
      .select('id, section_id, created_by, title, subject, description, task_type, due_at, resource_url, reminder_enabled, reminder_minutes_before, created_at, updated_at')
      .in('section_id', sections.map((section) => section.id))
      .order('due_at', { ascending: true, nullsFirst: false })
  ) as AcademicTask[];
  if (!taskRows.length) return { sections: studentSections, tasks: [] as StudentTask[] };

  const progressRows = await unwrap(
    await supabase
      .from('task_progress')
      .select('task_id, status')
      .eq('user_id', userId)
      .in('task_id', taskRows.map((task) => task.id))
  ) as Array<{ task_id: string; status: 'pending' | 'completed' }>;
  const progressByTask = new Map(progressRows.map((row) => [row.task_id, row.status]));
  const tasks = taskRows.flatMap((task) => {
    const section = sectionById.get(task.section_id);
    return section ? [{ ...task, section, status: progressByTask.get(task.id) ?? 'pending' as const }] : [];
  });

  return { sections: studentSections, tasks };
}

export async function getProfessorDashboard(userId: string) {
  const sections = await unwrap(
    await supabase
      .from('academic_sections')
      .select('id, owner_id, branch, semester, section, created_at')
      .eq('owner_id', userId)
      .order('created_at', { ascending: false })
  ) as AcademicSection[];
  if (!sections.length) return [] as ProfessorSection[];

  return Promise.all(sections.map(async (section) => {
    const [membersResult, inviteResult, taskResult, rosterResult] = await Promise.all([
      supabase.from('section_members').select('user_id').eq('section_id', section.id),
      supabase.from('section_invites').select('id, code, invite_token').eq('section_id', section.id).is('revoked_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('academic_tasks').select('id, section_id, created_by, title, subject, description, task_type, due_at, resource_url, reminder_enabled, reminder_minutes_before, created_at, updated_at').eq('section_id', section.id).order('due_at', { ascending: true, nullsFirst: false }),
      supabase.rpc('get_academic_section_roster', { p_section_id: section.id }),
    ]);
    const members = await unwrap(membersResult) as Array<{ user_id: string }>;
    const invite = await unwrap(inviteResult) as ProfessorSection['invite'];
    const tasks = await unwrap(taskResult) as AcademicTask[];
    const roster = await unwrap(rosterResult) as ProfessorSection['roster'];
    return { ...section, studentCount: members.length, invite, tasks, roster };
  }));
}

export async function getProfessorAccessRequests() {
  return unwrap(await supabase.rpc('list_professor_access_requests')) as Promise<ProfessorAccessRequest[]>;
}

export function getTaskTypeLabel(type: AcademicTaskType) {
  const labels: Record<AcademicTaskType, string> = {
    internal_test: 'Internal test',
    assignment: 'Assignment',
    presentation: 'Presentation',
    lab_submission: 'Lab submission',
    record_submission: 'Record submission',
    project_deadline: 'Project deadline',
    announcement: 'General announcement',
  };
  return labels[type];
}

export function formatDeadline(value: string | null) {
  if (!value) return 'No deadline';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function toDateTimeInput(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}
