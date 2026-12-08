import { useMemo, useState } from 'react';
import { BookOpen, CalendarDays, Check, Clock3, Link2, LogOut, Plus, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatDeadline, getTaskTypeLabel, type StudentSection, type StudentTask } from './academicData';

interface StudentDashboardProps {
  userId: string;
  sections: StudentSection[];
  tasks: StudentTask[];
  inviteToken: string | null;
  loading: boolean;
  refresh: () => Promise<unknown>;
  onJoinInvite: (token: string) => Promise<void>;
}

function sectionLabel(section: StudentSection) {
  return `${section.branch} · Semester ${section.semester} · ${section.section}`;
}

function safeResourceUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

export default function StudentDashboard({
  userId,
  sections,
  tasks,
  inviteToken,
  loading,
  refresh,
  onJoinInvite,
}: StudentDashboardProps) {
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinMessage, setJoinMessage] = useState('');
  const [joinError, setJoinError] = useState('');
  const [filterSubject, setFilterSubject] = useState('all');
  const [filterSection, setFilterSection] = useState('all');
  const [filterDate, setFilterDate] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [savingTask, setSavingTask] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const subjects = useMemo(() => [...new Set(tasks.map((task) => task.subject))].sort(), [tasks]);
  const filteredTasks = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrowStart = new Date(todayStart.getTime() + 86400000);
    return tasks.filter((task) => {
      if (filterSubject !== 'all' && task.subject !== filterSubject) return false;
      if (filterSection !== 'all' && task.section_id !== filterSection) return false;
      if (filterStatus !== 'all' && task.status !== filterStatus) return false;
      if (filterDate !== 'all') {
        if (!task.due_at) return false;
        const due = new Date(task.due_at);
        if (filterDate === 'upcoming' && due < now) return false;
        if (filterDate === 'overdue' && (due >= now || task.status === 'completed')) return false;
        if (filterDate === 'today' && (due < todayStart || due >= tomorrowStart)) return false;
      }
      return true;
    });
  }, [tasks, filterSubject, filterSection, filterDate, filterStatus]);

  const submitJoin = async (value: string) => {
    const cleanCode = value.trim();
    if (!cleanCode) return;
    setJoining(true);
    setJoinError('');
    setJoinMessage('');
    try {
      const { error } = await supabase.rpc('join_academic_section', { p_invite: cleanCode });
      if (error) throw error;
      setCode('');
      setJoinMessage('You joined the section. Its tasks now appear below.');
      await refresh();
    } catch {
      setJoinError('That code or invitation is invalid, expired, or already unavailable.');
    } finally {
      setJoining(false);
    }
  };

  const toggleTask = async (task: StudentTask) => {
    setSavingTask(task.id);
    setActionError('');
    const completed = task.status !== 'completed';
    const { error } = await supabase.from('task_progress').upsert(
      {
        task_id: task.id,
        user_id: userId,
        status: completed ? 'completed' : 'pending',
        completed_at: completed ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'task_id,user_id' }
    );
    if (error) setActionError('Your task status could not be saved. Please try again.');
    else await refresh();
    setSavingTask(null);
  };

  const leaveSection = async (section: StudentSection) => {
    if (!window.confirm(`Leave ${sectionLabel(section)}? Its tasks will no longer appear in your dashboard.`)) return;
    const { error } = await supabase
      .from('section_members')
      .delete()
      .eq('section_id', section.id)
      .eq('user_id', userId);
    if (error) setActionError('You could not leave the section. Please try again.');
    else await refresh();
  };

  return (
    <div className="space-y-6">
      {inviteToken && (
        <section className="flex flex-col gap-4 rounded-2xl border border-teal-200 bg-teal-50 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-teal-700"><Link2 size={19} /></span>
            <div>
              <h2 className="font-bold text-navy-900">You have a section invitation</h2>
              <p className="mt-1 text-sm leading-relaxed text-navy-600">Join with this private invitation link to add the section to your dashboard.</p>
            </div>
          </div>
          <button onClick={() => void onJoinInvite(inviteToken)} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700">
            <Plus size={16} /> Join section
          </button>
        </section>
      )}

      <section className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700"><Users size={19} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold text-navy-900">Join a section</h2>
            <p className="mt-1 text-sm leading-relaxed text-navy-500">Enter the joining code shared by your professor.</p>
            <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={(event) => { event.preventDefault(); void submitJoin(code); }}>
              <label className="sr-only" htmlFor="academic-join-code">Section joining code</label>
              <input id="academic-join-code" value={code} onChange={(event) => setCode(event.target.value)} className="input-field min-w-0 flex-1 uppercase tracking-wider" placeholder="e.g. A1B2C3D4E5F6" maxLength={36} autoComplete="off" />
              <button type="submit" disabled={joining || !code.trim()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-navy-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50">
                <Plus size={16} /> {joining ? 'Joining…' : 'Join'}
              </button>
            </form>
            {joinError && <p role="alert" className="mt-3 text-sm font-medium text-red-700">{joinError}</p>}
            {joinMessage && <p role="status" className="mt-3 text-sm font-medium text-teal-700">{joinMessage}</p>}
          </div>
        </div>
      </section>

      {actionError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{actionError}</p>}

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Your learning space</p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-navy-900">My sections</h2>
          </div>
          <span className="rounded-full bg-navy-50 px-3 py-1.5 text-xs font-semibold text-navy-600">{sections.length} joined</span>
        </div>
        {loading ? (
          <div className="rounded-2xl border border-navy-100 bg-white p-6 text-sm text-navy-500">Loading your sections…</div>
        ) : sections.length ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {sections.map((section) => (
              <article key={section.id} className="flex items-center justify-between gap-3 rounded-2xl border border-navy-100 bg-white p-4 shadow-card">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-navy-900">{section.branch}</p>
                  <p className="mt-1 text-sm text-navy-500">Semester {section.semester} · Section {section.section}</p>
                </div>
                <button onClick={() => void leaveSection(section)} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-navy-500 transition hover:bg-red-50 hover:text-red-700" aria-label={`Leave ${section.branch}, semester ${section.semester}, section ${section.section}`}>
                  <LogOut size={14} /> Leave
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-navy-200 bg-navy-50/60 px-6 py-9 text-center">
            <BookOpen className="mx-auto text-navy-400" size={26} />
            <p className="mt-3 font-semibold text-navy-800">No sections yet</p>
            <p className="mt-1 text-sm text-navy-500">Join a section above to see your tasks and announcements here.</p>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Across all your sections</p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-navy-900">Tasks & announcements</h2>
          </div>
          <span className="rounded-full bg-navy-50 px-3 py-1.5 text-xs font-semibold text-navy-600">{tasks.filter((task) => task.status === 'pending').length} pending</span>
        </div>

        <div className="grid gap-3 rounded-2xl border border-navy-100 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs font-semibold text-navy-600">Subject
            <select value={filterSubject} onChange={(event) => setFilterSubject(event.target.value)} className="input-field mt-1.5 py-2.5 text-sm"><option value="all">All subjects</option>{subjects.map((subject) => <option key={subject} value={subject}>{subject}</option>)}</select>
          </label>
          <label className="text-xs font-semibold text-navy-600">Section
            <select value={filterSection} onChange={(event) => setFilterSection(event.target.value)} className="input-field mt-1.5 py-2.5 text-sm"><option value="all">All sections</option>{sections.map((section) => <option key={section.id} value={section.id}>{section.branch} · Sem {section.semester} · {section.section}</option>)}</select>
          </label>
          <label className="text-xs font-semibold text-navy-600">Date
            <select value={filterDate} onChange={(event) => setFilterDate(event.target.value)} className="input-field mt-1.5 py-2.5 text-sm"><option value="all">Any date</option><option value="upcoming">Upcoming</option><option value="today">Due today</option><option value="overdue">Overdue</option></select>
          </label>
          <label className="text-xs font-semibold text-navy-600">Status
            <select value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)} className="input-field mt-1.5 py-2.5 text-sm"><option value="all">All statuses</option><option value="pending">Pending</option><option value="completed">Completed</option></select>
          </label>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-navy-100 bg-white p-6 text-sm text-navy-500">Loading tasks…</div>
        ) : filteredTasks.length ? (
          <div className="space-y-3">
            {filteredTasks.map((task) => {
              const resource = safeResourceUrl(task.resource_url);
              const isOverdue = task.status === 'pending' && task.due_at && new Date(task.due_at) < new Date();
              return (
                <article key={task.id} className={`rounded-2xl border bg-white p-4 shadow-card transition sm:p-5 ${task.status === 'completed' ? 'border-teal-200' : 'border-navy-100'}`}>
                  <div className="flex items-start gap-3 sm:gap-4">
                    <button onClick={() => void toggleTask(task)} disabled={savingTask === task.id} aria-label={`${task.status === 'completed' ? 'Mark pending' : 'Mark completed'}: ${task.title}`} aria-pressed={task.status === 'completed'} className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition ${task.status === 'completed' ? 'border-teal-600 bg-teal-600 text-white' : 'border-navy-300 text-transparent hover:border-teal-600'} disabled:opacity-50`}>
                      <Check size={16} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-navy-50 px-2.5 py-1 text-[11px] font-bold text-navy-600">{getTaskTypeLabel(task.task_type)}</span>
                        {isOverdue && <span className="rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700">Overdue</span>}
                        {task.status === 'completed' && <span className="rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-700">Completed</span>}
                      </div>
                      <h3 className={`mt-2 text-base font-bold ${task.status === 'completed' ? 'text-navy-500 line-through' : 'text-navy-900'}`}>{task.title}</h3>
                      <p className="mt-1 text-sm font-medium text-navy-700">{task.subject}</p>
                      {task.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-navy-600">{task.description}</p>}
                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-navy-500">
                        <span className="inline-flex items-center gap-1.5"><BookOpen size={14} /> {task.section.branch} · Sem {task.section.semester} · {task.section.section}</span>
                        <span className={`inline-flex items-center gap-1.5 ${isOverdue ? 'text-red-700' : ''}`}><CalendarDays size={14} /> {formatDeadline(task.due_at)}</span>
                        {task.reminder_enabled && <span className="inline-flex items-center gap-1.5"><Clock3 size={14} /> Reminder set</span>}
                        {resource && <a href={resource} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-teal-700 hover:underline"><Link2 size={14} /> Open resource</a>}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-navy-200 bg-navy-50/60 px-6 py-9 text-center">
            <CalendarDays className="mx-auto text-navy-400" size={26} />
            <p className="mt-3 font-semibold text-navy-800">Nothing matches these filters</p>
            <p className="mt-1 text-sm text-navy-500">New tasks from your sections will appear here.</p>
          </div>
        )}
      </section>
    </div>
  );
}
