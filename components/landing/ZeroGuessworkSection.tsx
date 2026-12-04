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

interface EngineSpec {
  order: number;
  id: string;
  name: string;
  tag: string;
  summary: string;
  command: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ORDERED_ENGINES: EngineSpec[] = [
  {
    order: 1,
    id: 'context',
    name: 'Context Engine',
    tag: 'PROFILE',
    summary: 'Builds a structured state from your marks, stream, interests, goals, and pace.',
    command: 'aei context --capture profile',
    icon: Layers,
  },
  {
    order: 2,
    id: 'trust',
    name: 'Trust Engine',
    tag: 'VERIFIED',
    summary: 'Audits official cutoffs, fee rules, and academic sources to block stale info.',
    command: 'aei trust --verify sources',
    icon: ShieldCheck,
  },
  {
    order: 3,
    id: 'eligibility',
    name: 'Eligibility Engine',
    tag: 'GATES',
    summary: 'Checks exact stream prerequisites and entrance criteria before recommending routes.',
    command: 'aei eligibility --filter routes',
    icon: UserCheck,
  },
  {
    order: 4,
    id: 'pathgraph',
    name: 'PathGraph Engine',
    tag: 'TOPOLOGY',
    summary: 'Maps connected degree, diploma, and career edges from where you are today.',
    command: 'aei pathgraph --build edges',
    icon: GitBranch,
  },
  {
    order: 5,
    id: 'choice',
    name: 'Choice Engine',
    tag: 'RANKING',
    summary: 'Scores branches cleanly by fit, effort, financial clarity, and long-term flexibility.',
    command: 'aei choice --score options',
    icon: Compass,
  },
  {
    order: 6,
    id: 'whatif',
    name: 'What-If Engine',
    tag: 'SIMULATE',
    summary: 'Tests how rank changes or stream shifts impact your primary and backup options.',
    command: 'aei whatif --run scenarios',
    icon: Activity,
  },
  {
    order: 7,
    id: 'roadmap',
    name: 'Roadmap Engine',
    tag: 'TIMELINE',
    summary: 'Converts chosen targets into clear academic milestones and weekly action steps.',
    command: 'aei roadmap --generate sprints',
    icon: Map,
  },
  {
    order: 8,
    id: 'skillgap',
    name: 'SkillGap Engine',
    tag: 'SKILLS ZONE',
    summary: 'Finds missing practical skills and schedules out-of-the-box Skills Zone builds.',
    command: 'aei skillgap --audit gaps',
    icon: Cpu,
  },
  {
    order: 9,
    id: 'opportunity',
    name: 'Opportunity Engine',
    tag: 'OPPORTUNITIES',
    summary: 'Surfaces aligned scholarships, labs, projects, and admissions windows on time.',
    command: 'aei opportunity --match active',
    icon: Sparkles,
  },
  {
    order: 10,
    id: 'mentor',
    name: 'Mentor Engine',
    tag: 'COACHING',
    summary: 'Delivers contextual guidance, doubt resolution, and structured feedback loops.',
    command: 'aei mentor --session guide',
    icon: Zap,
  },
  {
    order: 11,
    id: 'growth',
    name: 'Growth Engine',
    tag: 'PROGRESS',
    summary: 'Tracks readiness momentum across both core academics and Skills Zone projects.',
    command: 'aei growth --measure delta',
    icon: TrendingUp,
  },
  {
    order: 12,
    id: 'quality',
    name: 'Quality Engine',
    tag: 'PRECISION',
    summary: 'Continuously audits recommendation quality to guarantee zero-guesswork guidance.',
    command: 'aei quality --audit precision',
    icon: Award,
  },
];

interface ZeroGuessworkSectionProps {
  onGetStarted: () => void;
}

/**
 * Introduces the ordered 12 AEI engines inside a sleek Apple-styled single workflow window
 * beside the zero-guesswork guidance narrative.
 */
export function ZeroGuessworkSection({ onGetStarted }: ZeroGuessworkSectionProps) {
  const [selectedOrder, setSelectedOrder] = useState<number>(1);
  const [running, setRunning] = useState(false);

  const activeEngine =
    ORDERED_ENGINES.find((e) => e.order === selectedOrder) || ORDERED_ENGINES[0];

  const handleRunAll = () => {
    if (running) return;
    setRunning(true);
    setSelectedOrder(1);
  };

  useEffect(() => {
    if (!running) return;
    if (selectedOrder >= 12) {
      const done = setTimeout(() => setRunning(false), 450);
      return () => clearTimeout(done);
    }

    const timer = setTimeout(() => {
      setSelectedOrder((prev) => prev + 1);
    }, 340);

    return () => clearTimeout(timer);
  }, [running, selectedOrder]);

  return (
    <section
      id="why-nexora"
      className="relative px-4 sm:px-6 lg:px-8 py-20 border-t border-forest-800/70"
    >
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Narrative (Preserved cleanly) */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-forest-900 border border-forest-700 font-mono text-[10px] font-bold uppercase tracking-widest text-cloud">
              <Terminal className="w-3.5 h-3.5" />
              <span>CORE AEI ENGINES</span>
            </span>

            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-foreground leading-[1.12]">
              Guidance engineered for students.{' '}
              <span className="text-cloud block sm:inline">Zero guesswork.</span>
            </h2>

            <p className="text-sm sm:text-base text-forest-300 leading-relaxed">
              Choosing courses, degrees, and career tracks shouldn&apos;t feel like gambling. At the core of Nexora sit 12 specialized AEI engines running in exact order to turn scattered questions into verified clarity.
            </p>

            {/* Active Engine Inspector Card */}
            <div className="rounded-2xl border border-forest-700 bg-forest-900/80 p-4 space-y-2">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-forest-400">
                <span>ENGINE {String(activeEngine.order).padStart(2, '0')} OF 12</span>
                <span className="text-cloud font-bold">{activeEngine.tag}</span>
              </div>
              <div className="font-display text-lg font-semibold text-foreground">
                {activeEngine.name}
              </div>
              <p className="text-xs text-forest-300 leading-relaxed">{activeEngine.summary}</p>
            </div>

            <button
              type="button"
              onClick={onGetStarted}
              id="why-nexora-cta"
              className="group min-h-[48px] inline-flex items-center gap-2.5 px-7 py-3.5 rounded-2xl bg-cloud text-forest-950 font-bold text-sm hover:bg-cloud-bright transition-all shadow-md cursor-pointer"
            >
              <span>Get Started — Free</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>

          {/* Right Single Apple-Styled 12-Engine Workflow Window */}
          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-forest-700 bg-forest-950 shadow-[0_22px_60px_rgba(0,0,0,0.75)] overflow-hidden">
              {/* macOS Window Chrome Bar */}
              <div className="px-4 sm:px-5 py-3 bg-forest-900/95 border-b border-forest-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F57]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FEBC2E]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#28C840]" />
                  </div>
                  <span className="font-mono text-[11px] text-forest-300">
                    aei-engines-sequence.zsh
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRunAll}
                    disabled={running}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cloud text-forest-950 font-mono text-[10px] font-bold uppercase tracking-wider hover:bg-cloud-bright disabled:opacity-60 transition cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{running ? 'Running 1→12' : 'Run Workflow'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRunning(false);
                      setSelectedOrder(1);
                    }}
                    aria-label="Reset engine selection"
                    className="w-7 h-7 rounded-lg bg-forest-950 border border-forest-700 text-forest-300 hover:text-cloud flex items-center justify-center transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Dotted Workflow Pipeline Grid (Ordered 01 -> 12) */}
              <div className="p-4 sm:p-6 auth-dotted-grid-bg space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {ORDERED_ENGINES.map((engine) => {
                    const Icon = engine.icon;
                    const isSelected = engine.order === selectedOrder;
                    const isPassed = engine.order <= selectedOrder;

