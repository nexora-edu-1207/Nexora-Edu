'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { ResponsiveStage } from '@/components/ui/ResponsiveStage';
import { ScrollReveal } from '@/components/ui/ScrollReveal';

type RadialCardId = 'needed' | 'can-do' | 'grow' | 'roadmap';

interface AeiBridgeSectionProps {
  onGetStarted?: () => void;
}

const ACTIVE_CAPTION: Record<RadialCardId, string> = {
  needed: 'Checking stream & exam prerequisites',
  'can-do': 'Mapping primary & backup pathways',
  grow: 'Syncing Skills Zone with academics',
  roadmap: 'Keeping weekly milestones moving',
};

/**
 * Full-bleed matte-papered "Explore AEI" sticky-notes showcase with quiet centered AEI hub.
 */
export function AeiBridgeSection(_props: AeiBridgeSectionProps) {
  const [activeCard, setActiveCard] = useState<RadialCardId>('needed');

  return (
    <section
      id="explore-aei"
      className="relative overflow-hidden section-recessed-forest"
    >
      {/* FULL-BLEED PAPERED "Explore AEI" SHOWCASE WITH AUTHENTIC STICKY NOTES */}
      <div className="relative py-24 nexora-paper-surface overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.075] nexora-paper-grain"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 auth-dotted-grid-bg opacity-70"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#050907] to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#050907] to-transparent"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal delay={120}>
            <ResponsiveStage designWidth={980}>
              <div className="space-y-14 py-2">
                {/* Top Row: Reading Objective Left + Top Sticky Paper Note */}
                <div className="grid grid-cols-12 gap-8 items-start">
                  <div className="col-span-5 space-y-4">
                    <div className="space-y-1.5">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cloud/85 block">
                        NEXORA PERSONAL · ADAPTIVE EDUCATIONAL INTELLIGENCE
                      </span>
                      <h3 className="font-display text-4xl font-semibold text-foreground tracking-tight">
                        Explore AEI
                      </h3>
                      <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-forest-300">
                        ADAPTIVE EDUCATIONAL INTELLIGENCE
                      </p>
                    </div>

                    <p className="text-sm text-forest-200/90 leading-relaxed max-w-md">
                      AEI is the personal guidance intelligence built around every learner in Nexora Personal. It reads what is actually needed for your target stream, shows what can be done right now without confusion, and maps out-of-the-box Skills Zone growth alongside your academics.
                    </p>

                    <p className="text-sm font-semibold text-foreground">
                      Not sure what your next move should be?{' '}
                      <span className="text-cloud underline decoration-cloud/45 underline-offset-4">
                        AEI maps it out.
                      </span>
                    </p>
                  </div>

                  {/* Sticky Note 1: WHAT IS NEEDED (Cloud White Paper Sheet + Washi Tape + Checklist) */}
                  <div className="col-span-7 flex flex-row items-start justify-center gap-6 pt-3">
                    <div className="relative w-full max-w-[310px] -rotate-[2deg] hover:rotate-0 transition-transform duration-300">
                      {/* Diagonal Striped Tape at Top */}
                      <div
                        aria-hidden="true"
                        className="nexora-washi-tape w-16 h-6 rounded-[2px] mx-auto -mb-3 relative z-20 -rotate-3"
                      />
                      <button
                        type="button"
                        onClick={() => setActiveCard('needed')}
                        className={`nexora-paper-note w-full rounded-[4px] p-5 pb-7 text-left border-2 transition-all duration-300 cursor-pointer relative overflow-hidden ${
                          activeCard === 'needed'
                            ? 'border-[#08100C] -translate-y-1'
                            : 'border-[#08100C]/80 hover:-translate-y-0.5'
                        }`}
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 opacity-[0.12] nexora-paper-grain"
                        />
                        <div className="relative z-10 space-y-3">
                          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-forest-950/15">
                            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-extrabold uppercase tracking-widest text-forest-950">
                              <Compass className="w-3.5 h-3.5" />
                              WHAT IS NEEDED
                            </span>
                            <span className="font-mono text-[9px] font-bold uppercase text-emerald-800">
                              ✓ VERIFIED
                            </span>
                          </div>

                          <p className="font-display text-lg font-bold text-forest-950 leading-snug">
                            &ldquo;What marks, subjects &amp; gates do I actually need?&rdquo;
                          </p>

                          {/* Handwritten Sticky-Note Checklist Lines */}
                          <div className="space-y-2 pt-1 font-mono text-[11px] font-semibold text-forest-900">
                            <div className="flex items-center gap-2.5">
                              <span className="w-3.5 h-3.5 rounded-[2px] border-[1.5px] border-forest-950 inline-flex items-center justify-center text-[9px] font-black text-forest-950 bg-forest-950/10">
                                ✓
                              </span>
                              <span className="flex-1 border-b border-dashed border-forest-950/35 pb-0.5">
                                Stream prerequisites checked
                              </span>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <span className="w-3.5 h-3.5 rounded-[2px] border-[1.5px] border-forest-950 inline-flex items-center justify-center text-[9px] font-black text-forest-950 bg-forest-950/10">
                                ✓
                              </span>
                              <span className="flex-1 border-b border-dashed border-forest-950/35 pb-0.5">
                                Cutoff &amp; score boundaries
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="nexora-paper-curl" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="max-w-[180px] pt-6 text-xs text-forest-300 leading-relaxed">
                      AEI checks prerequisites early and tells you{' '}
                      <span className="text-cloud font-semibold underline decoration-cloud/45 underline-offset-2">
                        what is needed
                      </span>{' '}
                      before you commit.
                    </div>
                  </div>
                </div>

                {/* Middle Row: Left Sticky Note <-> Quiet Clean Centered AEI <-> Right Sticky Note */}
                <div className="grid grid-cols-12 gap-8 items-center">
                  {/* Sticky Note 2: WHAT CAN BE DONE (With Metallic Side Paperclip) */}
                  <div className="col-span-4 space-y-4">
                    <div className="relative rotate-[1.8deg] hover:rotate-0 transition-transform duration-300">
                      <div
                        aria-hidden="true"
                        className="nexora-washi-tape w-16 h-6 rounded-[2px] mx-auto -mb-3 relative z-20 rotate-2"
                      />
                      {/* Realistic Metallic Side Paperclip */}
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 36 74"
                        className="w-7 h-14 -left-4 top-1/3 absolute z-30 text-cloud drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                      >
                        <path d="M12 20V54C12 62 24 62 24 54V14C24 6 7 6 7 14V48" />
                      </svg>

                      <button
                        type="button"
                        onClick={() => setActiveCard('can-do')}
                        className={`nexora-paper-note w-full rounded-[4px] p-5 pb-7 text-left border-2 transition-all duration-300 cursor-pointer relative overflow-hidden ${
                          activeCard === 'can-do'
                            ? 'border-[#08100C] -translate-y-1'
                            : 'border-[#08100C]/80 hover:-translate-y-0.5'
                        }`}
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 opacity-[0.12] nexora-paper-grain"
                        />
                        <div className="relative z-10">
                          <div className="flex items-center gap-1.5 font-mono text-[10px] font-extrabold uppercase tracking-widest text-forest-950 pb-1.5 mb-2.5 border-b border-forest-950/15">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>WHAT CAN BE DONE</span>
                          </div>
                          <p className="font-display text-base font-bold text-forest-950 leading-snug mb-3">
                            &ldquo;Show every realistic degree, diploma &amp; backup route.&rdquo;
                          </p>
                          <div className="space-y-1.5 border-t border-dashed border-forest-950/30 pt-2.5 font-mono text-[10px]">
                            <div className="flex justify-between gap-2">
                              <span className="text-forest-700 font-bold">PRIMARY:</span>
                              <span className="text-forest-950 font-extrabold">B.Tech AI &amp; Systems</span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-forest-700 font-bold">BACKUP:</span>
                              <span className="text-forest-900 font-bold">Polytechnic → NIT Lateral</span>
                            </div>
                          </div>
                        </div>
                        <div className="nexora-paper-curl" aria-hidden="true" />
                      </button>
                    </div>

                    <p className="text-xs text-forest-300 leading-relaxed px-1">
                      See{' '}
                      <span className="text-cloud font-semibold underline decoration-cloud/45 underline-offset-2">
                        what can be done
                      </span>{' '}
                      cleanly — with live fallback options ready.
                    </p>
                  </div>

                  {/* Quiet Clean Centered AEI */}
                  <div className="col-span-4 flex flex-col items-center justify-center py-8">
                    <div className="relative text-center space-y-3 px-6 py-8">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-full bg-cloud/[0.045] blur-2xl animate-pulse"
                      />

                      <div className="relative z-10 space-y-2.5">
                        <div className="font-display text-6xl sm:text-7xl font-bold tracking-tight text-cloud leading-none">
                          AEI
                        </div>
                        <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-forest-300">
                          Adaptive Educational Intelligence
                        </div>
                        <div className="pt-2 flex items-center justify-center gap-2 text-[11px] font-mono text-forest-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          <span>{ACTIVE_CAPTION[activeCard]}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Sticky Note 3: WHERE YOU CAN GROW */}
                  <div className="col-span-4 space-y-4">
                    <div className="relative -rotate-[1.6deg] hover:rotate-0 transition-transform duration-300">
                      <div
                        aria-hidden="true"
                        className="nexora-washi-tape w-16 h-6 rounded-[2px] mx-auto -mb-3 relative z-20 -rotate-2"
                      />
                      <button
                        type="button"
                        onClick={() => setActiveCard('grow')}
                        className={`nexora-paper-note w-full rounded-[4px] p-5 pb-7 text-left border-2 transition-all duration-300 cursor-pointer relative overflow-hidden ${
                          activeCard === 'grow'
                            ? 'border-[#08100C] -translate-y-1'
                            : 'border-[#08100C]/80 hover:-translate-y-0.5'
                        }`}
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 opacity-[0.12] nexora-paper-grain"
                        />
                        <div className="relative z-10">
                          <div className="flex items-center gap-1.5 font-mono text-[10px] font-extrabold uppercase tracking-widest text-forest-950 pb-1.5 mb-2.5 border-b border-forest-950/15">
                            <TrendingUp className="w-3.5 h-3.5" />
                            <span>WHERE YOU CAN GROW</span>
                          </div>
                          <p className="font-display text-base font-bold text-forest-950 leading-snug mb-3">
                            &ldquo;How do I build skills out of the box alongside exams?&rdquo;
                          </p>
                          <div className="border-t border-dashed border-forest-950/30 pt-2.5 text-xs font-medium text-forest-900 leading-relaxed">
                            Pair your syllabus with hands-on AI &amp; portfolio builds in your{' '}
                            <span className="font-bold text-forest-950 underline decoration-forest-950/40 underline-offset-2">
                              Skills Zone
                            </span>
                            .
                          </div>
                          <div className="mt-3 flex items-center text-[11px] font-mono text-emerald-800 font-extrabold">
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                            ACADEMICS + SKILLS SYNCED
                          </div>
                        </div>
                        <div className="nexora-paper-curl" aria-hidden="true" />
                      </button>
                    </div>

                    <p className="text-xs text-forest-300 leading-relaxed px-1">
                      Learn out of the box and unlock{' '}
                      <span className="text-cloud font-semibold underline decoration-cloud/45 underline-offset-2">
                        real growth areas
                      </span>{' '}
                      next to your classes.
                    </p>
                  </div>
                </div>

                {/* Bottom Row: Centered Sticky Note 4 */}
                <div className="flex flex-row items-center justify-center pt-2">
                  <div className="relative w-full max-w-[360px] rotate-[1deg] hover:rotate-0 transition-transform duration-300">
                    <div
                      aria-hidden="true"
                      className="nexora-washi-tape w-16 h-6 rounded-[2px] mx-auto -mb-3 relative z-20 rotate-3"
                    />
                    <button
                      type="button"
                      onClick={() => setActiveCard('roadmap')}
                      className={`nexora-paper-note w-full rounded-[4px] p-5 pb-7 text-left border-2 transition-all duration-300 cursor-pointer relative overflow-hidden ${
                        activeCard === 'roadmap'
                          ? 'border-[#08100C] -translate-y-1'
                          : 'border-[#08100C]/80 hover:-translate-y-0.5'
                      }`}
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 opacity-[0.12] nexora-paper-grain"
                      />
                      <div className="relative z-10">
                        <div className="flex items-center justify-between gap-2 pb-1.5 mb-2 border-b border-forest-950/15">
                          <span className="font-mono text-[10px] font-extrabold uppercase tracking-widest text-forest-950">
                            CONTINUOUS FOLLOW-THROUGH
                          </span>
                          <span className="font-mono text-[10px] text-emerald-800 font-extrabold">
                            LIVE LOOP
                          </span>
                        </div>
                        <p className="font-display text-base font-bold text-forest-950 leading-snug">
                          &ldquo;Keep my weekly roadmap, deadlines &amp; mentor check-ins moving.&rdquo;
                        </p>
                      </div>
                      <div className="nexora-paper-curl" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </ResponsiveStage>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
