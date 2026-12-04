'use client';

import React, { useEffect, useState } from 'react';
import {
  Activity,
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
import { SlidingTabs } from '@/components/ui/SlidingTabs';

type SequenceId = 'intake' | 'decision' | 'execution' | 'loop';

interface EngineNode {
  id: string;
  name: string;
  role: string;
  sequence: SequenceId;
  command: string;
  output: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ENGINE_NODES: EngineNode[] = [
  // Sequence 1: Intake & Validation
  {
    id: 'context',
    name: 'Context Engine',
    role: 'LEARNER PROFILE',
    sequence: 'intake',
    command: 'aei context --parse academics skills constraints',
    output: 'Captured marks, study stage, goals & Skills Zone baseline.',
    icon: Layers,
  },
  {
    id: 'trust',
    name: 'Trust Engine',
    role: 'DATA VERIFICATION',
    sequence: 'intake',
    command: 'aei trust --verify credentials institutions',
    output: 'Cross-checked official cutoffs, accreditations & fee sources.',
    icon: ShieldCheck,
  },
  {
    id: 'eligibility',
    name: 'Eligibility Engine',
    role: 'RULE GATEKEEPER',
    sequence: 'intake',
    command: 'aei eligibility --check streams cutoffs quotas',
    output: 'Filtered qualified streams & exact entrance thresholds.',
    icon: UserCheck,
  },
  // Sequence 2: Decision & Graph
  {
    id: 'pathgraph',
    name: 'PathGraph Engine',
    role: 'ROUTE TOPOLOGY',
    sequence: 'decision',
    command: 'aei pathgraph --map academic-career-edges',
    output: 'Built weighted multi-hop routes across degree & skill paths.',
    icon: GitBranch,
  },
  {
    id: 'choice',
    name: 'Choice Engine',
    role: 'FIT RANKING',
    sequence: 'decision',
    command: 'aei choice --rank fit-roi-clarity',
    output: 'Scored optimal branches matching aptitude & market demand.',
    icon: Compass,
  },
  {
    id: 'whatif',
    name: 'What-If Engine',
    role: 'SCENARIO SIMULATOR',
    sequence: 'decision',
    command: 'aei whatif --simulate rank-shift budget-change',
    output: 'Stress-tested Plan A & fallback branches under rank variance.',
    icon: Activity,
  },
  // Sequence 3: Execution & Readiness
  {
    id: 'roadmap',
    name: 'Roadmap Engine',
    role: 'ACTION TIMELINE',
    sequence: 'execution',
    command: 'aei roadmap --build milestones weekly',
    output: 'Generated step-by-step academic + Skills Zone sprints.',
    icon: Map,
  },
  {
    id: 'skillgap',
    name: 'SkillGap Engine',
    role: 'SKILLS ZONE SYNC',
    sequence: 'execution',
    command: 'aei skillgap --audit syllabus-vs-industry',
    output: 'Identified out-of-the-box technical & project skill gaps.',
    icon: Cpu,
  },
  {
    id: 'opportunity',
    name: 'Opportunity Engine',
    role: 'SCHOLARSHIPS & LABS',
    sequence: 'execution',
    command: 'aei opportunity --match internships hackathons',
    output: 'Matched live fellowships, competitions & admissions alerts.',
    icon: Sparkles,
  },
  // Sequence 4: Continuous Loops
  {
    id: 'mentor',
    name: 'Mentor Engine',
    role: 'AI GUIDANCE LOOP',
    sequence: 'loop',
    command: 'aei mentor --advise daily-checkins',
    output: 'Calibrated contextual Q&A, study nudges & blocker fixes.',
    icon: Zap,
  },
  {
    id: 'growth',
    name: 'Growth Engine',
    role: 'READINESS DELTA',
    sequence: 'loop',
    command: 'aei growth --track velocity portfolio',
    output: 'Measured weekly progress across academics & Skills Zone.',
    icon: TrendingUp,
  },
  {
    id: 'quality',
    name: 'Quality Engine',
    role: 'OUTCOME AUDITOR',
    sequence: 'loop',
    command: 'aei quality --audit recommendation-precision',
    output: 'Continuously validated guidance accuracy with zero guesswork.',
    icon: Award,
  },
];

const SEQUENCE_META: Record<SequenceId, { label: string; title: string; cmd: string }> = {
  intake: {
    label: '01 · Intake',
    title: 'Context → Trust → Eligibility',
    cmd: 'nexora run --seq=01-intake-validation',
  },
  decision: {
    label: '02 · Graph',
    title: 'PathGraph → Choice → What-If',
    cmd: 'nexora run --seq=02-decision-simulation',
  },
  execution: {
    label: '03 · Build',
    title: 'Roadmap → SkillGap → Opportunity',
    cmd: 'nexora run --seq=03-execution-skills-zone',
  },
  loop: {
    label: '04 · Adapt',
    title: 'Mentor → Growth → Quality',
    cmd: 'nexora run --seq=04-adaptive-feedback',
  },
};

const SEQUENCE_ORDER: SequenceId[] = ['intake', 'decision', 'execution', 'loop'];

/**
 * Interactive workflow canvas representing Nexora's 12 AEI Engines in an Apple Command-Prompt style.
 */
export function AeiWorkflowCanvas() {
  const [activeSeq, setActiveSeq] = useState<SequenceId>('intake');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('context');
  const [isRunning, setIsRunning] = useState(false);
  const [executedCount, setExecutedCount] = useState(3);
  const [zoom, setZoom] = useState(100);

  const visibleNodes = ENGINE_NODES.filter((n) => n.sequence === activeSeq);
  const selectedNode =
    ENGINE_NODES.find((n) => n.id === selectedNodeId) || visibleNodes[0];

  const handleSequenceChange = (seqId: SequenceId) => {
    setActiveSeq(seqId);
    const first = ENGINE_NODES.find((n) => n.sequence === seqId);
    if (first) setSelectedNodeId(first.id);
    setExecutedCount(3);
    setIsRunning(false);
  };

  const handleRunSequence = () => {
    if (isRunning) return;
    setIsRunning(true);
    setExecutedCount(0);
  };

  useEffect(() => {
    if (!isRunning) return;
    if (executedCount >= visibleNodes.length) {
      const doneTimer = setTimeout(() => setIsRunning(false), 350);
      return () => clearTimeout(doneTimer);
    }

    const timer = setTimeout(() => {
      const nextCount = executedCount + 1;
      setExecutedCount(nextCount);
      const activeNode = visibleNodes[nextCount - 1];
      if (activeNode) setSelectedNodeId(activeNode.id);
    }, 520);

    return () => clearTimeout(timer);
  }, [isRunning, executedCount, visibleNodes]);

  return (
    <section id="aei-pillars" className="relative px-4 sm:px-6 lg:px-8 py-20 border-t border-forest-800/70">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-forest-900 border border-forest-700 font-mono text-[10px] font-bold uppercase tracking-widest text-cloud">
              <Terminal className="w-3.5 h-3.5" />
              <span>AEI ARCHITECTURE · 12 ENGINES IN SEQUENCE</span>
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-foreground leading-tight">
              Every guidance engine wired as an executable workflow.
            </h2>
            <p className="text-sm sm:text-base text-forest-300 leading-relaxed">
              Explore all 12 Adaptive Educational Intelligence engines organized across four sequences — click any node or hit Run to trace live command execution.
            </p>
          </div>

          <div className="lg:max-w-xl w-full">
            <SlidingTabs
              ariaLabel="AEI Engine Sequences"
              layout="scroll"
              variant="cloud"
              rounded="xl"
              size="md"
              value={activeSeq}
              onChange={(id) => handleSequenceChange(id as SequenceId)}
              itemClassName="font-mono text-[11px]"
              items={SEQUENCE_ORDER.map((seq) => ({
                id: seq,
                label: SEQUENCE_META[seq].label,
              }))}
            />
          </div>
        </div>

        {/* Apple Command-Prompt Workflow Canvas Window */}
        <div className="rounded-3xl border border-forest-700/90 bg-forest-950 shadow-[0_24px_70px_rgba(0,0,0,0.75)] overflow-hidden">
          {/* macOS Terminal Top Window Bar */}
          <div className="px-4 sm:px-6 py-3.5 bg-forest-900/95 border-b border-forest-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4">
              {/* macOS Traffic Lights */}
              <div className="flex items-center gap-2" aria-hidden="true">
                <span className="w-3 h-3 rounded-full bg-[#FF5F57] inline-block" />
                <span className="w-3 h-3 rounded-full bg-[#FEBC2E] inline-block" />
                <span className="w-3 h-3 rounded-full bg-[#28C840] inline-block" />
              </div>

              <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-lg bg-forest-950 border border-forest-800 font-mono text-[11px] text-forest-300">
                <span className="text-cloud">$</span>
                <span>{SEQUENCE_META[activeSeq].cmd}</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRunSequence}
                disabled={isRunning}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-cloud text-forest-950 font-mono text-[11px] font-bold uppercase tracking-wider hover:bg-cloud-bright disabled:opacity-60 transition cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>{isRunning ? 'Running...' : 'Trigger'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleSequenceChange(activeSeq)}
                aria-label="Reset workflow view"
                className="w-8 h-8 rounded-xl bg-forest-950 border border-forest-700 hover:border-cloud/45 text-forest-300 hover:text-cloud flex items-center justify-center transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Dotted Canvas Body */}
          <div className="relative p-5 sm:p-8 lg:p-10 auth-dotted-grid-bg min-h-[420px] flex flex-col justify-between gap-8">
            {/* Connected Node Flow Architecture */}
            <div
              className="transition-transform duration-200 origin-center"
              style={{ transform: `scale(${zoom / 100})` }}
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                {/* Left Input Trigger Node */}
                <div className="lg:col-span-3">
                  <div className="rounded-2xl border border-forest-700 bg-forest-900/95 p-4 shadow-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cloud">
                        <Terminal className="w-3.5 h-3.5" />
                        Input Trigger
                      </span>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    </div>
                    <div className="font-display text-sm font-semibold text-foreground">
                      Learner Prompt
                    </div>
                    <div className="font-mono text-[11px] text-forest-400 mt-1 truncate">
                      {SEQUENCE_META[activeSeq].title}
                    </div>
                  </div>
                </div>

                {/* Dashed Connector Arrow (Desktop) */}
                <div className="hidden lg:flex lg:col-span-1 items-center justify-center" aria-hidden="true">
                  <div className="w-full flex items-center">
                    <div className="w-2 h-2 rounded-full border border-cloud/70 bg-forest-950 shrink-0" />
                    <div className="flex-1 h-px border-t border-dashed border-cloud/45" />
                    <div className="w-2 h-2 rounded-full bg-cloud shrink-0" />
                  </div>
                </div>

                {/* Center / Branched Engine Nodes (3 Nodes in active Sequence) */}
                <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-3 gap-4">
                  {visibleNodes.map((node, index) => {
                    const Icon = node.icon;
                    const isSelected = selectedNode.id === node.id;
                    const isCompleted = index < executedCount;
                    const isCurrentlyRunning = isRunning && index === executedCount;

                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedNodeId(node.id)}
                        className={`relative rounded-2xl p-4 text-left transition-all duration-200 cursor-pointer border ${
                          isSelected
                            ? 'bg-forest-850 border-cloud/80 shadow-[0_0_0_1px_rgba(244,247,245,0.25)] -translate-y-0.5'
                            : 'bg-forest-900/95 border-forest-700 hover:border-cloud/45'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div className="w-8 h-8 rounded-xl bg-forest-950 border border-forest-700 flex items-center justify-center text-cloud">
                            <Icon className="w-4 h-4" />
                          </div>
                          {isCurrentlyRunning ? (
                            <span className="font-mono text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-cloud text-forest-950 animate-pulse">
                              EXEC
                            </span>
                          ) : (
                            <CheckCircle2
                              className={`w-4 h-4 transition-colors ${
                                isCompleted ? 'text-emerald-400' : 'text-forest-600'
                              }`}
                            />
                          )}
                        </div>

                        <div className="font-display text-sm font-semibold text-foreground">
                          {node.name}
                        </div>
                        <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-forest-400 mt-1">
                          {node.role}
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-forest-800 font-mono text-[10px] text-forest-300 truncate">
                          &gt; {node.command}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick All-12 Engines Pipeline Strip */}
              <div className="mt-6 rounded-2xl border border-forest-800/90 bg-forest-900/80 p-3.5">
                <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-forest-400">
                    FULL 12-ENGINE AEI TOPOLOGY (CLICK ANY ENGINE TO INSPECT)
                  </span>
                  <span className="font-mono text-[10px] text-cloud tabular-nums">
                    {ENGINE_NODES.findIndex((n) => n.id === selectedNode.id) + 1} / 12
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ENGINE_NODES.map((node, idx) => {
                    const active = node.id === selectedNode.id;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => {
                          setActiveSeq(node.sequence);
                          setSelectedNodeId(node.id);
                          setIsRunning(false);
                          setExecutedCount(3);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg font-mono text-[10px] font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-cloud text-forest-950 font-bold'
                            : 'bg-forest-950 border border-forest-800 text-forest-300 hover:border-cloud/40 hover:text-cloud'
                        }`}
                      >
                        {String(idx + 1).padStart(2, '0')} · {node.name.replace(' Engine', '')}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom Canvas Bar: Zoom HUD + Apple Command Execution Log */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              {/* Bottom Left Canvas Scale Control */}
              <div className="lg:col-span-4 flex items-center gap-2">
                <div className="inline-flex items-center rounded-xl bg-forest-900 border border-forest-700 p-1 font-mono text-[11px] text-forest-300">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(90, z - 5))}
                    className="px-2.5 py-1 hover:text-cloud transition cursor-pointer"
                    aria-label="Zoom out workflow"
                  >
                    −
                  </button>
                  <span className="px-2 tabular-nums text-cloud font-bold">{zoom}%</span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(105, z + 5))}
                    className="px-2.5 py-1 hover:text-cloud transition cursor-pointer"
                    aria-label="Zoom in workflow"
                  >
                    +
                  </button>
                  <span className="w-px h-4 bg-forest-700 mx-1" />
                  <button
                    type="button"
                    onClick={() => setZoom(100)}
                    className="px-2.5 py-1 hover:text-cloud transition uppercase tracking-wider text-[10px] cursor-pointer"
                  >
                    Fit View
                  </button>
                </div>
              </div>

              {/* Bottom Right Live Execution Log (Reference: Image 2 + Apple Command Prompt) */}
              <div className="lg:col-span-8 rounded-2xl border border-forest-700 bg-forest-900/95 p-4 shadow-xl">
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-forest-800">
                  <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-forest-400">
                    <span>EXECUTION LOG</span>
                    <span className="text-forest-600">·</span>
                    <span className="text-cloud">{selectedNode.name}</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold text-emerald-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    READY
                  </span>
                </div>

                <div className="space-y-1.5 font-mono text-[11px]">
                  {visibleNodes.map((node, idx) => {
                    const done = idx < executedCount;
                    return (
                      <div
                        key={node.id}
                        className={`flex items-center justify-between gap-3 ${
                          done ? 'text-forest-200' : 'text-forest-500'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 truncate">
                          <span className={done ? 'text-emerald-400' : 'text-forest-600'}>
                            {done ? '✓' : '○'}
                          </span>
                          <span className="truncate">
                            {node.name}: {node.output}
                          </span>
                        </div>
                        <span className="text-[10px] text-forest-400 shrink-0 tabular-nums">
                          seq 0{SEQUENCE_ORDER.indexOf(node.sequence) + 1}.{idx + 1}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
