'use client';

import React, { useEffect, useState } from 'react';
import { ArrowUpRight, KeyRound, MailCheck, ShieldCheck, Sparkles } from 'lucide-react';

interface ClearancePassCardProps {
  mode: 'login' | 'signup' | 'otp' | 'forgot';
  name: string;
}

/**
 * Clean welcome and return greeting panel for Nexora Personal featuring
 * a slow, natural character-by-character typewriter effect without layout shift.
 */
export function ClearancePassCard({ mode, name }: ClearancePassCardProps) {
  const firstName = name.trim().split(/\s+/)[0];

  const greetingMap: Record<
    ClearancePassCardProps['mode'],
    {
      pill: string;
      headline: string;
      body: string;
      note: string;
      icon: React.ComponentType<{ className?: string }>;
    }
  > = {
    login: {
      pill: 'WELCOME BACK',
      headline: 'Good to see you again.',
      body: 'Pick up right where you left off. Your personalized roadmap, saved colleges, and AI companion are ready for you.',
      note: 'Sign in with your password, social login, or Instant OTP.',
      icon: ArrowUpRight,
    },
    signup: {
      pill: 'WELCOME TO NEXORA',
      headline: firstName ? `Welcome aboard, ${firstName}.` : 'Your personal learning space starts here.',
      body: 'Fill in your details to set up your Nexora Personal account so your roadmap, career insights, and tools adapt cleanly to you.',
      note: 'Takes under a minute · Built for Nexora Personal',
      icon: Sparkles,
    },
    otp: {
      pill: 'QUICK RETURN ACCESS',
      headline: 'Back in a few seconds.',
      body: 'Already registered with us? Enter your email to get a single-use 6-digit code straight in your inbox — no password needed.',
      note: 'For registered accounts · New users please register first',
      icon: MailCheck,
    },
    forgot: {
      pill: 'ACCOUNT RECOVERY',
      headline: 'Let’s get you back in.',
      body: 'Enter your registered email, confirm the 6-digit code sent to your inbox, and set a fresh password for your account.',
      note: 'Your saved progress and vault stay safely intact.',
      icon: KeyRound,
    },
  };

  const current = greetingMap[mode];
  const BadgeIcon = current.icon;

  // Typewriter animation state anchored to mode changes (does not reset mid-typing when name changes on login/otp; updates smoothly)
  const [typedHeadlineLen, setTypedHeadlineLen] = useState(0);
  const [typedBodyLen, setTypedBodyLen] = useState(0);

  useEffect(() => {
    setTypedHeadlineLen(0);
    setTypedBodyLen(0);

    let cancelled = false;
    let headlineTimer: ReturnType<typeof setTimeout> | null = null;
    let bodyTimer: ReturnType<typeof setTimeout> | null = null;

    const headlineText = current.headline;
    const bodyText = current.body;

    // Respect reduced motion preference
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setTypedHeadlineLen(headlineText.length);
      setTypedBodyLen(bodyText.length);
      return;
    }

    let hIdx = 0;
    let bIdx = 0;

    const stepBody = () => {
      if (cancelled) return;
      bIdx += 1;
      setTypedBodyLen(bIdx);
      if (bIdx < bodyText.length) {
        const ch = bodyText[bIdx - 1];
        const delay = ch === '.' || ch === ',' ? 110 : 28;
        bodyTimer = setTimeout(stepBody, delay);
      }
    };

    const stepHeadline = () => {
      if (cancelled) return;
      hIdx += 1;
      setTypedHeadlineLen(hIdx);
      if (hIdx < headlineText.length) {
        const ch = headlineText[hIdx - 1];
        const delay = ch === '.' || ch === ',' ? 160 : ch === ' ' ? 45 : 58;
        headlineTimer = setTimeout(stepHeadline, delay);
      } else {
        bodyTimer = setTimeout(stepBody, 220);
      }
    };

    headlineTimer = setTimeout(stepHeadline, 180);

    return () => {
      cancelled = true;
      if (headlineTimer) clearTimeout(headlineTimer);
      if (bodyTimer) clearTimeout(bodyTimer);
    };
    // Re-run typewriter cleanly when auth mode switches
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // If user enters their first name while already finished typing on signup, display full updated headline cleanly
  const headlineComplete = typedHeadlineLen >= current.headline.length;
  const bodyComplete = typedBodyLen >= current.body.length;

  const displayedHeadline = headlineComplete
    ? current.headline
    : current.headline.slice(0, typedHeadlineLen);
  const displayedBody = bodyComplete
    ? current.body
    : current.body.slice(0, typedBodyLen);

  return (
    <div className="h-full flex flex-col justify-between gap-8">
      {/* Brand Wordmark Header */}
      <div className="flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-2xl bg-forest-900 border border-forest-700 p-1.5 flex items-center justify-center shrink-0">
          <img src="/logo.png" alt="Nexora Logo" className="w-full h-full object-contain" />
        </div>
        <div>
          <div className="font-title text-xl font-bold tracking-[0.12em] text-cloud leading-none">
            NEXORA
          </div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-forest-400 mt-1">
            Nexora Personal
          </p>
        </div>
      </div>

      {/* Typewriter Welcome / Return Greeting with Zero Layout Shift */}
      <div className="space-y-4 my-auto">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-forest-900 border border-forest-700 font-mono text-[10px] font-bold uppercase tracking-widest text-cloud">
          <BadgeIcon className="w-3 h-3" />
          <span>{current.pill}</span>
        </span>

        {/* Grid stacking reserves exact height while typing with zero overlap */}
        <div className="grid">
          <h2
            aria-hidden="true"
            className="col-start-1 row-start-1 font-display text-3xl sm:text-[2.15rem] font-semibold leading-[1.12] tracking-tight opacity-0 select-none pointer-events-none"
          >
            {current.headline}
          </h2>
          <h2 className="col-start-1 row-start-1 font-display text-3xl sm:text-[2.15rem] font-semibold text-foreground leading-[1.12] tracking-tight">
            <span>{displayedHeadline}</span>
            {!headlineComplete && (
              <span
                aria-hidden="true"
                className="inline-block w-[2px] h-[0.88em] bg-cloud align-middle ml-1 animate-pulse"
              />
            )}
          </h2>
        </div>

        <div className="grid max-w-sm">
          <p
            aria-hidden="true"
            className="col-start-1 row-start-1 text-sm sm:text-[15px] leading-relaxed opacity-0 select-none pointer-events-none"
          >
            {current.body}
          </p>
          <p className="col-start-1 row-start-1 text-sm sm:text-[15px] text-forest-300 leading-relaxed">
            <span>{displayedBody}</span>
            {headlineComplete && !bodyComplete && (
              <span
                aria-hidden="true"
                className="inline-block w-[1.5px] h-[1em] bg-cloud/85 align-middle ml-0.5 animate-pulse"
              />
            )}
          </p>
        </div>

        <div className="pt-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-forest-900/75 border border-forest-800 text-xs text-forest-200">
            <ShieldCheck className="w-4 h-4 text-cloud shrink-0" />
            <span>{current.note}</span>
          </div>
        </div>
      </div>

      {/* Minimal Footer */}
      <div className="hidden lg:block pt-2 border-t border-forest-800/80 text-[11px] font-mono uppercase tracking-widest text-forest-400">
        Adaptive Educational Intelligence · Personal
      </div>
    </div>
  );
}