                    return (
                      <button
                        key={engine.id}
                        type="button"
                        onClick={() => {
                          setRunning(false);
                          setSelectedOrder(engine.order);
                        }}
                        className={`group relative rounded-2xl p-3.5 text-left border transition-all duration-200 cursor-pointer ${
                          isSelected
                            ? 'bg-cloud text-forest-950 border-cloud shadow-md -translate-y-0.5'
                            : isPassed
                            ? 'bg-forest-900/95 border-cloud/45 text-foreground hover:border-cloud/75'
                            : 'bg-forest-900/85 border-forest-800 text-foreground hover:border-cloud/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span
                            className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              isSelected
                                ? 'bg-forest-950 text-cloud'
                                : 'bg-forest-950 border border-forest-800 text-forest-400'
                            }`}
                          >
                            {String(engine.order).padStart(2, '0')}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Icon
                              className={`w-3.5 h-3.5 ${
                                isSelected ? 'text-forest-950' : 'text-cloud'
                              }`}
                            />
                            <CheckCircle2
                              className={`w-3.5 h-3.5 ${
                                isSelected
                                  ? 'text-forest-950'
                                  : isPassed
                                  ? 'text-emerald-400'
                                  : 'text-forest-700'
                              }`}
                            />
                          </div>
                        </div>

                        <div className="font-display text-sm font-semibold leading-tight">
                          {engine.name}
                        </div>
                        <div
                          className={`font-mono text-[10px] mt-1 truncate ${
                            isSelected ? 'text-forest-800' : 'text-forest-400'
                          }`}
                        >
                          {engine.tag}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Live Apple Command Output Bar */}
                <div className="rounded-2xl border border-forest-800 bg-forest-900/95 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-mono text-[11px]">
                  <div className="flex items-center gap-2 text-forest-200 truncate">
                    <span className="text-cloud font-bold">$</span>
                    <span className="truncate">{activeEngine.command}</span>
                  </div>
                  <span className="text-[10px] text-emerald-400 font-bold shrink-0">
                    ✓ ENGINE {String(activeEngine.order).padStart(2, '0')} ACTIVE
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
