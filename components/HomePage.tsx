'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, ChevronDown, LogIn, Menu, X } from 'lucide-react';
import { AeiWorkflowCanvas } from '@/components/landing/AeiWorkflowCanvas';
import { AeiBridgeSection } from '@/components/landing/AeiBridgeSection';
import { ZeroGuessworkSection } from '@/components/landing/ZeroGuessworkSection';

export default function HomePage() {
  const router = useRouter();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const goToAuth = useCallback(
    (e?: React.MouseEvent) => {
      if (e) e.preventDefault();
      if (exiting) return;
      setExiting(true);
      setTimeout(() => router.push('/auth'), 360);
    },
    [exiting, router]
  );

  return (
    <div
      className={`nexora-landing-visible min-h-dvh bg-forest-950 text-foreground overflow-x-hidden transition-all duration-300 ease-out ${
        exiting ? 'opacity-0 scale-[0.99]' : 'opacity-100 scale-100'
      }`}
    >
      {/* ─── STICKY TOP NAVIGATION ─── */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled
            ? 'bg-forest-950/96 backdrop-blur-xl border-b border-forest-700/80 shadow-[0_10px_35px_rgba(0,0,0,0.7)]'
            : 'bg-forest-950/92 backdrop-blur-xl border-b border-forest-800/90 shadow-[0_8px_24px_rgba(0,0,0,0.5)]'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <button
              onClick={goToAuth}
              className="flex items-center gap-3 cursor-pointer min-h-[44px] rounded-xl pr-2 text-left"
            >
              <img src="/logo.png" alt="Nexora Logo" className="w-8 h-8 object-contain shrink-0" />
              <div>
                <span className="font-title text-xl font-black tracking-[0.16em] text-foreground leading-none block">
                  NEXORA
                </span>
                <span className="font-mono text-[10px] font-semibold tracking-[0.12em] text-forest-300 block mt-0.5">
                  Powered By AEI
                </span>
              </div>
            </button>

            <nav aria-label="Landing navigation" className="hidden md:flex items-center gap-8">
              <a
                href="#aei-pillars"
                className="text-sm font-semibold text-forest-300 hover:text-cloud transition"
              >
                AEI Workflow
              </a>
              <a
                href="#journey"
                className="text-sm font-semibold text-forest-300 hover:text-cloud transition"
              >
                Personal ↔ Campus
              </a>
              <a
                href="#why-nexora"
                className="text-sm font-semibold text-forest-300 hover:text-cloud transition"
              >
                Why Nexora
              </a>
            </nav>

            <div className="hidden md:flex items-center gap-3">
              <button
                onClick={goToAuth}
                className="text-sm font-bold text-forest-300 hover:text-cloud transition px-4 py-2.5 min-h-[44px] rounded-xl hover:bg-forest-800/70 flex items-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In</span>
              </button>
              <button
                onClick={goToAuth}
                className="text-sm font-black px-5 py-2.5 min-h-[44px] rounded-xl bg-cloud text-forest-950 hover:bg-cloud-bright shadow-md transition cursor-pointer"
              >
                Get Started
              </button>
            </div>

            <button
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileNavOpen}
              className="md:hidden w-11 h-11 rounded-xl bg-forest-900 border border-forest-700 flex items-center justify-center text-foreground hover:border-cloud/50 transition cursor-pointer"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="md:hidden border-t border-forest-700 bg-forest-950/98 backdrop-blur-xl px-4 py-4 space-y-2">
            <a
              href="#aei-pillars"
              onClick={() => setMobileNavOpen(false)}
              className="block w-full text-left text-sm font-semibold text-forest-300 hover:text-cloud py-2.5 transition"
            >
              AEI Workflow
            </a>
            <a
              href="#journey"
              onClick={() => setMobileNavOpen(false)}
              className="block w-full text-left text-sm font-semibold text-forest-300 hover:text-cloud py-2.5 transition"
            >
              Personal ↔ Campus
            </a>
            <a
              href="#why-nexora"
              onClick={() => setMobileNavOpen(false)}
              className="block w-full text-left text-sm font-semibold text-forest-300 hover:text-cloud py-2.5 transition"
            >
              Why Nexora
            </a>
            <div className="pt-3 border-t border-forest-700 flex flex-col gap-2.5">
              <button
                onClick={goToAuth}
                className="text-center text-sm font-bold text-foreground py-3 px-4 rounded-xl border border-forest-700 bg-forest-900 hover:border-cloud/50 transition"
              >
                Sign In
              </button>
              <button
                onClick={goToAuth}
                className="text-center text-sm font-black py-3 px-4 rounded-xl bg-cloud text-forest-950"
              >
                Get Started
              </button>
            </div>
          </div>
        )}
      </header>

      {/* ─── HERO SECTION ─── */}
      <section className="relative min-h-[82vh] flex flex-col items-center justify-center px-4 sm:px-6 pt-28 pb-16 overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none auth-dotted-grid-bg"
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-5xl mx-auto text-center">
          <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full border border-forest-700 bg-forest-900 mb-8">
            <span className="w-2 h-2 rounded-full bg-cloud" />
            <span className="text-xs font-mono font-bold text-cloud tracking-wider uppercase">
              Adaptive Educational Intelligence
            </span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-black tracking-tight leading-[1.05] mb-6 text-foreground">
            Build Your Future.{' '}
            <span className="bg-gradient-to-r from-cloud-bright via-cloud to-cloud-deep bg-clip-text text-transparent block sm:inline">
              Intelligently.
            </span>
          </h1>

          <p className="text-base sm:text-lg md:text-xl text-forest-300 font-medium max-w-2xl mx-auto leading-relaxed mb-4">
            NEXORA unites <span className="text-foreground font-bold">Nexora Personal</span> and{' '}
            <span className="text-foreground font-bold">Nexora Campus</span> under one Adaptive Educational Intelligence system.
          </p>
          <p className="text-sm sm:text-base text-forest-400 font-medium max-w-xl mx-auto mb-10">
            Built for real clarity — pairing structured academics with an out-of-the-box Skills Zone, live eligibility modeling, and executable roadmaps.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              onClick={goToAuth}
              id="hero-get-started"
              className="group w-full sm:w-auto min-h-[52px] inline-flex items-center justify-center gap-2.5 px-8 py-3.5 rounded-2xl bg-cloud text-forest-950 font-black text-base shadow-lg hover:bg-cloud-bright transition-all duration-200 cursor-pointer"
            >
              <span>Enter Nexora Personal</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
            <a
              href="#aei-pillars"
              className="w-full sm:w-auto min-h-[52px] inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl border border-forest-700 bg-forest-900/90 text-foreground font-bold text-sm hover:border-cloud/55 hover:text-cloud transition-all duration-200"
            >
              <span>Inspect AEI Workflow</span>
              <ChevronDown className="w-4 h-4 text-cloud" />
            </a>
          </div>
        </div>
      </section>

      {/* ─── AEI 12-ENGINE APPLE COMMAND WORKFLOW ─── */}
      <AeiWorkflowCanvas />

      {/* ─── CONNECTED BRIDGE + OUT-OF-THE-BOX SKILLS ZONE ─── */}
      <AeiBridgeSection onGetStarted={goToAuth} />

      {/* ─── ZERO GUESSWORK ENGINEERED ARCHITECTURE ─── */}
      <ZeroGuessworkSection onGetStarted={goToAuth} />

      {/* ─── BOTTOM CTA BANNER ─── */}
      <section className="relative px-4 sm:px-6 lg:px-8 py-20 border-t border-forest-800/70 overflow-hidden">
        <div className="relative max-w-3xl mx-auto text-center">
          <p className="font-mono text-xs font-bold tracking-widest uppercase text-cloud mb-4">
            Ready when you are
          </p>
          <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-black text-foreground mb-6 leading-tight">
            Your education command<br />starts here.
          </h2>
          <p className="text-base sm:text-lg text-forest-300 font-medium mb-10 max-w-xl mx-auto">
            Create your Nexora Personal account to calibrate your academic track, Skills Zone priorities, and adaptive guidance pipeline.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              onClick={goToAuth}
              id="final-get-started"
              className="group w-full sm:w-auto min-h-[52px] inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-2xl bg-cloud text-forest-950 font-black text-base shadow-lg hover:bg-cloud-bright transition-all cursor-pointer"
            >
              <span>Create Free Account</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
            <button
              onClick={goToAuth}
              id="final-signin-cta"
              className="group w-full sm:w-auto min-h-[52px] inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-2xl border border-forest-600 bg-forest-900 text-foreground font-bold text-base hover:border-cloud/60 hover:text-cloud transition-all cursor-pointer"
            >
              <LogIn className="w-5 h-5 text-cloud" />
              <span>Sign In to Account</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
