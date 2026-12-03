'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Loader2 } from 'lucide-react';

export default function AuthCallbackPage() {
  const router = useRouter();

  useEffect(() => {
    const handleCallback = async () => {
      try {
        if (typeof window !== 'undefined') {
          const urlParams = new URLSearchParams(window.location.search);
          const oauthError = urlParams.get('error_description') || urlParams.get('error');

          if (oauthError) {
            router.replace(`/auth?oauth_error=${encodeURIComponent(oauthError)}`);
            return;
          }

          // Check if detectSessionInUrl already exchanged the PKCE code
          let { data: { session } } = await supabase.auth.getSession();

          if (!session) {
            const code = urlParams.get('code');
            if (code) {
              const { data, error } = await supabase.auth.exchangeCodeForSession(code);
              if (error) {
                // Re-check session in case an in-flight detectSessionInUrl completed concurrently
                const retry = await supabase.auth.getSession();
                session = retry.data.session;
                if (!session) {
                  router.replace(`/auth?oauth_error=${encodeURIComponent(error.message)}`);
                  return;
                }
              } else {
                session = data.session;
              }
            }
          }

          if (session) {
            localStorage.removeItem('nexoraGuestMode');
            router.replace('/sectors');
            return;
          }
        }
      } catch (err: any) {
        console.error('Error during callback exchange:', err);
        router.replace(`/auth?oauth_error=${encodeURIComponent(err?.message || 'Google authentication failed.')}`);
        return;
      }

      router.replace('/auth');
    };

    handleCallback();
  }, [router]);

  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center">
      <Loader2 className="w-8 h-8 text-cyber-cyan animate-spin mb-3" />
      <span className="text-xs font-black uppercase tracking-widest text-cyber-cyan">
        FINALIZING NEXORA SECURITY CLEARANCE...
      </span>
    </div>
  );
}
