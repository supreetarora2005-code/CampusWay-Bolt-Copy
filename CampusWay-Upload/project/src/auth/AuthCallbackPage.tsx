import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthShell from './AuthShell';
import { supabase } from '@/lib/supabase';

export default function AuthCallbackPage() {
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    const completeSignIn = async () => {
      // getSession waits for Supabase URL detection to exchange the confirmation code or tokens.
      const { data, error } = await supabase.auth.getSession();
      if (!active) return;

      if (!error && data.session) {
        navigate('/', { replace: true });
      } else {
        navigate('/login', { replace: true });
      }
    };

    void completeSignIn();
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <AuthShell title="Confirming your email" subtitle="Please wait while we finish signing you in.">
      <p className="text-center text-sm text-navy-500">Verifying your confirmation link…</p>
    </AuthShell>
  );
}
