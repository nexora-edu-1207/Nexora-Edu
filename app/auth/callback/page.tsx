'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Loader2, ShieldCheck } from 'lucide-react';

export default function AuthCallbackPage() {
  const router = useRouter();
  const [statusLabel, setStatusLabel] = useState('Validating PKCE handshake...');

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

          let {
            data: { session },
          } = await supabase.auth.getSession();

          if (!session) {
            const code = urlParams.get('code');
            if (code) {
              setStatusLabel('Exchanging encrypted session token...');
              const { data, error } = await supabase.auth.exchangeCodeForSession(code);
              if (error) {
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
            setStatusLabel('AEI clearance confirmed — launching sectors...');
            localStorage.removeItem('nexoraGuestMode');
            router.replace('/sectors');
            return;
          }
        }
      } catch (err: any) {
        console.error('Error during callback exchange:', err);
        router.replace(
          `/auth?oauth_error=${encodeURIComponent(err?.message || 'OAuth authentication failed.')}`
        );
        return;
      }

      router.replace('/auth');
    };

    handleCallback();
  }, [router]);

  return (
    <div className="min-h-[82vh] flex items-center justify-center p-4 bg-forest-950">
      <div className="w-full max-w-md glass-panel rounded-3xl border border-forest-700 p-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-forest-900 border border-forest-700 p-2 mx-auto flex items-center justify-center">
          <img src="/logo.png" alt="Nexora Logo" className="w-full h-full object-contain" />
        </div>
        <div className="font-title text-xl font-bold tracking-[0.14em] text-cloud">NEXORA</div>
        <div className="flex items-center justify-center gap-2 text-xs font-mono uppercase tracking-widest text-forest-300">
          <Loader2 className="w-4 h-4 text-cloud animate-spin shrink-0" />
          <span>{statusLabel}</span>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-forest-900 border border-forest-800 text-[11px] font-mono text-forest-400">
          <ShieldCheck className="w-3.5 h-3.5 text-cloud" />
          <span>AEI CLEARANCE GATEWAY</span>
        </div>
      </div>
    </div>
  );
}
