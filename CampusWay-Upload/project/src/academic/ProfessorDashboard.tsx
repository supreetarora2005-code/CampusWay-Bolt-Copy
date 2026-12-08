import { useState, type FormEvent } from 'react';
import { Bell, BookOpen, CalendarDays, Check, ChevronDown, Clipboard, Copy, Link2, Plus, RefreshCw, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatDeadline, getTaskTypeLabel, toDateTimeInput, type AcademicTask, type AcademicTaskType, type ProfessorAccessRequest, type ProfessorSection } from './academicData';

interface ProfessorDashboardProps {
  userId: string;
  sections: ProfessorSection[];
  requests: ProfessorAccessRequest[];
  isAdmin: boolean;
  loading: boolean;
  refresh: () => Promise<unknown>;
  refreshRequests: () => Promise<unknown>;
}

interface TaskDraft {
  sectionId: string;
  title: string;
  subject: string;
  description: string;
  taskType: AcademicTaskType;
  dueAt: string;
  resourceUrl: string;
  reminderEnabled: boolean;
  reminderMinutes: number;
}

const TASK_TYPES: Array<{ value: AcademicTaskType; label: string }> = [
  { value: 'internal_test', label: 'Internal test' },
  { value: 'assignment', label: 'Assignment' },
  { value: 'presentation', label: 'Presentation' },
  { value: 'lab_submission', label: 'Lab submission' },
  { value: 'record_submission', label: 'Record submission' },
  { value: 'project_deadline', label: 'Project deadline' },
  { value: 'announcement', label: 'General announcement' },
];

const emptyDraft = (sectionId = ''): TaskDraft => ({
  sectionId,
  title: '',
  subject: '',
  description: '',
  taskType: 'assignment',
  dueAt: '',
  resourceUrl: '',
  reminderEnabled: false,
  reminderMinutes: 60,
});

function inviteUrl(token: string) {
  return `${window.location.origin}/academic-hub?invite=${encodeURIComponent(token)}`;
}

