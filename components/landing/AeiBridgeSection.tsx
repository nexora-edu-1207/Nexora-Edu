'use client';

import React, { useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  Cpu,
  Rocket,
  Sparkles,
  TrendingUp,
  UserCheck,
} from 'lucide-react';

type BridgeFocus = 'personal' | 'aei' | 'campus';
type RadialCardId = 'needed' | 'can-do' | 'grow' | 'roadmap';

interface AeiBridgeSectionProps {
  onGetStarted: () => void;
}

const WAVEFORM_HEIGHTS = [28, 45, 72, 95, 58, 86, 40, 100, 66, 82, 46, 62, 30];

/**
 * Combines the connected Nexora Personal <-> AEI <-> Nexora Campus bridge at the top
 * with an interactive radial "Explore AEI" hub tailored for Nexora Personal below.
 */
export function AeiBridgeSection({ onGetStarted }: AeiBridgeSectionProps) {
  const [focus, setFocus] = useState<BridgeFocus>('aei');
  const [activeCard, setActiveCard] = useState<RadialCardId>('needed');

  return (
    <section
      id="journey"
      className="relative px-4 sm:px-6 lg:px-8 py-20 border-t border-forest-800/70 bg-forest-900/20 overflow-hidden"
    >
      <div className="max-w-7xl mx-auto space-y-14">
        {/* Heading */}
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-forest-900 border border-forest-700 font-mono text-[10px] font-bold uppercase tracking-widest text-cloud">
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>THE CONNECTED AEI BRIDGE</span>
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-foreground leading-tight">
            Personal, AEI &amp; Campus in one living bridge.
          </h2>
          <p className="text-sm sm:text-base text-forest-300 leading-relaxed">
            Nexora bridges every individual learner in Nexora Personal directly through Adaptive Educational Intelligence into Campus readiness.
          </p>
        </div>

        {/* 1. Top Bridge Strip (Personal <-> Powered By AEI <-> Campus) */}
        <div className="rounded-3xl border border-forest-700 bg-forest-950/90 p-5 sm:p-7 shadow-xl">
          <div className="grid grid-cols-1 lg:grid-cols-11 gap-4 items-center">
            <button
              type="button"
              onClick={() => setFocus('personal')}
              className={`lg:col-span-3 rounded-2xl p-5 text-left border transition-all duration-200 cursor-pointer ${
                focus === 'personal'
                  ? 'bg-forest-850 border-cloud shadow-[0_0_0_1px_rgba(244,247,245,0.22)] -translate-y-0.5'
                  : 'bg-forest-900/90 border-forest-700 hover:border-cloud/45'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-forest-950 border border-forest-700 text-cloud">
                  PERSONAL
                </span>
                <UserCheck className="w-4 h-4 text-cloud" />
              </div>
              <h3 className="font-display text-lg font-semibold text-foreground">Nexora Personal</h3>
              <p className="text-xs text-forest-300 mt-1">
                Student context, pathgraph, Skills Zone &amp; portfolio readiness.
              </p>
            </button>

            <div className="hidden lg:flex lg:col-span-1 items-center justify-center relative" aria-hidden="true">
              <div className="w-full h-[2px] bg-gradient-to-r from-forest-700 via-cloud/80 to-forest-700 relative overflow-hidden rounded-full">
                <div className="absolute inset-y-0 w-6 bg-cloud blur-[1px] animate-[pulse_1.6s_ease-in-out_infinite] left-1/3" />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setFocus('aei')}
              className={`lg:col-span-3 rounded-2xl p-5 text-left border transition-all duration-200 cursor-pointer ${
                focus === 'aei'
                  ? 'bg-cloud text-forest-950 border-cloud shadow-lg -translate-y-0.5'
                  : 'bg-forest-900 border-cloud/40 text-foreground hover:border-cloud'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-forest-950 text-cloud border border-forest-700">
                  AEI CORE
                </span>
                <Cpu className="w-4 h-4" />
              </div>
              <h3 className="font-display text-lg font-semibold">Powered By AEI</h3>
              <p
                className={`text-xs mt-1 ${
                  focus === 'aei' ? 'text-forest-800 font-medium' : 'text-forest-300'
                }`}
              >
                Real-time eligibility, trust, skills sync &amp; recommendation calibration.
              </p>
            </button>

            <div className="hidden lg:flex lg:col-span-1 items-center justify-center relative" aria-hidden="true">
              <div className="w-full h-[2px] bg-gradient-to-r from-forest-700 via-cloud/80 to-forest-700 relative overflow-hidden rounded-full">
                <div className="absolute inset-y-0 w-6 bg-cloud blur-[1px] animate-[pulse_1.6s_ease-in-out_infinite] left-1/2" />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setFocus('campus')}
              className={`lg:col-span-3 rounded-2xl p-5 text-left border transition-all duration-200 cursor-pointer ${
                focus === 'campus'
                  ? 'bg-forest-850 border-cloud shadow-[0_0_0_1px_rgba(244,247,245,0.22)] -translate-y-0.5'
                  : 'bg-forest-900/90 border-forest-700 hover:border-cloud/45'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-forest-950 border border-forest-700 text-cloud">
                  CAMPUS
                </span>
                <Building2 className="w-4 h-4 text-cloud" />
              </div>
              <h3 className="font-display text-lg font-semibold text-foreground">Nexora Campus</h3>
              <p className="text-xs text-forest-300 mt-1">
                Institutional readiness, cohort mapping &amp; outcomes pipeline.
              </p>
            </button>
          </div>
        </div>

        {/* 2. Radial "Explore AEI" Hub for Nexora Personal (Modeled cleanly on Radial Hub Architecture) */}
        <div className="relative rounded-3xl border border-forest-700 bg-forest-950 p-6 sm:p-10 lg:p-12 overflow-hidden shadow-2xl">
          <div className="pointer-events-none absolute inset-0 auth-dotted-grid-bg" aria-hidden="true" />

          {/* Desktop / Tablet Radial Layout + Side Reading Objective */}
          <div className="relative z-10 space-y-10">
            {/* Top Row: Reading Objective Left + Top Floating AEI Card Center/Right */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Special Reading Objective Block */}
              <div className="lg:col-span-5 space-y-4">
                <div className="space-y-1.5">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cloud/85 block">
                    NEXORA PERSONAL · ADAPTIVE EDUCATIONAL INTELLIGENCE
                  </span>
                  <h3 className="font-display text-3xl sm:text-4xl font-semibold text-foreground tracking-tight">
                    Explore AEI
                  </h3>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-forest-400">
                    ADAPTIVE EDUCATIONAL INTELLIGENCE
                  </p>
                </div>

                <p className="text-sm text-forest-300 leading-relaxed max-w-md">
                  AEI is the personal guidance intelligence built around every learner in Nexora Personal. It reads what is actually needed for your target stream, shows what can be done right now without confusion, and maps out-of-the-box Skills Zone growth alongside your academics.
                </p>

                <p className="text-sm font-semibold text-foreground">
                  Not sure what your next move should be?{' '}
                  <span className="text-cloud underline decoration-cloud/45 underline-offset-4">
                    AEI maps it out.
                  </span>
                </p>
              </div>

              {/* Top Pinned Card: WHAT IS NEEDED */}
              <div className="lg:col-span-7 flex flex-col sm:flex-row items-start lg:justify-center gap-4 lg:pt-2">
                <div className="relative w-full sm:max-w-xs">
                  <div
                    aria-hidden="true"
                    className="w-10 h-2.5 bg-forest-800/90 border border-forest-700 rounded-sm mx-auto -mb-1.5 relative z-10"
                  />
                  <button
                    type="button"
                    onClick={() => setActiveCard('needed')}
                    className={`w-full rounded-2xl p-5 text-left border transition-all duration-200 cursor-pointer ${
                      activeCard === 'needed'
                        ? 'bg-forest-900 border-cloud/80 shadow-xl'
                        : 'bg-forest-900/90 border-forest-700 hover:border-cloud/45'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-forest-400 mb-2">
                      <Compass className="w-3.5 h-3.5 text-cloud" />
                      <span>WHAT IS NEEDED</span>
                    </div>
                    <p className="font-display text-lg font-semibold text-foreground leading-snug">
                      &ldquo;What marks, subjects &amp; entrance gates do I actually need?&rdquo;
                    </p>
                    <div className="mt-4 pt-3 border-t border-forest-800 flex items-center justify-between text-[11px] font-mono">
                      <span className="text-forest-400">CONTEXT + ELIGIBILITY</span>
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        VERIFIED
                      </span>
                    </div>
                  </button>
                </div>

                {/* Margin Annotation */}
                <div className="sm:max-w-[175px] pt-2 text-xs text-forest-300 leading-relaxed">
                  AEI checks prerequisites early and tells you{' '}
                  <span className="text-cloud font-semibold underline decoration-cloud/40 underline-offset-2">
                    what is needed
                  </span>{' '}
                  before you commit.
                </div>
              </div>
            </div>

            {/* Middle Row: Left Floating Card <-> Center AEI Orbital Hub <-> Right Floating Card */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              {/* Left Pinned Card: WHAT CAN BE DONE */}
              <div className="lg:col-span-4 space-y-3">
                <div className="relative">
                  <div
                    aria-hidden="true"
                    className="w-10 h-2.5 bg-forest-800/90 border border-forest-700 rounded-sm mx-auto -mb-1.5 relative z-10"
                  />
                  <button
                    type="button"
                    onClick={() => setActiveCard('can-do')}
                    className={`w-full rounded-2xl p-5 text-left border transition-all duration-200 cursor-pointer ${
                      activeCard === 'can-do'
                        ? 'bg-forest-900 border-cloud/80 shadow-xl'
                        : 'bg-forest-900/90 border-forest-700 hover:border-cloud/45'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-forest-400 mb-2">
                      <Sparkles className="w-3.5 h-3.5 text-cloud" />
                      <span>WHAT CAN BE DONE</span>
                    </div>
                    <p className="font-display text-base font-semibold text-foreground leading-snug mb-3">
                      &ldquo;Show every realistic degree, diploma &amp; backup route I can take.&rdquo;
                    </p>
                    <div className="space-y-1.5 rounded-xl bg-forest-950 border border-forest-800 p-3 font-mono text-[10px]">
                      <div className="flex justify-between gap-2">
                        <span className="text-forest-400">PRIMARY:</span>
                        <span className="text-cloud font-bold">B.Tech AI &amp; Systems</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-forest-400">WHAT-IF:</span>
                        <span className="text-forest-200">Polytechnic → NIT Lateral</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-forest-400">FIT MATCH:</span>
                        <span className="text-emerald-400 font-bold">PathGraph Ready</span>
                      </div>
                    </div>
                  </button>
                </div>

                <p className="text-xs text-forest-300 leading-relaxed px-1">
                  See <span className="text-cloud font-semibold underline decoration-cloud/40 underline-offset-2">what can be done</span> cleanly — with live fallback options ready.
                </p>
              </div>

              {/* Center AEI Focal Ring */}
              <div className="lg:col-span-4 flex flex-col items-center justify-center py-6">
                <div className="relative w-60 h-60 sm:w-64 sm:h-64 flex items-center justify-center">
                  {/* Outer Dashed Ring + Orbital Dots */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border border-dashed border-forest-700"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-4 rounded-full border border-forest-800"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-cloud"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute top-1/2 -left-1.5 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-cloud/80"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-cloud/80"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-cloud"
                  />

                  {/* Center Core Content */}
                  <div className="text-center space-y-2.5 px-4">
                    <div className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-cloud leading-none">
                      AEI
                    </div>
                    <div className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-forest-300">
                      [ ADAPTIVE INTELLIGENCE ]
                    </div>

                    {/* Pulsing Visualizer Bars */}
                    <div
                      className="h-7 flex items-center justify-center gap-1 pt-1"
                      aria-hidden="true"
                    >
                      {WAVEFORM_HEIGHTS.map((pct, i) => (
                        <span
                          key={i}
                          className="w-1 rounded-full bg-cloud/85 animate-pulse"
                          style={{
                            height: `${Math.max(25, pct)}%`,
                            animationDelay: `${i * 0.09}s`,
                          }}
                        />
                      ))}
                    </div>

                    <div className="text-[11px] font-mono italic text-forest-400">
                      guiding personally...
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Pinned Card: HOW YOU CAN GROW (Academics + Skills Zone) */}
              <div className="lg:col-span-4 space-y-3">
                <div className="relative">
                  <div
                    aria-hidden="true"
                    className="w-10 h-2.5 bg-forest-800/90 border border-forest-700 rounded-sm mx-auto -mb-1.5 relative z-10"
                  />
                  <button
                    type="button"
                    onClick={() => setActiveCard('grow')}
                    className={`w-full rounded-2xl p-5 text-left border transition-all duration-200 cursor-pointer ${
                      activeCard === 'grow'
                        ? 'bg-forest-900 border-cloud/80 shadow-xl'
                        : 'bg-forest-900/90 border-forest-700 hover:border-cloud/45'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-forest-400 mb-2">
                      <TrendingUp className="w-3.5 h-3.5 text-cloud" />
                      <span>WHERE YOU CAN GROW</span>
                    </div>
                    <p className="font-display text-base font-semibold text-foreground leading-snug mb-3">
                      &ldquo;How do I build skills out of the box alongside exams?&rdquo;
                    </p>
                    <div className="rounded-xl bg-forest-950 border border-forest-800 p-3 text-xs text-forest-300 leading-relaxed">
                      Pair your core syllabus with hands-on AI builds &amp; real projects inside your <span className="text-cloud font-semibold">Skills Zone</span> — synced weekly by SkillGap &amp; Growth.
                    </div>
                    <div className="mt-3 flex items-center justify-end text-[11px] font-mono text-emerald-400 font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                      ACADEMICS + SKILLS SYNCED
                    </div>
                  </button>
                </div>

                <p className="text-xs text-forest-300 leading-relaxed px-1">
                  Learn out of the box and unlock{' '}
                  <span className="text-cloud font-semibold underline decoration-cloud/40 underline-offset-2">
                    real growth areas
                  </span>{' '}
                  next to your classes.
                </p>
              </div>
            </div>

            {/* Bottom Row: Bottom Pinned Action Card + CTA */}
            <div className="flex flex-col md:flex-row items-center justify-center gap-6 pt-2">
              <div className="relative w-full max-w-sm">
                <div
                  aria-hidden="true"
                  className="w-10 h-2.5 bg-forest-800/90 border border-forest-700 rounded-sm mx-auto -mb-1.5 relative z-10"
                />
                <button
                  type="button"
                  onClick={() => setActiveCard('roadmap')}
                  className={`w-full rounded-2xl p-5 text-left border transition-all duration-200 cursor-pointer ${
                    activeCard === 'roadmap'
                      ? 'bg-forest-900 border-cloud/80 shadow-xl'
                      : 'bg-forest-900/90 border-forest-700 hover:border-cloud/45'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-forest-400">
                      CONTINUOUS FOLLOW-THROUGH
                    </span>
                    <span className="font-mono text-[10px] text-emerald-400 font-bold">LIVE LOOP</span>
                  </div>
                  <p className="font-display text-base font-semibold text-foreground leading-snug">
                    &ldquo;Keep my weekly roadmap, deadlines &amp; mentor check-ins moving.&rdquo;
                  </p>
                </button>
              </div>

              <div className="text-center md:text-left space-y-3 max-w-xs">
                <p className="text-xs text-forest-300 leading-relaxed">
                  Keep your momentum going — AEI adapts automatically as your marks and skills evolve.
                </p>
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="group min-h-[46px] inline-flex items-center gap-2.5 px-6 py-3 rounded-2xl bg-cloud text-forest-950 font-bold text-sm hover:bg-cloud-bright shadow-md transition cursor-pointer"
                >
                  <Rocket className="w-4 h-4" />
                  <span>Start With Nexora Personal</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
