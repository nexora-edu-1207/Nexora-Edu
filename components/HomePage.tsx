'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Lenis from 'lenis';
import { ArrowRight, ChevronDown, LogIn, Menu, X } from 'lucide-react';
import { AeiWorkflowCanvas } from '@/components/landing/AeiWorkflowCanvas';
import { AeiBridgeSection } from '@/components/landing/AeiBridgeSection';
import { ZeroGuessworkSection } from '@/components/landing/ZeroGuessworkSection';
import { AeiFolderCard } from '@/components/landing/AeiFolderCard';
import { ScrollReveal } from '@/components/ui/ScrollReveal';

const HERO_LINE_1 = 'Build Your Future.';
const HERO_LINE_2 = 'Intelligently.';
const HERO_FULL_LEN = HERO_LINE_1.length + HERO_LINE_2.length;

export default function HomePage() {
  const router = useRouter();
  const lenisRef = useRef<Lenis | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [typedLen, setTypedLen] = useState(0);

  // Silky slow damped smooth scroll powered by Lenis
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const lenis = new Lenis({
      duration: 1.65,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.72,
      touchMultiplier: 1.15,
    });

    lenisRef.current = lenis;

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  const scrollToSection = useCallback((selector: string, e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    setMobileNavOpen(false);
    if (lenisRef.current) {
      lenisRef.current.scrollTo(selector, { duration: 1.75 });
      return;
    }
    const target = document.querySelector(selector);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setTypedLen(HERO_FULL_LEN);
      return;
    }

    let cancelled = false;
    let idx = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const tick = () => {
      if (cancelled) return;
      idx += 1;
      setTypedLen(idx);
      if (idx < HERO_FULL_LEN) {
        const delay = idx === HERO_LINE_1.length ? 240 : 52;
        timer = setTimeout(tick, delay);
      }
    };

    timer = setTimeout(tick, 180);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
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
      className={`nexora-landing-visible min-h-dvh bg-forest-950 text-foreground overflow-x-clip transition-all duration-300 ease-out ${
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
                href="#why-nexora"
                onClick={(e) => scrollToSection('#why-nexora', e)}
                className="text-sm font-semibold text-forest-300 hover:text-cloud transition"
              >
                Core AEI Engines
              </a>
              <a
                href="#journey"
                onClick={(e) => scrollToSection('#journey', e)}
                className="text-sm font-semibold text-forest-300 hover:text-cloud transition"
              >
                Personal ↔ Campus
              </a>
              <a
                href="#aei-pillars"
                onClick={(e) => scrollToSection('#aei-pillars', e)}
                className="text-sm font-semibold text-forest-300 hover:text-cloud transition"
              >
                AEI Workflow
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
              href="#why-nexora"
              onClick={(e) => scrollToSection('#why-nexora', e)}
              className="block w-full text-left text-sm font-semibold text-forest-300 hover:text-cloud py-2.5 transition"
            >
              Core AEI Engines
            </a>
            <a
              href="#journey"
              onClick={(e) => scrollToSection('#journey', e)}
              className="block w-full text-left text-sm font-semibold text-forest-300 hover:text-cloud py-2.5 transition"
            >
              Personal ↔ Campus
            </a>
            <a
              href="#aei-pillars"
              onClick={(e) => scrollToSection('#aei-pillars', e)}
              className="block w-full text-left text-sm font-semibold text-forest-300 hover:text-cloud py-2.5 transition"
            >
              AEI Workflow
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

      {/* ─── HERO SECTION (WINDOW-FITTING 2-COLUMN SPLIT) ─── */}
      <section className="relative min-h-[100dvh] flex flex-col justify-center px-4 sm:px-6 lg:px-8 pt-24 pb-12 overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none auth-dotted-grid-bg"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 68% 55% at 62% 45%, rgba(22, 46, 33, 0.34) 0%, transparent 72%)',
          }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-b from-transparent to-[#050907] z-0"
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-7xl mx-auto w-full py-2">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Column: Typewriter Hero Copy */}
            <div className="lg:col-span-6 text-center lg:text-left space-y-6">
              <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full border border-forest-700 bg-forest-900">
                <span className="w-2 h-2 rounded-full bg-cloud" />
                <span className="text-xs font-mono font-bold text-cloud tracking-wider uppercase">
                  Adaptive Educational Intelligence
                </span>
              </div>

              {/* Zero-Shift Typewriter Headline */}
              <div className="grid">
                <h1
                  aria-hidden="true"
                  className="col-start-1 row-start-1 font-display text-4xl sm:text-5xl md:text-6xl xl:text-[4.1rem] font-black tracking-tight leading-[1.06] opacity-0 select-none pointer-events-none"
                >
                  {HERO_LINE_1}
                  <br />
                  {HERO_LINE_2}
                </h1>
                <h1 className="col-start-1 row-start-1 font-display text-4xl sm:text-5xl md:text-6xl xl:text-[4.1rem] font-black tracking-tight leading-[1.06] text-foreground">
                  <span>{HERO_LINE_1.slice(0, Math.min(typedLen, HERO_LINE_1.length))}</span>
                  {typedLen <= HERO_LINE_1.length && (
                    <span
                      aria-hidden="true"
                      className="inline-block w-[3px] h-[0.86em] bg-cloud align-middle ml-1 animate-pulse"
                    />
                  )}
                  <br />
                  {typedLen > HERO_LINE_1.length && (
                    <span className="bg-gradient-to-r from-cloud-bright via-cloud to-cloud-deep bg-clip-text text-transparent">
                      {HERO_LINE_2.slice(0, typedLen - HERO_LINE_1.length)}
                    </span>
                  )}
                  {typedLen > HERO_LINE_1.length && typedLen < HERO_FULL_LEN && (
                    <span
                      aria-hidden="true"
                      className="inline-block w-[3px] h-[0.86em] bg-cloud align-middle ml-1 animate-pulse"
                    />
                  )}
                </h1>
              </div>

              <div className="space-y-3 max-w-xl mx-auto lg:mx-0">
                <p className="text-base sm:text-lg text-forest-200 font-medium leading-relaxed">
                  NEXORA unites <span className="text-foreground font-bold">Nexora Personal</span> and{' '}
                  <span className="text-foreground font-bold">Nexora Campus</span> under one Adaptive Educational Intelligence system.
                </p>
                <p className="text-sm sm:text-base text-forest-400 font-medium leading-relaxed">
                  Built for real clarity — pairing structured academics with an out-of-the-box Skills Zone, live eligibility modeling, and executable roadmaps.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-6 pt-3">
                <button
                  onClick={goToAuth}
                  id="hero-get-started"
                  className="group min-h-[50px] inline-flex items-center justify-center gap-2.5 px-8 py-3.5 rounded-2xl bg-cloud text-forest-950 font-black text-base shadow-lg hover:bg-cloud-bright transition-all duration-200 cursor-pointer"
                >
                  <span>Start Now</span>
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </button>
                <a
                  href="#why-nexora"
                  onClick={(e) => scrollToSection('#why-nexora', e)}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest-300 hover:text-cloud transition-colors cursor-pointer py-2"
                >
                  <span>Inspect AEI Workflow</span>
                  <ChevronDown className="w-4 h-4 text-cloud/80" />
                </a>
              </div>
            </div>

            {/* Right Spacer on Desktop so Hero Text Stays Crisp Beside Full-Bleed Hand */}
            <div className="hidden lg:block lg:col-span-6" aria-hidden="true" />
          </div>
        </div>

        {/* Full-Bleed Right-Edge Hand & Folder Entry (Desktop: flush right viewport edge with crisp header clearance; Mobile/Tablet: pulls cleanly to right edge) */}
        <div className="relative z-10 w-[calc(100%+1rem)] sm:w-[calc(100%+1.5rem)] -mr-4 sm:-mr-6 ml-auto max-w-[540px] mt-6 lg:mt-0 lg:mr-0 lg:w-[44vw] lg:min-w-[480px] lg:max-w-[680px] lg:absolute lg:right-0 lg:top-[calc(50%+1.75rem)] lg:-translate-y-1/2">
          <AeiFolderCard onClick={() => scrollToSection('#aei-pillars')} />
        </div>
      </section>

      {/* ─── CORE AEI ENGINES 01–12 SEQUENCE WINDOW ─── */}
      <ZeroGuessworkSection onGetStarted={goToAuth} />

      {/* ─── CONNECTED BRIDGE + PAPERED EXPLORE AEI STICKY NOTES ─── */}
      <AeiBridgeSection onGetStarted={goToAuth} />

      {/* ─── AEI 12-ENGINE APPLE COMMAND WORKFLOW ─── */}
      <AeiWorkflowCanvas />

      {/* ─── BOTTOM CTA BANNER ─── */}
      <section className="relative px-4 sm:px-6 lg:px-8 py-24 overflow-hidden section-recessed-forest">
        <div className="section-elevation-glow" aria-hidden="true" />
        <ScrollReveal>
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
        </ScrollReveal>
      </section>
    </div>
  );
}