function SectionCard({
  section,
  onRefresh,
  onEditTask,
  onNewTask,
}: {
  section: ProfessorSection;
  onRefresh: () => Promise<unknown>;
  onEditTask: (task: AcademicTask) => void;
  onNewTask: (sectionId: string) => void;
}) {
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [rosterOpen, setRosterOpen] = useState(false);

  const copyValue = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(`${label} copied.`);
      window.setTimeout(() => setMessage(''), 2600);
    } catch {
      setMessage('Clipboard access is unavailable in this browser.');
    }
  };

  const createInvite = async () => {
    setWorking(true);
    setInviteError('');
    const { error } = await supabase.rpc('create_academic_invite', { p_section_id: section.id });
    if (error) setInviteError('Could not generate an invitation. Please try again.');
    else await onRefresh();
    setWorking(false);
  };

  const revokeInvite = async () => {
    if (!section.invite || !window.confirm('Revoke this invitation? Existing links and codes will stop working.')) return;
    setWorking(true);
    const { error } = await supabase.rpc('revoke_academic_invite', { p_invite_id: section.invite.id });
    if (error) setInviteError('Could not revoke this invitation. Please try again.');
    else await onRefresh();
    setWorking(false);
  };

  const deleteTask = async (task: AcademicTask) => {
    if (!window.confirm(`Delete “${task.title}”? This removes it for everyone in the section.`)) return;
    const { error } = await supabase.from('academic_tasks').delete().eq('id', task.id).eq('created_by', section.owner_id);
    if (error) setInviteError('Could not delete this update. Please try again.');
    else await onRefresh();
  };

  return (
    <article className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
      <div className="flex flex-col gap-4 border-b border-navy-100 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-800">Semester {section.semester}</span>
            <span className="rounded-full bg-navy-50 px-2.5 py-1 text-xs font-bold text-navy-600">Section {section.section}</span>
          </div>
          <h3 className="mt-2 font-display text-xl font-bold text-navy-900">{section.branch}</h3>
          <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-navy-500"><Users size={15} /> {section.studentCount} {section.studentCount === 1 ? 'student' : 'students'}</p>
        </div>
        <button onClick={() => onNewTask(section.id)} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800"><Plus size={16} /> Publish update</button>
      </div>

      <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section className="rounded-xl bg-navy-50/70 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h4 className="font-semibold text-navy-900">Section invitation</h4>
              <p className="mt-1 text-xs leading-relaxed text-navy-500">Codes and links can be revoked at any time.</p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-navy-700"><Link2 size={17} /></span>
          </div>
          {section.invite ? (
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-navy-100 bg-white px-3 py-2.5">
                <div><p className="text-[11px] font-semibold uppercase tracking-wide text-navy-400">Joining code</p><code className="font-mono text-sm font-bold tracking-wider text-navy-900">{section.invite.code}</code></div>
                <button onClick={() => void copyValue(section.invite!.code, 'Code')} className="rounded-lg p-2 text-navy-500 hover:bg-navy-50 hover:text-teal-700" aria-label="Copy joining code"><Copy size={16} /></button>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-navy-100 bg-white px-3 py-2.5">
                <span className="min-w-0 truncate text-xs text-navy-600">{inviteUrl(section.invite.invite_token)}</span>
                <button onClick={() => void copyValue(inviteUrl(section.invite!.invite_token), 'Invitation link')} className="shrink-0 rounded-lg p-2 text-navy-500 hover:bg-navy-50 hover:text-teal-700" aria-label="Copy invitation link"><Copy size={16} /></button>
              </div>
              <button onClick={() => void revokeInvite()} disabled={working} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"><X size={14} /> Revoke invitation</button>
            </div>
          ) : (
            <button onClick={() => void createInvite()} disabled={working} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm font-semibold text-navy-700 transition hover:border-teal-400 hover:text-teal-800 disabled:opacity-50"><RefreshCw size={15} /> {working ? 'Generating…' : 'Generate code & link'}</button>
          )}
          {message && <p role="status" className="mt-2 text-xs font-medium text-teal-700">{message}</p>}
          {inviteError && <p role="alert" className="mt-2 text-xs font-medium text-red-700">{inviteError}</p>}
        </section>

        <section>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h4 className="font-semibold text-navy-900">Academic updates</h4>
              <p className="mt-1 text-xs text-navy-500">Visible to students in this section.</p>
            </div>
            <span className="rounded-full bg-navy-50 px-2.5 py-1 text-xs font-bold text-navy-600">{section.tasks.length}</span>
          </div>
          {section.tasks.length ? (
            <ul className="mt-3 divide-y divide-navy-100">
              {section.tasks.map((task) => (
                <li key={task.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 ring-1 ring-navy-100"><BookOpen size={15} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-navy-900">{task.title}</p>
                    <p className="mt-0.5 text-xs text-navy-500">{task.subject} · {getTaskTypeLabel(task.task_type)}</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-navy-500"><CalendarDays size={13} /> {formatDeadline(task.due_at)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button onClick={() => onEditTask(task)} className="rounded-lg p-2 text-navy-500 hover:bg-navy-50 hover:text-teal-700" aria-label={`Edit ${task.title}`}><Clipboard size={15} /></button>
                    <button onClick={() => void deleteTask(task)} className="rounded-lg p-2 text-navy-500 hover:bg-red-50 hover:text-red-700" aria-label={`Delete ${task.title}`}><Trash2 size={15} /></button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3 rounded-xl border border-dashed border-navy-200 px-4 py-5 text-center text-sm text-navy-500">No updates published yet.</div>
          )}
        </section>
      </div>

      <div className="border-t border-navy-100 px-5 py-3">
        <button onClick={() => setRosterOpen((value) => !value)} aria-expanded={rosterOpen} className="flex w-full items-center justify-between gap-2 text-left text-sm font-semibold text-navy-700">
          <span className="inline-flex items-center gap-2"><Users size={16} /> Student roster <span className="rounded-full bg-navy-50 px-2 py-0.5 text-xs text-navy-500">{section.roster.length}</span></span>
          <ChevronDown size={16} className={`transition-transform ${rosterOpen ? 'rotate-180' : ''}`} />
        </button>
        {rosterOpen && (
          <ul className="mt-3 divide-y divide-navy-100 rounded-xl border border-navy-100 px-3">
            {section.roster.length ? section.roster.map((student) => (
              <li key={student.user_id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="truncate font-medium text-navy-800">{student.full_name || 'CampusWay student'}</span>
                <span className="shrink-0 text-xs text-navy-400">Joined {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(student.joined_at))}</span>
              </li>
            )) : <li className="py-3 text-sm text-navy-500">No students have joined this section.</li>}
          </ul>
        )}
      </div>
    </article>
  );
}

function TaskEditor({
  initial,
  sections,
  userId,
  onClose,
  onSaved,
}: {
  initial: TaskDraft & { id?: string };
  sections: ProfessorSection[];
  userId: string;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = <K extends keyof TaskDraft>(key: K, value: TaskDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    const payload = {
      section_id: draft.sectionId,
      created_by: userId,
      title: draft.title.trim(),
      subject: draft.subject.trim(),
      description: draft.description.trim(),
      task_type: draft.taskType,
      due_at: draft.dueAt ? new Date(draft.dueAt).toISOString() : null,
      resource_url: draft.resourceUrl.trim() || null,
      reminder_enabled: draft.reminderEnabled,
      reminder_minutes_before: Number(draft.reminderMinutes),
      updated_at: new Date().toISOString(),
    };
    const result = initial.id
      ? await supabase.from('academic_tasks').update(payload).eq('id', initial.id).eq('created_by', userId)
      : await supabase.from('academic_tasks').insert(payload);
    if (result.error) {
      setError('This update could not be saved. Check the details and try again.');
      setSaving(false);
      return;
    }
    await onSaved();
    setSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-navy-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="task-editor-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Academic Hub</p><h2 id="task-editor-title" className="mt-1 font-display text-2xl font-bold text-navy-900">{initial.id ? 'Edit update' : 'Publish an update'}</h2></div>
          <button onClick={onClose} className="rounded-lg p-2 text-navy-500 hover:bg-navy-50" aria-label="Close editor"><X size={19} /></button>
        </div>
        <form onSubmit={(event) => void save(event)} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-navy-800">Section
              <select value={draft.sectionId} onChange={(event) => set('sectionId', event.target.value)} required className="input-field mt-1.5 py-2.5">{sections.map((section) => <option key={section.id} value={section.id}>{section.branch} · Sem {section.semester} · {section.section}</option>)}</select>
            </label>
            <label className="text-sm font-semibold text-navy-800">Task type
              <select value={draft.taskType} onChange={(event) => set('taskType', event.target.value as AcademicTaskType)} className="input-field mt-1.5 py-2.5">{TASK_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select>
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-navy-800">Title
              <input value={draft.title} onChange={(event) => set('title', event.target.value)} required maxLength={160} className="input-field mt-1.5" placeholder="e.g. Unit 2 internal test" />
            </label>
            <label className="text-sm font-semibold text-navy-800">Subject
              <input value={draft.subject} onChange={(event) => set('subject', event.target.value)} required maxLength={100} className="input-field mt-1.5" placeholder="e.g. Data Structures" />
            </label>
          </div>
          <label className="block text-sm font-semibold text-navy-800">Description
            <textarea value={draft.description} onChange={(event) => set('description', event.target.value)} maxLength={5000} rows={4} className="input-field mt-1.5 resize-y" placeholder="Add instructions or context for students" />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-navy-800">Due date and time <span className="font-normal text-navy-400">(optional for announcements)</span>
              <input type="datetime-local" value={draft.dueAt} onChange={(event) => set('dueAt', event.target.value)} required={draft.taskType !== 'announcement'} className="input-field mt-1.5" />
            </label>
            <label className="text-sm font-semibold text-navy-800">Resource link <span className="font-normal text-navy-400">(optional)</span>
              <input type="url" value={draft.resourceUrl} onChange={(event) => set('resourceUrl', event.target.value)} maxLength={2048} className="input-field mt-1.5" placeholder="https://…" />
            </label>
          </div>
          <div className="flex flex-col gap-3 rounded-xl bg-navy-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex items-start gap-3 text-sm text-navy-800">
              <input type="checkbox" checked={draft.reminderEnabled} onChange={(event) => set('reminderEnabled', event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-navy-300 accent-teal-600" />
              <span><span className="inline-flex items-center gap-1.5 font-semibold"><Bell size={15} /> Set a reminder</span><span className="mt-0.5 block text-xs font-normal leading-relaxed text-navy-500">Saves the reminder preference with the task.</span></span>
            </label>
            <label className="text-xs font-semibold text-navy-600">Remind before
              <select value={draft.reminderMinutes} onChange={(event) => set('reminderMinutes', Number(event.target.value))} disabled={!draft.reminderEnabled} className="input-field mt-1 py-2 text-sm disabled:opacity-50"><option value={15}>15 minutes</option><option value={60}>1 hour</option><option value={1440}>1 day</option><option value={10080}>1 week</option></select>
            </label>
          </div>
          {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="rounded-xl border border-navy-200 px-4 py-3 text-sm font-semibold text-navy-700 hover:bg-navy-50">Cancel</button>
            <button type="submit" disabled={saving || !sections.length} className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"><Check size={16} /> {saving ? 'Saving…' : initial.id ? 'Save changes' : 'Publish update'}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function ProfessorDashboard({ userId, sections, requests, isAdmin, loading, refresh, refreshRequests }: ProfessorDashboardProps) {
  const [branch, setBranch] = useState('');
  const [semester, setSemester] = useState('1');
  const [sectionName, setSectionName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createMessage, setCreateMessage] = useState('');
  const [editor, setEditor] = useState<(TaskDraft & { id?: string }) | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);

  const createSection = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError('');
    setCreateMessage('');
    setCreating(true);
    const { data, error } = await supabase.rpc('create_academic_section', {
      p_branch: branch.trim(),
      p_semester: Number(semester),
      p_section: sectionName.trim(),
    });
    if (error || !data) {
      setCreateError('This section could not be created. Check the details and try again.');
      setCreating(false);
      return;
    }
    const { error: inviteError } = await supabase.rpc('create_academic_invite', { p_section_id: data });
    setBranch('');
    setSectionName('');
    setCreateMessage(inviteError ? 'Section created. Generate its invite from the section card.' : 'Section and invitation created.');
    await refresh();
    setCreating(false);
  };

  const editTask = (task: AcademicTask) => setEditor({
    id: task.id,
    sectionId: task.section_id,
    title: task.title,
    subject: task.subject,
    description: task.description,
    taskType: task.task_type,
    dueAt: toDateTimeInput(task.due_at),
    resourceUrl: task.resource_url ?? '',
    reminderEnabled: task.reminder_enabled,
    reminderMinutes: task.reminder_minutes_before,
  });

  const reviewRequest = async (requestId: string, approve: boolean) => {
    setReviewing(requestId);
    const { error } = await supabase.rpc('review_professor_access_request', { p_request_id: requestId, p_approve: approve });
    if (!error) await refreshRequests();
    setReviewing(null);
  };

  return (
    <div className="space-y-7">
      {isAdmin && (
        <section className="rounded-2xl border border-teal-200 bg-teal-50/70 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-teal-700"><ShieldCheck size={19} /></span><div><h2 className="font-display text-lg font-bold text-navy-900">Professor access requests</h2><p className="mt-1 text-sm text-navy-600">Only administrators can approve professor access.</p></div></div>
            <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-teal-800">{requests.length} pending</span>
          </div>
          {requests.length ? <ul className="mt-4 divide-y divide-teal-200 rounded-xl border border-teal-200 bg-white px-4">{requests.map((request) => <li key={request.request_id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-sm font-semibold text-navy-900">{request.full_name || 'CampusWay user'}</p><p className="truncate text-xs text-navy-500">{request.email}</p></div><div className="flex gap-2"><button onClick={() => void reviewRequest(request.request_id, false)} disabled={reviewing === request.request_id} className="rounded-lg border border-navy-200 px-3 py-2 text-xs font-semibold text-navy-700 hover:bg-navy-50 disabled:opacity-50">Decline</button><button onClick={() => void reviewRequest(request.request_id, true)} disabled={reviewing === request.request_id} className="rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">Approve professor</button></div></li>)}</ul> : <p className="mt-4 rounded-xl border border-dashed border-teal-300 bg-white/70 px-4 py-4 text-sm text-navy-500">No pending professor access requests.</p>}
        </section>
      )}

      <section className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700"><Plus size={19} /></span>
          <div><h2 className="font-display text-lg font-bold text-navy-900">Create an academic section</h2><p className="mt-1 text-sm leading-relaxed text-navy-500">Set the branch, semester and section. A private joining code and invitation link will be generated.</p></div>
        </div>
        <form onSubmit={(event) => void createSection(event)} className="mt-5 grid gap-3 sm:grid-cols-[1.4fr_0.8fr_0.8fr_auto] sm:items-end">
          <label className="text-xs font-semibold text-navy-600">Branch
            <input value={branch} onChange={(event) => setBranch(event.target.value)} required maxLength={80} className="input-field mt-1.5" placeholder="e.g. Computer Science" />
          </label>
          <label className="text-xs font-semibold text-navy-600">Semester
            <select value={semester} onChange={(event) => setSemester(event.target.value)} className="input-field mt-1.5">{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select>
          </label>
          <label className="text-xs font-semibold text-navy-600">Section
            <input value={sectionName} onChange={(event) => setSectionName(event.target.value)} required maxLength={24} className="input-field mt-1.5" placeholder="e.g. A" />
          </label>
          <button type="submit" disabled={creating} className="inline-flex items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:opacity-50"><Plus size={16} /> {creating ? 'Creating…' : 'Create section'}</button>
        </form>
        {createError && <p role="alert" className="mt-3 text-sm font-medium text-red-700">{createError}</p>}
        {createMessage && <p role="status" className="mt-3 text-sm font-medium text-teal-700">{createMessage}</p>}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Professor workspace</p><h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-navy-900">Manage your sections</h2></div>
          <span className="rounded-full bg-navy-50 px-3 py-1.5 text-xs font-semibold text-navy-600">{sections.length} sections</span>
        </div>
        {loading ? <div className="rounded-2xl border border-navy-100 bg-white p-6 text-sm text-navy-500">Loading your sections…</div> : sections.length ? <div className="space-y-4">{sections.map((section) => <SectionCard key={section.id} section={section} onRefresh={refresh} onEditTask={editTask} onNewTask={(sectionId) => setEditor(emptyDraft(sectionId))} />)}</div> : <div className="rounded-2xl border border-dashed border-navy-200 bg-navy-50/60 px-6 py-9 text-center"><BookOpen className="mx-auto text-navy-400" size={26} /><p className="mt-3 font-semibold text-navy-800">No sections created yet</p><p className="mt-1 text-sm text-navy-500">Create your first section above to publish updates for students.</p></div>}
      </section>

      {editor && <TaskEditor initial={editor} sections={sections} userId={userId} onClose={() => setEditor(null)} onSaved={refresh} />}
    </div>
  );
}
