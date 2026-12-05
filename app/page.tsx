'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import NexoraIntro from '@/components/NexoraIntro';
import HomePage from '@/components/HomePage';

const SESSION_KEY = 'nexoraIntroPlayed';

type ViewState = 'loading' | 'intro' | 'landing';

export default function RootPage() {
  const router = useRouter();
  const [view, setView] = useState<ViewState>('loading');
  const [revealLanding, setRevealLanding] = useState(false);

  useEffect(() => {
    const introPlayed = sessionStorage.getItem(SESSION_KEY) === 'true';
    const isGuest = localStorage.getItem('nexoraGuestMode') === 'true';

    if (introPlayed) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session || isGuest) {
          router.replace('/dashboard');
        } else {
          setRevealLanding(true);
          setView('landing');
        }
      });
      return;
    }

    setView('intro');
  }, [router]);

  const handleIntroStartExit = useCallback(async () => {
    const isGuest =
      typeof window !== 'undefined' && localStorage.getItem('nexoraGuestMode') === 'true';
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session && !isGuest) {
      setRevealLanding(true);
    }
  }, []);

  const handleIntroComplete = useCallback(async () => {
    sessionStorage.setItem(SESSION_KEY, 'true');
    const isGuest =
      typeof window !== 'undefined' && localStorage.getItem('nexoraGuestMode') === 'true';
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (session || isGuest) {
      router.replace('/dashboard');
    } else {
      setRevealLanding(true);
      setView('landing');
    }
  }, [router]);

  if (view === 'loading') {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-forest-950 px-4">
        <div className="flex items-center gap-4">
          <img src="/logo.png" alt="Nexora Logo" className="w-12 h-12 object-contain animate-pulse" />
          <div className="text-left">
            <h1 className="font-title text-2xl font-black text-cloud tracking-[0.18em] leading-none">
              NEXORA
            </h1>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-forest-300 mt-1">
              Powered By AEI
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-dvh bg-forest-950">
      <div className="sr-only">
        <h1>Nexora - Adaptive Educational Intelligence Platform</h1>
        <p>
          Official website of Nexora (nexoraedu.co.in). Nexora Personal and Nexora Campus powered by Adaptive Educational Intelligence (AEI).
        </p>
      </div>

      {/* Render HomePage beneath fading intro for seamless cinema cross-fade */}
      {(view === 'landing' || revealLanding) && <HomePage />}

      {view === 'intro' && (
        <NexoraIntro
          onStartExit={handleIntroStartExit}
          onComplete={handleIntroComplete}
        />
      )}
    </div>
  );
}
