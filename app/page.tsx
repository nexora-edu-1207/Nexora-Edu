'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import NexoraIntro from '@/components/NexoraIntro';
import HomePage from '@/components/HomePage';

const SESSION_KEY = 'nexoraIntroPlayed';

type ViewState = 'loading' | 'intro' | 'landing';

export default function RootPage() {
  const router = useRouter();
  const [view, setView] = useState<ViewState>('loading');

  useEffect(() => {
    const introPlayed = sessionStorage.getItem(SESSION_KEY) === 'true';
    const isGuest = localStorage.getItem('nexoraGuestMode') === 'true';

    if (introPlayed) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session || isGuest) {
          router.replace('/dashboard');
        } else {
          setView('landing');
        }
      });
      return;
    }

    setView('intro');
  }, [router]);

  const handleIntroComplete = async () => {
    sessionStorage.setItem(SESSION_KEY, 'true');
    const isGuest = typeof window !== 'undefined' && localStorage.getItem('nexoraGuestMode') === 'true';
    const { data: { session } } = await supabase.auth.getSession();

    if (session || isGuest) {
      router.replace('/dashboard');
    } else {
      setView('landing');
    }
  };

  if (view === 'loading') {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-forest-950 px-4 space-y-4 text-center">
        <img src="/logo.png" alt="Nexora Logo" className="w-14 h-14 object-contain animate-pulse" />
        <h1 className="font-title text-2xl font-black text-foreground tracking-[0.2em]">NEXORA</h1>
        <p className="text-xs text-forest-400 max-w-md font-mono">
          Adaptive Educational Intelligence Platform — Initializing Workspace
        </p>
      </div>
    );
  }

  return (
    <div className="relative min-h-dvh">
      <div className="sr-only">
        <h1>Nexora - Adaptive Educational Intelligence Platform</h1>
        <p>
          Official website of Nexora (nexoraedu.co.in). Nexora Personal and Nexora Campus powered by Adaptive Educational Intelligence (AEI).
        </p>
      </div>
      {view === 'intro' ? (
        <NexoraIntro onComplete={handleIntroComplete} />
      ) : (
        <HomePage />
      )}
    </div>
  );
}
