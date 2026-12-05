'use client';

import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Building2,
  Calendar,
  CheckCircle2,
  Compass,
  Cpu,
  GitBranch,
  Layers,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  Terminal,
  TrendingUp,
  UserCheck,
  Zap,
} from 'lucide-react';
import { ResponsiveStage } from '@/components/ui/ResponsiveStage';
import { ScrollReveal } from '@/components/ui/ScrollReveal';

type BridgeFocus = 'personal' | 'aei' | 'campus';

type IntelligenceStageId =
  | 'foundation'
  | 'decision'
  | 'planning'
  | 'development'
  | 'continuous';

interface AppliedIntelligence {
  id: string;
  name: string;
  capabilityRole: string;
  command: string;
  appliedOutput: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface WorkflowStage {
  order: number;
  id: IntelligenceStageId;
  title: string;
  roleTag: string;
  summary: string;
  cmd: string;
  icon: React.ComponentType<{ className?: string }>;
  intelligences: AppliedIntelligence[];
}

const WORKFLOW_STAGES: WorkflowStage[] = [
  {
    order: 1,
    id: 'foundation',
    title: 'Foundation',
    roleTag: 'GROUND TRUTH',
    summary: 'Profile state, verified cutoffs & eligibility gates.',
    cmd: 'aei.foundation --lock-truth --verify-eligibility',
    icon: ShieldCheck,
    intelligences: [
      {
        id: 'profile-intel',
        name: 'Profile Intelligence',
        capabilityRole: 'STATE CAPTURE',
        command: 'parse --marks --stream --pace',
        appliedOutput: 'Normalized academic scores, stream constraints & personal baseline.',
        icon: Layers,
      },
      {
        id: 'verification-intel',
        name: 'Ground-Truth Intelligence',
        capabilityRole: 'SOURCE AUDIT',
        command: 'verify --official-cutoffs --fees',
        appliedOutput: 'Audited official admission rules, cutoffs & institutional policies.',
        icon: ShieldCheck,
      },
      {
        id: 'eligibility-intel',
        name: 'Eligibility Intelligence',
        capabilityRole: 'GATE CHECK',
        command: 'filter --subject-gates --quotas',
        appliedOutput: 'Confirmed qualifying pathways and eliminated invalid assumptions.',
        icon: UserCheck,
      },
    ],
  },
  {
    order: 2,
    id: 'decision',
    title: 'Decision Intelligence',
    roleTag: 'TRADE-OFFS',
    summary: 'Route graph solving, fit scoring & Plan-B backups.',
    cmd: 'aei.decision --solve-graph --simulate-plan-b',
    icon: Compass,
    intelligences: [
      {
        id: 'pathway-intel',
        name: 'Pathway Graph Intelligence',
        capabilityRole: 'ROUTE TOPOLOGY',
        command: 'map --degrees --diplomas --laterals',
        appliedOutput: 'Connected primary degrees with verified lateral and backup edges.',
        icon: GitBranch,
      },
      {
        id: 'fit-scoring-intel',
        name: 'Trade-off Scoring Intelligence',
        capabilityRole: 'FIT & ROI',
        command: 'score --aptitude --cost --scope',
        appliedOutput: 'Ranked tracks by strength alignment, affordability & career clarity.',
        icon: Compass,
      },
      {
        id: 'scenario-intel',
        name: 'What-If Simulation Intelligence',
        capabilityRole: 'RISK MODELING',
        command: 'simulate --rank-shift --fallbacks',
        appliedOutput: 'Stress-tested cutoff shifts to safeguard reliable fallback branches.',
        icon: Activity,
      },
    ],
  },
  {
    order: 3,
    id: 'planning',
    title: 'Planning Intelligence',
    roleTag: 'EXECUTION',
    summary: 'Milestones, deadline windows & weekly cadence.',
    cmd: 'aei.planning --sequence-milestones --sync-windows',
    icon: Target,
    intelligences: [
      {
        id: 'milestone-intel',
        name: 'Milestone Sequencing Intelligence',
        capabilityRole: 'ROADMAP GATES',
        command: 'sequence --exam-goals --monthly-targets',
        appliedOutput: 'Converted long-term admission goals into ordered weekly checkpoints.',
        icon: Target,
      },
      {
        id: 'window-intel',
        name: 'Window Timing Intelligence',
        capabilityRole: 'DEADLINES',
        command: 'sync --applications --counseling',
        appliedOutput: 'Aligned exam dates, registration forms & scholarship cutoffs cleanly.',
        icon: Calendar,
      },
      {
        id: 'cadence-intel',
        name: 'Workload Cadence Intelligence',
        capabilityRole: 'WEEKLY PACE',
        command: 'balance --syllabus --prep-hours',
        appliedOutput: 'Structured sustainable weekly hours across classes & test preparation.',
        icon: Layers,
      },
    ],
  },
  {
    order: 4,
    id: 'development',
    title: 'Development Intelligence',
    roleTag: 'SKILLS ZONE',
    summary: 'Skill-gap analysis, real projects & opportunities.',
    cmd: 'aei.development --sync-skills-zone --match-labs',
    icon: Cpu,
    intelligences: [
      {
        id: 'skill-diagnostic-intel',
        name: 'Skill-Gap Intelligence',
        capabilityRole: 'CAPABILITY AUDIT',
        command: 'audit --syllabus-vs-industry',
        appliedOutput: 'Identified practical gaps missing between academic theory & field.',
        icon: Cpu,
      },
      {
        id: 'skills-zone-intel',
        name: 'Skills Zone Intelligence',
        capabilityRole: 'OUT-OF-THE-BOX BUILDS',
        command: 'launch --applied-tracks --portfolio',
        appliedOutput: 'Paired study schedules with out-of-the-box Skills Zone project tracks.',
        icon: Sparkles,
      },
      {
        id: 'opportunity-intel',
        name: 'Opportunity Intelligence',
        capabilityRole: 'LABS & GRANTS',
        command: 'match --fellowships --competitions',
        appliedOutput: 'Matched completed builds to scholarships, labs & fellowships.',
        icon: TrendingUp,
      },
    ],
  },
  {
    order: 5,
    id: 'continuous',
    title: 'Continuous Intelligence',
    roleTag: 'ADAPTIVE LOOP',
    summary: 'Mentor feedback, readiness delta & recalibration.',
    cmd: 'aei.continuous --mentor-loop --recalibrate',
    icon: RefreshCw,
    intelligences: [
      {
        id: 'mentor-intel',
        name: 'Contextual Mentor Intelligence',
        capabilityRole: 'GUIDED NUDGES',
        command: 'guide --doubts --weekly-checkins',
        appliedOutput: 'Delivered stage-aware guidance and immediate blocker resolution.',
        icon: Zap,
      },
      {
        id: 'telemetry-intel',
        name: 'Readiness Momentum Intelligence',
        capabilityRole: 'LIVE TELEMETRY',
        command: 'track --exam-delta --skills-velocity',
        appliedOutput: 'Measured weekly compounding readiness across academics & Skills Zone.',
        icon: TrendingUp,
      },
      {
        id: 'recalibration-intel',
        name: 'Adaptive Recalibration Intelligence',
        capabilityRole: 'SELF-CORRECTION',
        command: 'rebalance --new-scores --updated-goals',
        appliedOutput: 'Recalibrated pathway weights live as scores and interests evolve.',
        icon: RefreshCw,
      },
    ],
  },
];

// Connector gap mid-ranges inside SVG viewBox 880 x 182 (5 cards of 152px separated by 4 gaps of 30px)
const CONNECTOR_GAPS = [
  { x1: 154, x2: 179 },
  { x1: 336, x2: 361 },
  { x1: 518, x2: 543 },
  { x1: 700, x2: 725 },
];

/**
 * Connected Personal <-> AEI <-> Campus Bridge directly above the 5-Stage Main AEI Workflow.
 * All 5 Intelligence Stages (Foundation -> Decision -> Planning -> Development -> Continuous)
 * form the primary animated pipeline, revealing stage-specific applied intelligences beneath.
 */
export function AeiWorkflowCanvas() {
  const [bridgeFocus, setBridgeFocus] = useState<BridgeFocus>('aei');
  const [activeOrder, setActiveOrder] = useState<number>(1);
  const [isRunning, setIsRunning] = useState<boolean>(false);

  const activeStage =
    WORKFLOW_STAGES.find((s) => s.order === activeOrder) || WORKFLOW_STAGES[0];

  const handleTriggerFlow = () => {
    if (isRunning) return;
    setActiveOrder(1);
    setIsRunning(true);
  };

  const handleReset = () => {
    setIsRunning(false);
    setActiveOrder(1);
  };

  useEffect(() => {
    if (!isRunning) return;
    if (activeOrder >= 5) {
      const done = setTimeout(() => setIsRunning(false), 1100);
      return () => clearTimeout(done);
    }

    const timer = setTimeout(() => {
      setActiveOrder((prev) => prev + 1);
    }, 1500);

    return () => clearTimeout(timer);
  }, [isRunning, activeOrder]);

  return (
    <section className="relative px-4 sm:px-6 lg:px-8 py-24 overflow-hidden section-elevated-forest">
      <div className="section-elevation-glow" aria-hidden="true" />
      <div className="relative z-10 max-w-7xl mx-auto space-y-20">
        {/* ─── PART 1: CONNECTED PERSONAL <-> AEI <-> CAMPUS BRIDGE ─── */}
        <div id="journey" className="scroll-mt-24 space-y-10">
          <ScrollReveal>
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
          </ScrollReveal>

          <ScrollReveal delay={100}>
            <ResponsiveStage designWidth={840} fillWidth>
              <div className="w-[840px] rounded-3xl border border-forest-700 bg-forest-950/90 p-6 sm:p-7 shadow-xl">
                <div className="grid grid-cols-11 gap-4 items-center">
                  <button
                    type="button"
                    onClick={() => setBridgeFocus('personal')}
                    className={`col-span-3 rounded-2xl p-5 text-left border transition-all duration-300 cursor-pointer ${
                      bridgeFocus === 'personal'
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
                    <h3 className="font-display text-lg font-semibold text-foreground">
                      Nexora Personal
                    </h3>
                    <p className="text-xs text-forest-300 mt-1">
                      Student context, pathgraph, Skills Zone &amp; portfolio readiness.
                    </p>
                  </button>

                  <div className="flex col-span-1 items-center justify-center relative" aria-hidden="true">
                    <div className="w-full h-[2px] bg-gradient-to-r from-forest-700 via-cloud/80 to-forest-700 relative overflow-hidden rounded-full">
                      <div className="absolute inset-y-0 w-6 bg-cloud blur-[1px] animate-[pulse_1.6s_ease-in-out_infinite] left-1/3" />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setBridgeFocus('aei')}
                    className={`col-span-3 rounded-2xl p-5 text-left border transition-all duration-300 cursor-pointer ${
                      bridgeFocus === 'aei'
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
                        bridgeFocus === 'aei' ? 'text-forest-800 font-medium' : 'text-forest-300'
                      }`}
                    >
                      Real-time eligibility, trust, skills sync &amp; recommendation calibration.
                    </p>
                  </button>

                  <div className="flex col-span-1 items-center justify-center relative" aria-hidden="true">
                    <div className="w-full h-[2px] bg-gradient-to-r from-forest-700 via-cloud/80 to-forest-700 relative overflow-hidden rounded-full">
                      <div className="absolute inset-y-0 w-6 bg-cloud blur-[1px] animate-[pulse_1.6s_ease-in-out_infinite] left-1/2" />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setBridgeFocus('campus')}
                    className={`col-span-3 rounded-2xl p-5 text-left border transition-all duration-300 cursor-pointer ${
                      bridgeFocus === 'campus'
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
                    <h3 className="font-display text-lg font-semibold text-foreground">
                      Nexora Campus
                    </h3>
                    <p className="text-xs text-forest-300 mt-1">
                      Institutional readiness, cohort mapping &amp; outcomes pipeline.
                    </p>
                  </button>
                </div>
              </div>
            </ResponsiveStage>
          </ScrollReveal>
        </div>

        {/* ─── PART 2: 5-LAYER MAIN AEI INTELLIGENCE WORKFLOW (FULL SCREEN RATIO) ─── */}
        <div id="aei-pillars" className="scroll-mt-20 min-h-[calc(100dvh-5rem)] flex flex-col justify-center space-y-6">
          <ScrollReveal>
            <div className="space-y-2.5 max-w-3xl">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-forest-900 border border-forest-700 font-mono text-[10px] font-bold uppercase tracking-widest text-cloud">
                <Terminal className="w-3.5 h-3.5" />
                <span>AEI WORKFLOW · 5 CORE INTELLIGENCE LAYERS</span>
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-foreground leading-tight">
                Five intelligence layers moving together as one clear flow.
              </h2>
              <p className="text-sm sm:text-base text-forest-300 leading-relaxed">
                From Ground-Truth Foundation to Continuous adaptation — click any stage or trigger the workflow to watch each stage apply its specialized intelligences in order.
              </p>
            </div>
          </ScrollReveal>

          {/* Main Terminal Workflow Canvas Window (Scales Full-Width Proportionally) */}
          <ScrollReveal delay={120}>
            <ResponsiveStage designWidth={960} fillWidth>
              <div className="w-[960px] rounded-3xl border border-forest-700/90 bg-forest-950 shadow-[0_24px_70px_rgba(0,0,0,0.78)] overflow-hidden">
                {/* macOS Terminal Top Window Bar */}
                <div className="px-6 py-3 bg-forest-900/95 border-b border-forest-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2" aria-hidden="true">
                      <span className="w-3 h-3 rounded-full bg-[#FF5F57] inline-block" />
                      <span className="w-3 h-3 rounded-full bg-[#FEBC2E] inline-block" />
                      <span className="w-3 h-3 rounded-full bg-[#28C840] inline-block" />
                    </div>

                    <div
                      key={activeStage.id}
                      className="flex items-center gap-2 px-3 py-1 rounded-lg bg-forest-950 border border-forest-800 font-mono text-[11px] text-forest-300 aei-phase-fade"
                    >
                      <span className="text-cloud">$</span>
                      <span>{activeStage.cmd}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTriggerFlow}
                      disabled={isRunning}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-cloud text-forest-950 font-mono text-[11px] font-bold uppercase tracking-wider hover:bg-cloud-bright disabled:opacity-60 transition cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>{isRunning ? 'Tracing Flow...' : 'Run Workflow'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      aria-label="Reset 5-layer workflow"
                      className="w-8 h-8 rounded-xl bg-forest-950 border border-forest-700 hover:border-cloud/45 text-forest-300 hover:text-cloud flex items-center justify-center transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Dotted Workflow Canvas */}
                <div className="p-6 auth-dotted-grid-bg space-y-5">
                  {/* PRIMARY 5-STAGE WORKFLOW TOPOLOGY: 01 -> 02 -> 03 -> 04 -> 05 */}
                  <div className="relative w-[880px] mx-auto">
                    {/* Crisp SVG Directional Arrows Connecting Stages 1 -> 2 -> 3 -> 4 -> 5 */}
                    <svg
                      viewBox="0 0 880 164"
                      className="absolute inset-0 w-full h-full pointer-events-none"
                      aria-hidden="true"
                    >
                      {CONNECTOR_GAPS.map((gap, idx) => {
                        const stageReached = activeOrder > idx + 1;
                        const activelyTransitioning = isRunning && activeOrder === idx + 1;
                        return (
                          <g key={idx}>
                            <line
                              x1={gap.x1}
                              y1="82"
                              x2={gap.x2 - 4}
                              y2="82"
                              stroke={
                                stageReached || activelyTransitioning
                                  ? '#F4F7F5'
                                  : 'rgba(186, 201, 192, 0.35)'
                              }
                              strokeWidth={stageReached || activelyTransitioning ? 2.2 : 1.4}
                              strokeLinecap="round"
                              style={{ transition: 'stroke 600ms ease-in-out' }}
                            />
                            <polygon
                              points={`${gap.x2 - 7},77 ${gap.x2},82 ${gap.x2 - 7},87`}
                              fill={
                                stageReached || activelyTransitioning
                                  ? '#F4F7F5'
                                  : 'rgba(186, 201, 192, 0.45)'
                              }
                              style={{ transition: 'fill 600ms ease-in-out' }}
                            />
                            <g
                              style={{
                                opacity: activelyTransitioning ? 1 : 0,
                                transition: 'opacity 500ms ease-in-out',
                              }}
                            >
                              <circle r="3.4" fill="#34D399">
                                <animateMotion
                                  dur="1.05s"
                                  repeatCount="indefinite"
                                  path={`M ${gap.x1} 82 L ${gap.x2} 82`}
                                />
                              </circle>
                            </g>
                          </g>
                        );
                      })}
                    </svg>

                    {/* Five Main Intelligence Stage Cards */}
                    <div
                      className="relative z-10 grid grid-cols-5 gap-[30px]"
                      role="tablist"
                      aria-label="Five Main AEI Intelligence Layers"
                    >
                      {WORKFLOW_STAGES.map((stage) => {
                        const Icon = stage.icon;
                        const isSelected = stage.order === activeOrder;
                        const isCompleted = stage.order < activeOrder;

                        return (
                          <button
                            key={stage.id}
                            type="button"
                            role="tab"
                            aria-selected={isSelected}
                            onClick={() => {
                              setIsRunning(false);
                              setActiveOrder(stage.order);
                            }}
                            className={`h-[164px] rounded-2xl p-3.5 border text-left flex flex-col justify-between transition-all duration-500 ease-in-out cursor-pointer ${
                              isSelected
                                ? 'bg-cloud text-forest-950 border-cloud shadow-[0_14px_38px_rgba(244,247,245,0.2)] -translate-y-1'
                                : isCompleted
                                ? 'bg-forest-900/95 border-emerald-400/65 text-foreground shadow-md'
                                : 'bg-forest-900/90 border-forest-700/90 text-foreground hover:border-cloud/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center justify-center px-2 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                                  isSelected
                                    ? 'bg-forest-950 text-cloud'
                                    : isCompleted
                                    ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/40'
                                    : 'bg-forest-950 text-forest-300 border border-forest-800'
                                }`}
                              >
                                0{stage.order}
                              </span>
                              <div
                                className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                                  isSelected
                                    ? 'bg-forest-950/10 text-forest-950'
                                    : isCompleted
                                    ? 'bg-emerald-950/50 text-emerald-400'
                                    : 'bg-forest-950 border border-forest-800 text-cloud'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div
                                className={`font-mono text-[8.5px] font-bold uppercase tracking-[0.14em] ${
                                  isSelected
                                    ? 'text-forest-700'
                                    : isCompleted
                                    ? 'text-emerald-400'
                                    : 'text-forest-400'
                                }`}
                              >
                                {stage.roleTag}
                              </div>
                              <h3 className="font-display text-[13.5px] font-semibold leading-snug">
                                {stage.title}
                              </h3>
                              <p
                                className={`text-[10.5px] leading-snug ${
                                  isSelected ? 'text-forest-800 font-medium' : 'text-forest-400'
                                }`}
                              >
                                {stage.summary}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* SPECIFIC APPLIED INTELLIGENCES INSIDE ACTIVE STAGE */}
                  <div className="w-[880px] mx-auto rounded-2xl border border-forest-800/95 bg-forest-900/75 p-4 space-y-3">
                    <div
                      key={`hdr-${activeStage.id}`}
                      className="flex items-center justify-between gap-3 pb-2.5 border-b border-forest-800 aei-phase-fade"
                    >
                      <div className="flex items-center gap-2.5 font-mono text-[10.5px] font-bold uppercase tracking-widest">
                        <span className="text-cloud">
                          0{activeStage.order} · {activeStage.title.toUpperCase()}
                        </span>
                        <span className="text-forest-600">—</span>
                        <span className="text-forest-300">APPLIED INTELLIGENCES</span>
                      </div>
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold text-emerald-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        STAGE 0{activeStage.order} / 05 ACTIVE
                      </span>
                    </div>

                    <div
                      key={`cards-${activeStage.id}`}
                      className="grid grid-cols-3 gap-4 aei-phase-fade"
                    >
                      {activeStage.intelligences.map((intel, idx) => {
                        const IntelIcon = intel.icon;
                        return (
                          <div
                            key={intel.id}
                            className="rounded-xl border border-forest-700/80 bg-forest-950/90 p-3.5 space-y-2 shadow-sm"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-forest-900 border border-forest-700 flex items-center justify-center text-cloud">
                                  <IntelIcon className="w-3.5 h-3.5" />
                                </div>
                                <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-forest-400">
                                  {intel.capabilityRole}
                                </span>
                              </div>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            </div>

                            <div className="font-display text-[13.5px] font-semibold text-foreground leading-snug">
                              {intel.name}
                            </div>

                            <p className="text-[11.5px] text-forest-300 leading-relaxed">
                              {intel.appliedOutput}
                            </p>

                            <div className="pt-1.5 border-t border-forest-800/80 font-mono text-[9.5px] text-cloud/85 truncate">
                              $ {intel.command} <span className="text-forest-500">· #{idx + 1}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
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
