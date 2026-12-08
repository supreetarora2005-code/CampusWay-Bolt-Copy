import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import useSWR from 'swr';
import { ArrowRight, BookOpenCheck, GraduationCap, LoaderCircle, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { supabase } from '@/lib/supabase';
import ProfessorDashboard from '@/academic/ProfessorDashboard';
import StudentDashboard from '@/academic/StudentDashboard';
import { getProfessorAccessRequests, getProfessorDashboard, getProfessorRequest, getStudentDashboard } from '@/academic/academicData';

type HubRole = 'student' | 'professor';

export default function AcademicHubPage() {
  const { user, loading: authLoading, isAdmin } = useAuth();
  const [role, setRole] = useState<HubRole>('student');
  const [searchParams, setSearchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite');
  const [requestingAccess, setRequestingAccess] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [requestSent, setRequestSent] = useState(false);
  const userId = user?.id;

  const requestQuery = useSWR(
    userId ? ['academic-professor-request', userId] : null,
    () => getProfessorRequest(userId!),
    { revalidateOnFocus: false }
  );
  const isProfessor = isAdmin || requestQuery.data?.status === 'approved';

  const studentQuery = useSWR(
    userId && role === 'student' ? ['academic-student-dashboard', userId] : null,
    () => getStudentDashboard(userId!),
    { revalidateOnFocus: false }
  );
  const professorQuery = useSWR(
    userId && role === 'professor' && isProfessor ? ['academic-professor-dashboard', userId] : null,
    () => getProfessorDashboard(userId!),
    { revalidateOnFocus: false }
  );
  const accessRequestsQuery = useSWR(
    userId && role === 'professor' && isAdmin ? ['academic-professor-access-requests'] : null,
    getProfessorAccessRequests,
    { revalidateOnFocus: false }
  );

  const joinInvite = async (token: string) => {
    const { error } = await supabase.rpc('join_academic_section', { p_invite: token });
    if (error) throw error;
    await studentQuery.mutate();
    const next = new URLSearchParams(searchParams);
    next.delete('invite');
    setSearchParams(next, { replace: true });
  };

  const requestProfessorAccess = async () => {
    setRequestingAccess(true);
    setRequestError('');
    setRequestSent(false);
    const { error } = await supabase.rpc('request_academic_professor_access');
    if (error) setRequestError('Your request could not be submitted. Please try again.');
    else {
      setRequestSent(true);
      await requestQuery.mutate();
    }
    setRequestingAccess(false);
  };

  const setCurrentRole = (next: HubRole) => {
    setRole(next);
    setRequestError('');
    setRequestSent(false);
  };

  const roleSelector = (
    <div className="inline-flex rounded-xl border border-navy-100 bg-white p-1 shadow-sm" role="tablist" aria-label="Academic Hub access type">
      <button type="button" role="tab" aria-selected={role === 'student'} onClick={() => setCurrentRole('student')} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition sm:px-4 ${role === 'student' ? 'bg-navy-900 text-white shadow-sm' : 'text-navy-600 hover:bg-navy-50'}`}><GraduationCap size={16} /> Student</button>
      <button type="button" role="tab" aria-selected={role === 'professor'} onClick={() => setCurrentRole('professor')} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition sm:px-4 ${role === 'professor' ? 'bg-navy-900 text-white shadow-sm' : 'text-navy-600 hover:bg-navy-50'}`}><BookOpenCheck size={16} /> Professor</button>
    </div>
  );

  return (
    <div className="min-h-[70vh] bg-navy-50/50 pb-14">
      <header className="border-b border-navy-100 bg-white">
        <div className="page-shell py-8 sm:py-10">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-teal-700"><span className="h-2 w-2 rounded-full bg-teal-500" /> CampusWay · Learning</p>
              <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">Academic Hub</h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-navy-600 sm:text-base">One shared space for classroom updates, upcoming deadlines and your individual progress.</p>
            </div>
            {roleSelector}
          </div>
        </div>
      </header>

      <main className="page-shell space-y-7 py-7 sm:py-9">
        {!authLoading && !user ? (
          <section className="mx-auto max-w-2xl rounded-3xl border border-navy-100 bg-white p-6 text-center shadow-card sm:p-10">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700"><BookOpenCheck size={25} /></span>
            <h2 className="mt-5 font-display text-2xl font-bold text-navy-900">Sign in to continue</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-navy-600">Use your CampusWay account to join a section, manage coursework or request verified professor access.</p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Link to="/login" className="inline-flex items-center justify-center gap-2 rounded-xl bg-navy-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-navy-800">Sign in <ArrowRight size={16} /></Link>
              <Link to="/signup" className="inline-flex items-center justify-center rounded-xl border border-navy-200 px-5 py-3 text-sm font-semibold text-navy-700 transition hover:bg-navy-50">Create an account</Link>
            </div>
          </section>
        ) : authLoading ? (
          <div className="flex min-h-60 items-center justify-center gap-3 text-sm font-medium text-navy-500"><LoaderCircle className="animate-spin" size={19} /> Checking your account…</div>
        ) : role === 'student' ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-navy-100 bg-white px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700"><GraduationCap size={18} /></span><div className="min-w-0"><p className="text-sm font-bold text-navy-900">Student dashboard</p><p className="truncate text-xs text-navy-500">{user?.email}</p></div></div>
              {roleSelector}
            </div>
            {studentQuery.error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">Academic Hub data could not be loaded. Please refresh and try again.</p>}
            <StudentDashboard
              userId={user!.id}
              sections={studentQuery.data?.sections ?? []}
              tasks={studentQuery.data?.tasks ?? []}
              inviteToken={inviteToken}
              loading={studentQuery.isLoading || requestQuery.isLoading}
              refresh={() => studentQuery.mutate()}
              onJoinInvite={joinInvite}
            />
          </>
        ) : isProfessor ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-navy-100 bg-white px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700"><BookOpenCheck size={18} /></span><div className="min-w-0"><p className="text-sm font-bold text-navy-900">Professor dashboard</p><p className="truncate text-xs text-navy-500">{user?.email}{isAdmin ? ' · Administrator' : ' · Approved professor'}</p></div></div>
              {roleSelector}
            </div>
            {professorQuery.error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">Professor workspace data could not be loaded. Please refresh and try again.</p>}
            {accessRequestsQuery.error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">Access requests could not be loaded.</p>}
            <ProfessorDashboard
              userId={user!.id}
              sections={professorQuery.data ?? []}
              requests={accessRequestsQuery.data ?? []}
              isAdmin={isAdmin}
              loading={professorQuery.isLoading}
              refresh={() => professorQuery.mutate()}
              refreshRequests={() => accessRequestsQuery.mutate()}
            />
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-navy-100 bg-white px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700"><ShieldCheck size={18} /></span><div className="min-w-0"><p className="text-sm font-bold text-navy-900">Professor access</p><p className="truncate text-xs text-navy-500">{user?.email}</p></div></div>
              {roleSelector}
            </div>
            {requestQuery.error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">Professor access status could not be checked. Please refresh and try again.</p>}
            <section className="mx-auto max-w-2xl rounded-3xl border border-navy-100 bg-white p-6 text-center shadow-card sm:p-9">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700"><ShieldCheck size={25} /></span>
              <h2 className="mt-5 font-display text-2xl font-bold text-navy-900">{requestQuery.data?.status === 'pending' ? 'Request under review' : 'Professor access is verified'}</h2>
              <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-navy-600">{requestQuery.data?.status === 'pending' ? 'An administrator will review your request. Professor tools stay locked until access is approved.' : requestQuery.data?.status === 'rejected' ? 'Your last request was not approved. You can submit a new request for administrator review.' : 'Submit a request to an Academic Hub administrator. Student accounts cannot grant themselves professor privileges.'}</p>
              {requestQuery.data?.status !== 'pending' && <button onClick={() => void requestProfessorAccess()} disabled={requestingAccess || requestQuery.isLoading} className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-navy-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:opacity-50"><Users size={16} /> {requestingAccess ? 'Submitting…' : requestQuery.data?.status === 'rejected' ? 'Request review again' : 'Request professor access'}</button>}
              {requestSent && <p role="status" className="mt-4 text-sm font-medium text-teal-700">Your request was sent to the administrator.</p>}
              {requestError && <p role="alert" className="mt-4 text-sm font-medium text-red-700">{requestError}</p>}
              <p className="mt-5 inline-flex items-center justify-center gap-1.5 text-xs text-navy-400"><ShieldCheck size={14} /> Professor access is administrator-approved</p>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
