'use client';

import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  CheckCircle2,
  Compass,
  Cpu,
  GitBranch,
  Layers,
  Map,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Terminal,
  TrendingUp,
  UserCheck,
  Zap,
} from 'lucide-react';
import { ResponsiveStage } from '@/components/ui/ResponsiveStage';
import { ScrollReveal } from '@/components/ui/ScrollReveal';

type OrchestrationPhase =
  | 'idle'
  | 'dispatch'
  | 'fanout'
  | 'processing'
  | 'converge'
  | 'output';

interface EngineSpec {
  order: number;
  id: string;
  name: string;
  shortName: string;
  domain: string;
  liveVerb: string;
  summary: string;
  command: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ORDERED_ENGINES: EngineSpec[] = [
  {
    order: 1,
    id: 'context',
    name: 'Context Engine',
    shortName: 'Context',
    domain: 'Profile',
    liveVerb: 'Parsing goal',
    summary: 'Structures your marks, current stream, strengths, constraints, and weekly study pace.',
    command: 'aei.context --parse student-profile',
    icon: Layers,
  },
  {
    order: 2,
    id: 'trust',
    name: 'Trust Engine',
    shortName: 'Trust',
    domain: 'Verify',
    liveVerb: 'Auditing data',
    summary: 'Cross-checks official entrance cutoffs, institution rules, and fee policies against live records.',
    command: 'aei.trust --audit official-cutoffs',
    icon: ShieldCheck,
  },
  {
    order: 3,
    id: 'eligibility',
    name: 'Eligibility Engine',
    shortName: 'Eligibility',
    domain: 'Gates',
    liveVerb: 'Checking gates',
    summary: 'Evaluates subject prerequisites, seat categories, and qualifying score bounds before filtering.',
    command: 'aei.eligibility --check prerequisites',
    icon: UserCheck,
  },
  {
    order: 4,
    id: 'pathgraph',
    name: 'PathGraph Engine',
    shortName: 'PathGraph',
    domain: 'Routes',
    liveVerb: 'Mapping routes',
    summary: 'Connects degree, diploma, lateral-entry, and interdisciplinary bridges into one graph.',
    command: 'aei.pathgraph --solve degree-edges',
    icon: GitBranch,
  },
  {
    order: 5,
    id: 'choice',
    name: 'Choice Engine',
    shortName: 'Choice',
    domain: 'Rank',
    liveVerb: 'Scoring fit',
    summary: 'Ranks eligible tracks cleanly by academic fit, effort balance, and long-term optionality.',
    command: 'aei.choice --score branch-fit',
    icon: Compass,
  },
  {
    order: 6,
    id: 'whatif',
    name: 'What-If Engine',
    shortName: 'What-If',
    domain: 'Simulate',
    liveVerb: 'Testing Plan-B',
    summary: 'Stress-tests rank shifts or stream changes to lock in resilient Plan-B backup routes.',
    command: 'aei.whatif --simulate fallbacks',
    icon: Activity,
  },
  {
    order: 7,
    id: 'roadmap',
    name: 'Roadmap Engine',
    shortName: 'Roadmap',
    domain: 'Timeline',
    liveVerb: 'Building weeks',
    summary: 'Converts admission targets into achievable weekly academic milestones and exam checkpoints.',
    command: 'aei.roadmap --compile weekly-plan',
    icon: Map,
  },
  {
    order: 8,
    id: 'skillgap',
    name: 'SkillGap Engine',
    shortName: 'SkillGap',
    domain: 'Skills Zone',
    liveVerb: 'Syncing skills',
    summary: 'Detects missing real-world capabilities and schedules out-of-the-box Skills Zone projects.',
    command: 'aei.skillgap --align skills-zone',
    icon: Cpu,
  },
  {
    order: 9,
    id: 'opportunity',
    name: 'Opportunity Engine',
    shortName: 'Opportunity',
    domain: 'Windows',
    liveVerb: 'Matching dates',
    summary: 'Surfaces aligned scholarships, research cohorts, internships, and deadlines on schedule.',
    command: 'aei.opportunity --match scholarships',
    icon: Sparkles,
  },
  {
    order: 10,
    id: 'mentor',
    name: 'Mentor Engine',
    shortName: 'Mentor',
    domain: 'Guidance',
    liveVerb: 'Tuning advice',
    summary: 'Generates clear next-step explanations and contextual feedback tuned to your stage.',
    command: 'aei.mentor --calibrate coaching',
    icon: Zap,
  },
  {
    order: 11,
    id: 'growth',
    name: 'Growth Engine',
    shortName: 'Growth',
    domain: 'Momentum',
    liveVerb: 'Tracking pace',
    summary: 'Monitors ongoing readiness across both core syllabus execution and portfolio builds.',
    command: 'aei.growth --track readiness-index',
    icon: TrendingUp,
  },
  {
    order: 12,
    id: 'quality',
    name: 'Quality Engine',
    shortName: 'Quality',
    domain: 'Assurance',
    liveVerb: 'Final audit',
    summary: 'Validates coherence across all 11 sibling engines before AEI releases your final blueprint.',
    command: 'aei.quality --verify coherence',
    icon: Award,
  },
];

// Exact 760 x 450 SVG geometry matching percentage overlay coordinates
function getColCenterX(colIdx: number) {
  return 71.67 + colIdx * 123.333;
}

const TOP_HEX_TARGETS = [
  { x: 322.3, y: 187.2 },
  { x: 346.0, y: 177.3 },
  { x: 369.6, y: 167.3 },
  { x: 390.4, y: 167.3 },
  { x: 414.0, y: 177.3 },
  { x: 437.7, y: 187.2 },
];

const BOTTOM_HEX_TARGETS = [
  { x: 322.3, y: 262.8 },
  { x: 346.0, y: 272.7 },
  { x: 369.6, y: 282.7 },
  { x: 390.4, y: 282.7 },
  { x: 414.0, y: 272.7 },
  { x: 437.7, y: 262.8 },
];

const SVG_SMOOTH = {
  transition:
    'opacity 700ms ease-in-out, stroke 700ms ease-in-out, stroke-width 700ms ease-in-out, stroke-opacity 700ms ease-in-out, fill 700ms ease-in-out',
} as const;

const PHASE_COPY: Record<
  OrchestrationPhase,
  {
    hexLabel: string;
    stepTag: string;
    canvasBanner: string;
    terminalCmd: string;
    terminalStatus: string;
    headlineNote: string;
  }
> = {
  idle: {
    hexLabel: 'STANDBY',
    stepTag: 'READY TO TRACE',
    canvasBanner: 'Press Run AEI to watch how one student request activates all 12 engines.',
    terminalCmd: 'aei standby --engines=12 --topology=star-hub',
    terminalStatus: 'AWAITING TRIGGER',
    headlineNote:
      'Trigger Run AEI to trace the complete 5-step execution — smoothly fading from incoming student goal to verified final path.',
  },
  dispatch: {
    hexLabel: 'RECEIVING',
    stepTag: 'STEP 1 OF 5 · INTENT → AEI',
    canvasBanner: 'Step 1/5 — Student sends their academic goal & constraints into the AEI Hub.',
    terminalCmd: 'aei ingest --goal="AI & CS path, verified backups & weekly Skills Zone"',
    terminalStatus: 'ROUTING INTENT → AEI',
    headlineNote:
      'Step 1: Your request enters the central AEI Hub cleanly paired with your stream, academic scores, and timeline.',
  },
  fanout: {
    hexLabel: 'BROADCAST ×12',
    stepTag: 'STEP 2 OF 5 · AEI → 12 ENGINES',
    canvasBanner: 'Step 2/5 — AEI dispatches the request outward to all 12 engines simultaneously.',
    terminalCmd: 'aei dispatch --parallel=all --engines=01..12',
    terminalStatus: 'DISPATCHING TO ALL 12',
    headlineNote:
      'Step 2: Instead of guessing sequentially, AEI broadcasts your goal to every specialized engine at the same moment.',
  },
  processing: {
    hexLabel: 'WORKING ×12',
    stepTag: 'STEP 3 OF 5 · CO-SYNTHESIZING',
    canvasBanner: 'Step 3/5 — All 12 engines analyze cutoffs, routes, skills, and timelines together.',
    terminalCmd: 'aei execute --concerted=12 --audit-constraints',
    terminalStatus: '12 ENGINES WORKING TOGETHER',
    headlineNote:
      'Step 3: All 12 engines run in parallel — auditing cutoffs, confirming eligibility, modeling fallbacks, and syncing Skills Zone modules.',
  },
  converge: {
    hexLabel: 'CONVERGING',
    stepTag: 'STEP 4 OF 5 · 12 ENGINES → AEI',
    canvasBanner: 'Step 4/5 — Verified findings return from all 12 engines back into AEI for fusion.',
    terminalCmd: 'aei converge --collect=12/12 --resolve-verdict',
    terminalStatus: 'RETURNING RESULTS → AEI',
    headlineNote:
      'Step 4: Every engine sends its verified signal back to AEI, where conflicts are eliminated and one unified plan is assembled.',
  },
  output: {
    hexLabel: 'VERIFIED',
    stepTag: 'STEP 5 OF 5 · PATH DELIVERED',
    canvasBanner: 'Step 5/5 — Complete verified student path delivered from AEI with backup routes.',
    terminalCmd: 'aei emit --blueprint=verified-student-path --confidence=99.4%',
    terminalStatus: 'COMPLETE PATH DELIVERED',
    headlineNote:
      'Step 5: AEI outputs one complete, trustworthy path — eligible streams, verified cutoffs, Plan-B fallbacks, and weekly Skills Zone actions.',
  },
};

interface ZeroGuessworkSectionProps {
  onGetStarted: () => void;
}

/**
 * Interactive 5-phase parallel orchestration architecture for AEI.
 * Pixel-exact aspect-locked star-hub topology with smooth cross-fades between every phase.
 */
export function ZeroGuessworkSection({ onGetStarted }: ZeroGuessworkSectionProps) {
  const [phase, setPhase] = useState<OrchestrationPhase>('idle');
  const [inspectedOrder, setInspectedOrder] = useState<number | null>(null);

  const inspectedEngine =
    inspectedOrder !== null
      ? ORDERED_ENGINES.find((e) => e.order === inspectedOrder) || null
      : null;

  const startOrchestration = () => {
    setInspectedOrder(null);
    setPhase('dispatch');
  };

  const resetOrchestration = () => {
    setInspectedOrder(null);
    setPhase('idle');
  };

  useEffect(() => {
    if (phase === 'idle' || phase === 'output') return;

    const durations: Record<Exclude<OrchestrationPhase, 'idle' | 'output'>, number> = {
      dispatch: 2000,
      fanout: 2150,
      processing: 2650,
      converge: 2150,
    };

    const nextMap: Record<
      Exclude<OrchestrationPhase, 'idle' | 'output'>,
      OrchestrationPhase
    > = {
      dispatch: 'fanout',
      fanout: 'processing',
      processing: 'converge',
      converge: 'output',
    };

    const timer = setTimeout(() => {
      setPhase(nextMap[phase]);
    }, durations[phase]);

    return () => clearTimeout(timer);
  }, [phase]);

  const isRunning = phase !== 'idle' && phase !== 'output';
  const allEnginesLit = phase === 'processing' || phase === 'converge';
  const enginesRadiatingOut = phase === 'fanout';
  const enginesReturningIn = phase === 'converge';
  const outputReady = phase === 'output';
  const inputLit = phase === 'dispatch' || isRunning || outputReady;

  const topEngines = ORDERED_ENGINES.slice(0, 6);
  const bottomEngines = ORDERED_ENGINES.slice(6, 12);
  const meta = PHASE_COPY[phase];

  return (
    <section
      id="why-nexora"
      className="relative min-h-[100dvh] flex items-center px-4 sm:px-6 lg:px-8 py-16 lg:py-20 overflow-hidden section-elevated-forest"
    >
      <div className="section-elevation-glow" aria-hidden="true" />
      <div className="relative z-10 max-w-7xl mx-auto w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Narrative & Clear Stage Guide */}
          <div className="lg:col-span-5">
            <ScrollReveal className="space-y-6">
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-forest-900 border border-forest-700 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-cloud">
                <Terminal className="w-3.5 h-3.5" />
                <span>AEI PARALLEL ORCHESTRATION</span>
              </div>

              <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.7rem] font-semibold text-foreground leading-[1.12] tracking-tight">
                Twelve engines.{' '}
                <span className="text-cloud block mt-1">One unified intelligence.</span>
              </h2>

              <p className="text-[15px] sm:text-base text-forest-200/90 leading-[1.7] max-w-lg">
                Instead of isolated single-answer prompts,{' '}
                <span className="text-cloud font-semibold">AEI</span> routes your goal into all 12 engines simultaneously — auditing cutoffs, modeling backup routes, and syncing Skills Zone tracks before returning one complete path.
              </p>

              {/* Dynamic Status / Engine Inspector Card with Smooth Fade */}
              <div className="rounded-2xl border border-forest-700/90 bg-forest-900/90 p-5 space-y-3 shadow-[inset_0_1px_0_rgba(244,247,245,0.06)] transition-all duration-700 ease-in-out min-h-[144px]">
                <div
                  key={`${phase}-${inspectedOrder ?? 'none'}`}
                  className="space-y-3 aei-phase-fade"
                >
                  <div className="flex items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.14em]">
                    <span className="text-forest-300">
                      {inspectedEngine
                        ? `ENGINE ${String(inspectedEngine.order).padStart(2, '0')} · ${inspectedEngine.domain}`
                        : meta.stepTag}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 font-bold transition-colors duration-500 ${
                        outputReady
                          ? 'text-emerald-400'
                          : isRunning
                          ? 'text-cloud'
                          : 'text-forest-300'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          outputReady
                            ? 'bg-emerald-400'
                            : isRunning
                            ? 'bg-cloud animate-ping'
                            : 'bg-forest-500'
                        }`}
                      />
                      {inspectedEngine
                        ? inspectedEngine.name.toUpperCase()
                        : phase.toUpperCase()}
                    </span>
                  </div>

                  <div className="font-display text-lg font-semibold text-foreground leading-snug">
                    {inspectedEngine
                      ? inspectedEngine.name
                      : outputReady
                      ? 'Blueprint Ready — Zero Conflicts'
                      : isRunning
                      ? 'Live Orchestration in Progress'
                      : 'How AEI Orchestrates Your Path'}
                  </div>

                  <p className="text-[13px] text-forest-300 leading-[1.65]">
                    {inspectedEngine ? inspectedEngine.summary : meta.headlineNote}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <button
                  type="button"
                  onClick={onGetStarted}
                  id="why-nexora-cta"
                  className="group min-h-[48px] inline-flex items-center gap-2.5 px-7 py-3.5 rounded-2xl bg-cloud text-forest-950 font-bold text-sm hover:bg-cloud-bright transition-all shadow-md cursor-pointer"
                >
                  <span>Build My Roadmap</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>
                <span className="font-mono text-[11px] tracking-wide text-forest-400 transition-opacity duration-500">
                  {isRunning
                    ? 'Tracing all 5 stages smoothly...'
                    : 'Click Run AEI or tap any engine'}
                </span>
              </div>
            </ScrollReveal>
          </div>

          {/* Right Custom Architectural AEI Orchestration Console */}
          <div className="lg:col-span-7">
            <ScrollReveal delay={120}>
              <ResponsiveStage designWidth={760} fillWidth>
                <div className="w-[760px] rounded-3xl border border-forest-700/95 bg-[#060B08] shadow-[0_28px_80px_rgba(0,0,0,0.82)] overflow-hidden">
                  {/* Top Window Header + Run Trigger */}
                  <div className="px-5 py-3.5 bg-forest-900/95 border-b border-forest-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5" aria-hidden="true">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F57]" />
                        <span className="w-2.5 h-2.5 rounded-full bg-[#FEBC2E]" />
                        <span className="w-2.5 h-2.5 rounded-full bg-[#28C840]" />
                      </div>
                      <span className="font-mono text-[11px] font-medium tracking-wide text-forest-300">
                        nexora.aei / parallel-core
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={startOrchestration}
                        disabled={isRunning}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-cloud text-forest-950 font-mono text-[10px] font-bold uppercase tracking-wider hover:bg-cloud-bright disabled:opacity-55 transition-all duration-300 shadow-sm cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>
                          {isRunning ? 'Tracing...' : outputReady ? 'Run Again' : 'Run AEI'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={resetOrchestration}
                        aria-label="Reset orchestration"
                        className="w-8 h-8 rounded-xl bg-forest-950 border border-forest-700 text-forest-300 hover:text-cloud flex items-center justify-center transition-colors duration-300 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Orchestration Topology Canvas */}
                  <div className="p-4 auth-dotted-grid-bg space-y-3">
                    {/* Clear Live Plain-English Banner Inside Window with Smooth Fade */}
                    <div className="rounded-xl border border-forest-800/90 bg-forest-950/90 px-4 py-2 min-h-[36px] flex items-center justify-between gap-3">
                      <span
                        key={phase}
                        className="text-[12px] font-medium text-forest-200 tracking-tight aei-phase-fade"
                      >
                        {meta.canvasBanner}
                      </span>
                      <span
                        key={`tag-${phase}`}
                        className={`font-mono text-[9.5px] font-bold uppercase tracking-widest shrink-0 aei-phase-fade ${
                          outputReady
                            ? 'text-emerald-400'
                            : isRunning
                            ? 'text-cloud'
                            : 'text-forest-400'
                        }`}
                      >
                        {phase === 'idle' ? 'READY' : meta.hexLabel}
                      </span>
                    </div>

                    {/* Aspect-Locked Diagram Canvas (Matches SVG viewBox 760:450 1:1 with Zero Drift) */}
                    <div className="relative w-full aspect-[760/450]">
                      {/* Radial AEI Star-Spokes & Smooth Cross-Fading Signal Beams */}
                      <svg
                        viewBox="0 0 760 450"
                        className="absolute inset-0 w-full h-full pointer-events-none"
                        aria-hidden="true"
                      >
                        <defs>
                          <radialGradient id="aeiCoreGlow" cx="50%" cy="50%" r="55%">
                            <stop offset="0%" stopColor="rgba(244, 247, 245, 0.24)" />
                            <stop offset="55%" stopColor="rgba(52, 211, 153, 0.14)" />
                            <stop offset="100%" stopColor="rgba(6, 11, 8, 0)" />
                          </radialGradient>
                        </defs>

                        {/* Ambient Core Radial Glow */}
                        <circle
                          cx="380"
                          cy="225"
                          r={isRunning || outputReady ? 115 : 80}
                          fill="url(#aeiCoreGlow)"
                          style={{
                            opacity: isRunning || outputReady ? 1 : 0.4,
                            transition: 'opacity 750ms ease-in-out, r 750ms ease-in-out',
                          }}
                        />

                        {/* Top 6 Engine Radial Spokes (Connected EXCLUSIVELY to AEI Hexagon) */}
                        {topEngines.map((eng, idx) => {
                          const xEng = getColCenterX(idx);
                          const yEng = 82;
                          const { x: xHex, y: yHex } = TOP_HEX_TARGETS[idx];
                          const isSelected = inspectedOrder === eng.order;
                          const activeLine =
                            enginesRadiatingOut || allEnginesLit || isSelected;
                          return (
                            <g key={eng.id}>
                              <line
                                x1={xHex}
                                y1={yHex}
                                x2={xEng}
                                y2={yEng}
                                stroke={
                                  enginesReturningIn
                                    ? '#34D399'
                                    : activeLine
                                    ? 'rgba(244, 247, 245, 0.82)'
                                    : 'rgba(186, 201, 192, 0.2)'
                                }
                                strokeWidth={activeLine || enginesReturningIn ? 1.8 : 1.1}
                                strokeDasharray={phase === 'processing' ? '5 4' : undefined}
                                style={SVG_SMOOTH}
                              />
                              {/* Step 2: Outward slow packet from AEI Hexagon -> All 12 Engines (Opacity Faded) */}
                              <g
                                style={{
                                  opacity: enginesRadiatingOut ? 1 : 0,
                                  transition: 'opacity 700ms ease-in-out',
                                }}
                              >
                                <circle r="7" fill="rgba(244,247,245,0.22)">
                                  <animateMotion
                                    dur="1.45s"
                                    repeatCount="indefinite"
                                    path={`M ${xHex} ${yHex} L ${xEng} ${yEng}`}
                                  />
                                </circle>
                                <circle r="3.6" fill="#F4F7F5">
                                  <animateMotion
                                    dur="1.45s"
                                    repeatCount="indefinite"
                                    path={`M ${xHex} ${yHex} L ${xEng} ${yEng}`}
                                  />
                                </circle>
                              </g>
                              {/* Step 4: Inward slow return packet from All 12 Engines -> AEI Hexagon (Opacity Faded) */}
                              <g
                                style={{
                                  opacity: enginesReturningIn ? 1 : 0,
                                  transition: 'opacity 700ms ease-in-out',
                                }}
                              >
                                <circle r="7.5" fill="rgba(52,211,153,0.24)">
                                  <animateMotion
                                    dur="1.45s"
                                    repeatCount="indefinite"
                                    path={`M ${xEng} ${yEng} L ${xHex} ${yHex}`}
                                  />
                                </circle>
                                <circle r="3.8" fill="#34D399">
                                  <animateMotion
                                    dur="1.45s"
                                    repeatCount="indefinite"
                                    path={`M ${xEng} ${yEng} L ${xHex} ${yHex}`}
                                  />
                                </circle>
                              </g>
                            </g>
                          );
                        })}

                        {/* Bottom 6 Engine Radial Spokes (Connected EXCLUSIVELY to AEI Hexagon) */}
                        {bottomEngines.map((eng, idx) => {
                          const xEng = getColCenterX(idx);
                          const yEng = 368;
                          const { x: xHex, y: yHex } = BOTTOM_HEX_TARGETS[idx];
                          const isSelected = inspectedOrder === eng.order;
                          const activeLine =
                            enginesRadiatingOut || allEnginesLit || isSelected;
                          return (
                            <g key={eng.id}>
                              <line
                                x1={xHex}
                                y1={yHex}
                                x2={xEng}
                                y2={yEng}
                                stroke={
                                  enginesReturningIn
                                    ? '#34D399'
                                    : activeLine
                                    ? 'rgba(244, 247, 245, 0.82)'
                                    : 'rgba(186, 201, 192, 0.2)'
                                }
                                strokeWidth={activeLine || enginesReturningIn ? 1.8 : 1.1}
                                strokeDasharray={phase === 'processing' ? '5 4' : undefined}
                                style={SVG_SMOOTH}
                              />
                              <g
                                style={{
                                  opacity: enginesRadiatingOut ? 1 : 0,
                                  transition: 'opacity 700ms ease-in-out',
                                }}
                              >
                                <circle r="7" fill="rgba(244,247,245,0.22)">
                                  <animateMotion
                                    dur="1.45s"
                                    repeatCount="indefinite"
                                    path={`M ${xHex} ${yHex} L ${xEng} ${yEng}`}
                                  />
                                </circle>
                                <circle r="3.6" fill="#F4F7F5">
                                  <animateMotion
                                    dur="1.45s"
                                    repeatCount="indefinite"
                                    path={`M ${xHex} ${yHex} L ${xEng} ${yEng}`}
                                  />
                                </circle>
                              </g>
                              <g
                                style={{
                                  opacity: enginesReturningIn ? 1 : 0,
                                  transition: 'opacity 700ms ease-in-out',
                                }}
                              >
                                <circle r="7.5" fill="rgba(52,211,153,0.24)">
                                  <animateMotion
                                    dur="1.45s"
                                    repeatCount="indefinite"
                                    path={`M ${xEng} ${yEng} L ${xHex} ${yHex}`}
                                  />
                                </circle>
                                <circle r="3.8" fill="#34D399">
                                  <animateMotion
                                    dur="1.45s"
                                    repeatCount="indefinite"
                                    path={`M ${xEng} ${yEng} L ${xHex} ${yHex}`}
                                  />
                                </circle>
                              </g>
                            </g>
                          );
                        })}

                        {/* Crisp Centered Left Directional Signal Arrow: User Input -> AEI Hexagon */}
                        <g>
                          <line
                            x1="184"
                            y1="225"
                            x2="294"
                            y2="225"
                            stroke={
                              phase === 'dispatch'
                                ? 'rgba(244, 247, 245, 0.22)'
                                : 'rgba(186, 201, 192, 0.08)'
                            }
                            strokeWidth="8"
                            strokeLinecap="round"
                            style={SVG_SMOOTH}
                          />
                          <line
                            x1="184"
                            y1="225"
                            x2="290"
                            y2="225"
                            stroke={
                              phase === 'dispatch'
                                ? '#F4F7F5'
                                : 'rgba(186, 201, 192, 0.45)'
                            }
                            strokeWidth={phase === 'dispatch' ? 2.4 : 1.6}
                            strokeLinecap="round"
                            style={SVG_SMOOTH}
                          />
                          <polygon
                            points="289,218 302,225 289,232 292,225"
                            fill={
                              phase === 'dispatch'
                                ? '#F4F7F5'
                                : 'rgba(186, 201, 192, 0.65)'
                            }
                            style={SVG_SMOOTH}
                          />
                          <g
                            style={{
                              opacity: phase === 'dispatch' ? 1 : 0,
                              transition: 'opacity 700ms ease-in-out',
                            }}
                          >
                            <circle r="8" fill="rgba(244, 247, 245, 0.26)">
                              <animateMotion
                                dur="1.45s"
                                repeatCount="indefinite"
                                path="M 184 225 L 296 225"
                              />
                            </circle>
                            <circle r="4.2" fill="#F4F7F5">
                              <animateMotion
                                dur="1.45s"
                                repeatCount="indefinite"
                                path="M 184 225 L 296 225"
                              />
                            </circle>
                          </g>
                        </g>

                        {/* Crisp Centered Right Directional Signal Arrow: AEI Hexagon -> Student Output */}
                        <g>
                          <line
                            x1="460"
                            y1="225"
                            x2="570"
                            y2="225"
                            stroke={
                              outputReady
                                ? 'rgba(52, 211, 153, 0.24)'
                                : 'rgba(186, 201, 192, 0.08)'
                            }
                            strokeWidth="8"
                            strokeLinecap="round"
                            style={SVG_SMOOTH}
                          />
                          <line
                            x1="460"
                            y1="225"
                            x2="564"
                            y2="225"
                            stroke={
                              outputReady ? '#34D399' : 'rgba(186, 201, 192, 0.45)'
                            }
                            strokeWidth={outputReady ? 2.4 : 1.6}
                            strokeLinecap="round"
                            style={SVG_SMOOTH}
                          />
                          <polygon
                            points="563,218 576,225 563,232 566,225"
                            fill={
                              outputReady ? '#34D399' : 'rgba(186, 201, 192, 0.65)'
                            }
                            style={SVG_SMOOTH}
                          />
                          <g
                            style={{
                              opacity: outputReady ? 1 : 0,
                              transition: 'opacity 700ms ease-in-out',
                            }}
                          >
                            <circle r="8" fill="rgba(52, 211, 153, 0.28)">
                              <animateMotion
                                dur="1.65s"
                                repeatCount="indefinite"
                                path="M 460 225 L 570 225"
                              />
                            </circle>
                            <circle r="4.2" fill="#34D399">
                              <animateMotion
                                dur="1.65s"
                                repeatCount="indefinite"
                                path="M 460 225 L 570 225"
                              />
                            </circle>
                          </g>
                        </g>

                        {/* Outer Dashed Pulse Frame When Active (Faded Smoothly) */}
                        <polygon
                          points="380,154 463,189 463,261 380,296 297,261 297,189"
                          fill="none"
                          stroke={enginesReturningIn ? '#34D399' : '#F4F7F5'}
                          strokeOpacity={isRunning ? 0.34 : 0}
                          strokeWidth="1.2"
                          strokeDasharray="6 5"
                          style={SVG_SMOOTH}
                        />

                        {/* Central AEI Architectural Hexagon */}
                        <polygon
                          points="380,163 454,194 454,256 380,287 306,256 306,194"
                          fill="#0B1510"
                          stroke={
                            outputReady || enginesReturningIn
                              ? '#34D399'
                              : isRunning
                              ? '#F4F7F5'
                              : 'rgba(244, 247, 245, 0.72)'
                          }
                          strokeWidth="2.1"
                          style={SVG_SMOOTH}
                        />
                        <polygon
                          points="380,171 445,198 445,252 380,279 315,252 315,198"
                          fill="rgba(20, 42, 30, 0.58)"
                          stroke="rgba(244, 247, 245, 0.14)"
                          strokeWidth="1"
                        />
                      </svg>

                      {/* Arrow Micro-Labels Matched by Percentage */}
                      <div
                        style={{ left: '24.21%', width: '15%', top: '43.8%' }}
                        className={`absolute text-center font-mono text-[8.5px] font-bold tracking-[0.14em] uppercase pointer-events-none transition-colors duration-700 ${
                          phase === 'dispatch' ? 'text-cloud' : 'text-forest-400'
                        }`}
                      >
                        1. Sends Need
                      </div>
                      <div
                        style={{ left: '60.53%', width: '15%', top: '43.8%' }}
                        className={`absolute text-center font-mono text-[8.5px] font-bold tracking-[0.14em] uppercase pointer-events-none transition-colors duration-700 ${
                          outputReady ? 'text-emerald-400' : 'text-forest-400'
                        }`}
                      >
                        5. Final Output
                      </div>

                      {/* Top Row: Engines 01..06 */}
                      <div
                        style={{
                          top: '3.111%',
                          left: '2.105%',
                          right: '2.105%',
                          height: '15.111%',
                          gap: '1.648%',
                        }}
                        className="absolute grid grid-cols-6"
                        role="group"
                        aria-label="AEI Engines 1 to 6"
                      >
                        {topEngines.map((eng) => {
                          const Icon = eng.icon;
                          const isSelected = inspectedOrder === eng.order;
                          const isLit = allEnginesLit || isSelected;
                          const isCompleted = outputReady;
                          return (
                            <button
                              key={eng.id}
                              type="button"
                              onClick={() =>
                                setInspectedOrder(isSelected ? null : eng.order)
                              }
                              className={`h-full rounded-xl px-2.5 py-2 border text-left flex flex-col justify-between transition-all duration-700 ease-in-out cursor-pointer ${
                                isSelected
                                  ? 'bg-cloud text-forest-950 border-cloud shadow-lg -translate-y-0.5'
                                  : isLit
                                  ? 'bg-forest-800/95 border-cloud/85 text-foreground shadow-[0_0_24px_rgba(244,247,245,0.16)] -translate-y-0.5'
                                  : isCompleted
                                  ? 'bg-forest-900/95 border-emerald-400/55 text-foreground'
                                  : 'bg-forest-900/90 border-forest-700/80 text-foreground hover:border-cloud/45'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={`inline-flex items-center gap-1.5 font-mono text-[9px] font-bold tracking-wider transition-colors duration-500 ${
                                    isSelected ? 'text-forest-800' : 'text-forest-400'
                                  }`}
                                >
                                  <Icon className="w-3 h-3 shrink-0" />
                                  <span>{String(eng.order).padStart(2, '0')}</span>
                                </span>
                                <span
                                  className={`w-1.5 h-1.5 rounded-full transition-colors duration-500 ${
                                    isCompleted
                                      ? 'bg-emerald-400'
                                      : isLit
                                      ? 'bg-cloud animate-pulse'
                                      : 'bg-forest-700'
                                  }`}
                                />
                              </div>
                              <div className="space-y-0.5">
                                <div className="font-display text-[11px] font-semibold truncate leading-tight">
                                  {eng.shortName}
                                </div>
                                <div
                                  key={`${eng.id}-${phase}-${isSelected}`}
                                  className={`font-mono text-[8.5px] tracking-wide truncate aei-phase-fade ${
                                    isSelected
                                      ? 'text-forest-700'
                                      : phase === 'processing'
                                      ? 'text-cloud'
                                      : isCompleted
                                      ? 'text-emerald-400'
                                      : 'text-forest-400'
                                  }`}
                                >
                                  {phase === 'processing'
                                    ? eng.liveVerb
                                    : isCompleted
                                    ? 'Verified'
                                    : eng.domain}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Middle-Left: Clean Spacious Student Request Card */}
                      <div
                        style={{
                          left: '2.105%',
                          width: '21.579%',
                          height: '24.889%',
                        }}
                        className={`absolute top-1/2 -translate-y-1/2 rounded-2xl border px-3.5 py-3 flex flex-col justify-between transition-all duration-700 ease-in-out shadow-lg ${
                          phase === 'dispatch'
                            ? 'bg-cloud text-forest-950 border-cloud scale-[1.02]'
                            : inputLit
                            ? 'bg-forest-900/95 border-cloud/60 text-foreground'
                            : 'bg-forest-900/95 border-forest-700 text-foreground'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono text-[9px] font-bold uppercase tracking-[0.14em]">
                          <span
                            className={`transition-colors duration-500 ${
                              phase === 'dispatch' ? 'text-forest-800' : 'text-cloud'
                            }`}
                          >
                            USER NEED
                          </span>
                          <span
                            className={`w-1.5 h-1.5 rounded-full transition-colors duration-500 ${
                              phase === 'dispatch' ? 'bg-forest-950 animate-ping' : 'bg-cloud/60'
                            }`}
                          />
                        </div>
                        <div className="font-display text-[12.5px] font-semibold leading-[1.3]">
                          Goal, Stream &amp; Skill Focus
                        </div>
                        <div
                          className={`font-mono text-[9px] tracking-wide transition-colors duration-500 ${
                            phase === 'dispatch' ? 'text-forest-700' : 'text-forest-400'
                          }`}
                        >
                          Marks · Cutoffs · Backups
                        </div>
                      </div>

                      {/* Center True-Centered AEI Hexagon Label (Mathematically 50%, 50%) */}
                      <div
                        style={{ width: '19.474%', height: '27.556%' }}
                        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center text-center pointer-events-none"
                      >
                        <span className="font-mono text-[8px] font-bold uppercase tracking-[0.2em] text-forest-400">
                          NEXORA HUB
                        </span>
                        <span className="font-display text-[29px] font-black tracking-tight text-cloud leading-none my-1.5">
                          AEI
                        </span>
                        <span
                          key={`hex-${phase}`}
                          className={`font-mono text-[8px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border aei-phase-fade ${
                            outputReady || enginesReturningIn
                              ? 'text-emerald-300 border-emerald-500/45 bg-emerald-950/60'
                              : isRunning
                              ? 'text-cloud border-cloud/45 bg-forest-900/85'
                              : 'text-forest-300 border-forest-700 bg-forest-900/75'
                          }`}
                        >
                          {meta.hexLabel}
                        </span>
                      </div>

                      {/* Middle-Right: Clean Spacious Complete Student Path Card */}
                      <div
                        style={{
                          right: '2.105%',
                          width: '21.579%',
                          height: '24.889%',
                        }}
                        className={`absolute top-1/2 -translate-y-1/2 rounded-2xl border px-3.5 py-3 flex flex-col justify-between transition-all duration-700 ease-in-out shadow-lg ${
                          outputReady
                            ? 'bg-emerald-950/85 border-emerald-400 text-foreground shadow-[0_0_28px_rgba(52,211,153,0.2)] scale-[1.02]'
                            : 'bg-forest-900/95 border-forest-700/90 text-foreground'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono text-[9px] font-bold uppercase tracking-[0.14em]">
                          <span
                            className={`transition-colors duration-500 ${
                              outputReady ? 'text-emerald-400' : 'text-forest-400'
                            }`}
                          >
                            {outputReady ? 'VERIFIED' : 'OUTPUT'}
                          </span>
                          <CheckCircle2
                            className={`w-3.5 h-3.5 text-emerald-400 shrink-0 transition-opacity duration-700 ${
                              outputReady ? 'opacity-100' : 'opacity-0'
                            }`}
                          />
                        </div>
                        <div
                          key={`out-${outputReady}`}
                          className="font-display text-[12.5px] font-semibold leading-[1.3] text-foreground aei-phase-fade"
                        >
                          {outputReady ? 'Complete Verified Path' : 'Student Action Plan'}
                        </div>
                        <div
                          key={`out-sub-${outputReady}`}
                          className={`font-mono text-[9px] tracking-wide aei-phase-fade ${
                            outputReady ? 'text-emerald-300' : 'text-forest-400'
                          }`}
                        >
                          {outputReady
                            ? 'Degree + Plan-B + Skills'
                            : '12 engines → 1 path'}
                        </div>
                      </div>

                      {/* Bottom Row: Engines 07..12 */}
                      <div
                        style={{
                          bottom: '3.111%',
                          left: '2.105%',
                          right: '2.105%',
                          height: '15.111%',
                          gap: '1.648%',
                        }}
                        className="absolute grid grid-cols-6"
                        role="group"
                        aria-label="AEI Engines 7 to 12"
                      >
                        {bottomEngines.map((eng) => {
                          const Icon = eng.icon;
                          const isSelected = inspectedOrder === eng.order;
                          const isLit = allEnginesLit || isSelected;
                          const isCompleted = outputReady;
                          return (
                            <button
                              key={eng.id}
                              type="button"
                              onClick={() =>
                                setInspectedOrder(isSelected ? null : eng.order)
                              }
                              className={`h-full rounded-xl px-2.5 py-2 border text-left flex flex-col justify-between transition-all duration-700 ease-in-out cursor-pointer ${
                                isSelected
                                  ? 'bg-cloud text-forest-950 border-cloud shadow-lg translate-y-0.5'
                                  : isLit
                                  ? 'bg-forest-800/95 border-cloud/85 text-foreground shadow-[0_0_24px_rgba(244,247,245,0.16)] translate-y-0.5'
                                  : isCompleted
                                  ? 'bg-forest-900/95 border-emerald-400/55 text-foreground'
                                  : 'bg-forest-900/90 border-forest-700/80 text-foreground hover:border-cloud/45'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={`inline-flex items-center gap-1.5 font-mono text-[9px] font-bold tracking-wider transition-colors duration-500 ${
                                    isSelected ? 'text-forest-800' : 'text-forest-400'
                                  }`}
                                >
                                  <Icon className="w-3 h-3 shrink-0" />
                                  <span>{String(eng.order).padStart(2, '0')}</span>
                                </span>
                                <span
                                  className={`w-1.5 h-1.5 rounded-full transition-colors duration-500 ${
                                    isCompleted
                                      ? 'bg-emerald-400'
                                      : isLit
                                      ? 'bg-cloud animate-pulse'
                                      : 'bg-forest-700'
                                  }`}
                                />
                              </div>
                              <div className="space-y-0.5">
                                <div className="font-display text-[11px] font-semibold truncate leading-tight">
                                  {eng.shortName}
                                </div>
                                <div
                                  key={`${eng.id}-${phase}-${isSelected}`}
                                  className={`font-mono text-[8.5px] tracking-wide truncate aei-phase-fade ${
                                    isSelected
                                      ? 'text-forest-700'
                                      : phase === 'processing'
                                      ? 'text-cloud'
                                      : isCompleted
                                      ? 'text-emerald-400'
                                      : 'text-forest-400'
                                  }`}
                                >
                                  {phase === 'processing'
                                    ? eng.liveVerb
                                    : isCompleted
                                    ? 'Verified'
                                    : eng.domain}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Live Command Readout Footer with Smooth Cross-Fade */}
                    <div className="rounded-2xl border border-forest-800 bg-forest-900/95 px-4 py-2.5 flex items-center justify-between gap-3 font-mono text-[11px]">
                      <div
                        key={`cmd-${phase}-${inspectedOrder ?? 'none'}`}
                        className="flex items-center gap-2 text-forest-200 truncate aei-phase-fade"
                      >
                        <span className="text-cloud font-bold">$</span>
                        <span className="truncate tracking-wide">
                          {inspectedEngine ? inspectedEngine.command : meta.terminalCmd}
                        </span>
                      </div>
                      <span
                        key={`status-${phase}-${inspectedOrder ?? 'none'}`}
                        className={`text-[10px] font-bold tracking-wider shrink-0 aei-phase-fade ${
                          outputReady ? 'text-emerald-400' : 'text-cloud'
                        }`}
                      >
                        {inspectedEngine
                          ? `✓ ${inspectedEngine.name.toUpperCase()}`
                          : meta.terminalStatus}
                      </span>
                    </div>
                  </div>
                </div>
              </ResponsiveStage>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </section>
  );
}
