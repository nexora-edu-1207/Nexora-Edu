import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AEI_CORE_EVENT_TOPICS,
  AdaptiveKnowledgeGraph,
  CONSTRAINT_OPERATORS,
  GOVERNANCE_DECISIONS,
  createAEI,
} from '../index.ts';
import type {
  AEIRequest,
  AdaptiveRecommendation,
  EngineExecutionContext,
  IntelligenceEngine,
  KnowledgeEdge,
  KnowledgeNode,
  LearningSignal,
} from '../index.ts';

function buildRequest(
  learnerId: string,
  requestId: string,
  overrides: Partial<AEIRequest> = {}
): AEIRequest {
  return {
    requestId,
    correlationId: overrides.correlationId ?? `corr-${requestId}`,
    learnerId,
    intent: overrides.intent ?? {
      action: 'recommend.pathways',
      domains: ['applied-engineering', 'systems-theory'],
      goal: 'Select the best next learning track',
    },
    payload: overrides.payload ?? {},
    ...(overrides.constraints ? { constraints: overrides.constraints } : {}),
    ...(overrides.preferredCapabilities
      ? { preferredCapabilities: overrides.preferredCapabilities }
      : {}),
    ...(overrides.maxRecommendations !== undefined
      ? { maxRecommendations: overrides.maxRecommendations }
      : {}),
    ...(overrides.timeoutMs !== undefined ? { timeoutMs: overrides.timeoutMs } : {}),
    traceEnabled: overrides.traceEnabled ?? true,
    timestamp: overrides.timestamp ?? '2026-12-05T10:00:00.000Z',
    ...(overrides.metadata ? { metadata: overrides.metadata } : {}),
  };
}

function buildSharedAdaptiveEnvironment() {
  const graph = new AdaptiveKnowledgeGraph({ sourceId: 'e2e-shared-graph' });

  const nodes: KnowledgeNode[] = [
    {
      id: 'node-lab-microgrid',
      kind: 'project',
      title: 'Microgrid Prototype Lab',
      summary: 'Hands-on embedded controller build under $40 kit budget.',
      tags: ['applied-engineering', 'hands-on', 'visual', 'hardware'],
      weights: { hands_on: 0.95, visual: 0.85, practical: 0.9, theory: 0.1 },
      confidence: 0.84,
      sourceId: 'e2e-shared-graph',
      attributes: { costUsd: 35, effortHours: 5, format: 'self-paced-kit', difficulty: 0.55 },
      updatedAt: '2026-12-05T09:00:00.000Z',
    },
    {
      id: 'node-lab-expensive',
      kind: 'workshop',
      title: 'Enterprise Robotics Bootcamp',
      summary: 'High-cost intensive hardware residency.',
      tags: ['applied-engineering', 'hands-on', 'hardware'],
      weights: { hands_on: 0.9, practical: 0.95 },
      confidence: 0.86,
      sourceId: 'e2e-shared-graph',
      attributes: { costUsd: 950, effortHours: 12, format: 'bootcamp', difficulty: 0.65 },
      updatedAt: '2026-12-05T09:00:00.000Z',
    },
    {
      id: 'node-theory-category',
      kind: 'monograph',
      title: 'Categorical Systems Semantics',
      summary: 'Formal axiomatic proofs and compositional system models.',
      tags: ['systems-theory', 'theory', 'textual', 'proofs'],
      weights: { theory: 0.96, textual: 0.92, abstract: 0.88, hands_on: 0.08 },
      confidence: 0.82,
      sourceId: 'e2e-shared-graph',
      attributes: { costUsd: 0, effortHours: 14, format: 'monograph', difficulty: 0.72 },
      updatedAt: '2026-12-05T09:00:00.000Z',
    },
    {
      id: 'node-bridge-sim',
      kind: 'simulation',
      title: 'Interactive Control Loop Sandbox',
      summary: 'Exploratory visual sandbox bridging theory and applied builds.',
      tags: ['applied-engineering', 'systems-theory', 'exploration', 'simulation'],
      weights: { exploration: 0.92, visual: 0.65, theory: 0.55, hands_on: 0.55 },
      confidence: 0.78,
      sourceId: 'e2e-shared-graph',
      attributes: { costUsd: 15, effortHours: 4, format: 'browser-sim', difficulty: 0.5 },
      updatedAt: '2026-12-05T09:00:00.000Z',
    },
    {
      id: 'node-legacy-plc',
      kind: 'module',
      title: 'Legacy Relay Ladder Logic',
      summary: 'Classical industrial relay sequencing patterns.',
      tags: ['legacy_plc', 'applied-engineering'],
      weights: { legacy_plc: 0.95, hands_on: 0.7 },
      confidence: 0.85,
      sourceId: 'e2e-shared-graph',
      attributes: { costUsd: 0, effortHours: 4, format: 'reading', difficulty: 0.45 },
      updatedAt: '2026-11-01T09:00:00.000Z',
    },
    {
      id: 'node-fresh-edge-ai',
      kind: 'lab',
      title: 'Adaptive Edge Inference Studio',
      summary: 'Low-latency adaptive inference pipelines on edge devices.',
      tags: ['adaptive_edge', 'applied-engineering', 'hands-on'],
      weights: { adaptive_edge: 0.95, hands_on: 0.85 },
      confidence: 0.88,
      sourceId: 'e2e-shared-graph',
      attributes: { costUsd: 20, effortHours: 5, format: 'sandbox', difficulty: 0.55 },
      updatedAt: '2026-12-05T09:00:00.000Z',
    },
  ];

  const edges: KnowledgeEdge[] = [
    {
      id: 'edge-bridge-to-lab',
      fromId: 'node-bridge-sim',
      toId: 'node-lab-microgrid',
      relation: 'bridges_to',
      weight: 0.82,
      confidence: 0.85,
    },
    {
      id: 'edge-theory-to-bridge',
      fromId: 'node-theory-category',
      toId: 'node-bridge-sim',
      relation: 'exemplified_by',
      weight: 0.76,
      confidence: 0.8,
    },
  ];

  const handsOnEngine: IntelligenceEngine = {
    manifest: {
      engineId: 'hands-on-lab-engine',
      name: 'Hands-On Lab Engine',
      version: '1.0.0',
      description: 'Proposes practical hardware and sandbox project builds.',
      capabilities: [
        {
          id: 'labs.practical',
          domain: 'applied-engineering',
          description: 'Practical lab and kit recommendations',
          supportedIntents: ['recommend.*', 'explore.*'],
          basePriority: 0.85,
          tags: ['hands-on', 'practical', 'visual', 'applied-engineering'],
        },
      ],
      requiredPermissions: [{ scope: 'knowledge', actions: ['read'] }],
      defaultTimeoutMs: 2000,
    },
    assessRelevance: (_req, ctx) => {
      const handsOnPref =
        ctx.profile.preferences.weights.hands_on ??
        ctx.profile.preferences.dimensions?.modality?.hands_on ??
        0.25;
      const handsOnInterest = ctx.profile.interestScores.hands_on ?? 0.25;
      return Math.min(1, 0.25 + 0.45 * handsOnPref + 0.3 * handsOnInterest);
    },
    execute: async (ctx: EngineExecutionContext) => {
      const matches = await ctx.knowledge.query({
        preferredTags: ['hands-on', 'applied-engineering', ...ctx.request.intent.domains],
        limit: 6,
      });

      const recommendations: AdaptiveRecommendation[] = matches
        .filter((m) => m.node.id !== 'node-theory-category')
        .map((match) => ({
          recommendationId: `rec-${match.node.id}`,
          engineId: 'hands-on-lab-engine',
          kind: match.node.kind,
          title: match.node.title,
          description: match.node.summary ?? match.node.title,
          score: Math.min(0.95, Math.max(0.55, match.score)),
          confidence: match.node.confidence,
          uncertainty: 0.18,
          tags: [...match.node.tags],
          preferenceAlignment: { ...match.node.weights },
          knowledgeNodeIds: [match.node.id],
          actionItems: [`Start ${match.node.title}`],
          rationale: `Selected practical track from ${match.node.id}`,
          metadata: { ...match.node.attributes },
        }));

      return {
        engineId: 'hands-on-lab-engine',
        status: 'ok',
        recommendations,
        reasoningSteps: [
          {
            stepId: `step-ho-${ctx.request.requestId}`,
            engineId: 'hands-on-lab-engine',
            order: 1,
            operation: 'practical.match',
            summary: `Evaluated ${recommendations.length} hands-on candidate(s).`,
            inputsUsed: ['preferences.hands_on', 'knowledge.query'],
            evidenceIds: recommendations.flatMap((r) => r.knowledgeNodeIds ?? []),
            confidence: 0.84,
          },
        ],
        proposedDeltas: [
          {
            deltaId: `delta-ho-${ctx.request.requestId}`,
            learnerId: ctx.request.learnerId,
            source: 'hands-on-lab-engine',
            reason: 'Reinforce practical preference after lab plan generation',
            preferenceDeltas: {
              modality: { hands_on: 0.08 },
            },
            confidence: 0.78,
            timestamp: ctx.request.timestamp,
          },
        ],
        confidence: 0.84,
        uncertainty: 0.18,
        durationMs: 2,
      };
    },
  };

  const theoryEngine: IntelligenceEngine = {
    manifest: {
      engineId: 'theory-seminar-engine',
      name: 'Theory Seminar Engine',
      version: '1.0.0',
      description: 'Proposes rigorous formal theory and proof monographs.',
      capabilities: [
        {
          id: 'theory.monograph',
          domain: 'systems-theory',
          description: 'Formal conceptual mastery pathways',
          supportedIntents: ['recommend.*', 'explore.*'],
          basePriority: 0.85,
          tags: ['theory', 'textual', 'systems-theory'],
        },
      ],
      requiredPermissions: [{ scope: 'knowledge', actions: ['read'] }],
      defaultTimeoutMs: 2000,
    },
    assessRelevance: (_req, ctx) => {
      const theoryPref =
        ctx.profile.preferences.weights.theory ??
        ctx.profile.preferences.dimensions?.modality?.theory ??
        0.25;
      const theoryInterest = ctx.profile.interestScores.theory ?? 0.25;
      return Math.min(1, 0.25 + 0.45 * theoryPref + 0.3 * theoryInterest);
    },
    execute: async (ctx: EngineExecutionContext) => {
      const theoryNode = await ctx.knowledge.getNode('node-theory-category');
      const simNode = await ctx.knowledge.getNode('node-bridge-sim');
      const recs: AdaptiveRecommendation[] = [];

      if (theoryNode) {
        recs.push({
          recommendationId: 'rec-node-theory-category',
          engineId: 'theory-seminar-engine',
          kind: theoryNode.kind,
          title: theoryNode.title,
          description: theoryNode.summary ?? theoryNode.title,
          score: 0.82,
          confidence: theoryNode.confidence,
          uncertainty: 0.22,
          tags: [...theoryNode.tags],
          preferenceAlignment: { ...theoryNode.weights },
          knowledgeNodeIds: [theoryNode.id],
          actionItems: ['Study axiomatic proof chapters 1-3'],
          rationale: 'Matched formal theory emphasis from graph node.',
          metadata: { ...theoryNode.attributes },
        });
      }
      if (simNode) {
        recs.push({
          recommendationId: 'rec-theory-sim-bridge',
          engineId: 'theory-seminar-engine',
          kind: simNode.kind,
          title: simNode.title,
          description: simNode.summary ?? simNode.title,
          score: 0.68,
          confidence: simNode.confidence,
          uncertainty: 0.32,
          tags: [...simNode.tags],
          preferenceAlignment: { ...simNode.weights },
          knowledgeNodeIds: [simNode.id],
          rationale: 'Exploratory simulation supplementing formal proofs.',
          metadata: { ...simNode.attributes },
        });
      }

      return {
        engineId: 'theory-seminar-engine',
        status: 'ok',
        recommendations: recs,
        reasoningSteps: [
          {
            stepId: `step-th-${ctx.request.requestId}`,
            engineId: 'theory-seminar-engine',
            order: 1,
            operation: 'theory.synthesis',
            summary: 'Ranked formal theory monograph and conceptual bridge.',
            inputsUsed: ['preferences.theory', 'knowledge.getNode'],
            evidenceIds: recs.flatMap((r) => r.knowledgeNodeIds ?? []),
            confidence: 0.8,
          },
        ],
        proposedDeltas: [
          {
            deltaId: `delta-th-${ctx.request.requestId}`,
            learnerId: ctx.request.learnerId,
            source: 'theory-seminar-engine',
            reason: 'Track theoretical framing engagement',
            preferenceDeltas: {
              modality: { theory: 0.06 },
            },
            confidence: 0.72,
            timestamp: ctx.request.timestamp,
          },
        ],
        confidence: 0.8,
        uncertainty: 0.24,
        durationMs: 2,
      };
    },
  };

  return { graph, nodes, edges, handsOnEngine, theoryEngine };
}

test('E2E closed-loop adaptation: same AEI instance diverges across learners, updates via recordFeedback, and decays stale interests', async () => {
  const { graph, nodes, edges, handsOnEngine, theoryEngine } = buildSharedAdaptiveEnvironment();
  await graph.upsertNodes(nodes);
  await graph.upsertEdges(edges);

  const aei = createAEI({
    knowledgeAdapters: [graph],
    orchestratorOptions: {
      policy: {
        mergeStrategy: 'weighted_score',
        minRelevanceThreshold: 0.2,
      },
    },
  });
  aei.registerEngine(handsOnEngine);
  aei.registerEngine(theoryEngine);

  const capturedTopics: string[] = [];
  aei.eventBus.subscribe('aei.*', (env) => {
    capturedTopics.push(env.topic);
  });

  // -------------------------------------------------------------------------
  // Learner A: Budget-constrained hands-on learner
  // -------------------------------------------------------------------------
  await aei.contextManager.getOrCreateContext('learner-a-handson', {
    tags: ['applied-engineering', 'hands-on'],
    interestScores: { hands_on: 0.9, 'applied-engineering': 0.88, theory: 0.1 },
    masteryScores: { 'applied-engineering': 0.48 },
    preferences: {
      weights: { hands_on: 0.75, visual: 0.2, theory: 0.05 },
      dimensions: { modality: { hands_on: 0.88, theory: 0.12 } },
      confidence: 0.85,
      uncertainty: 0.15,
    },
    objectives: [
      {
        id: 'obj-a',
        label: 'Build affordable microgrid hardware prototype',
        priority: 0.95,
        tags: ['hands-on', 'applied-engineering', 'hardware'],
      },
    ],
    constraints: {
      rules: [
        {
          id: 'max-budget-50',
          category: 'budget',
          key: 'costUsd',
          operator: CONSTRAINT_OPERATORS.LTE,
          value: 50,
          severity: 'hard',
        },
        {
          id: 'prefer-short-hours',
          category: 'time',
          key: 'effortHours',
          operator: CONSTRAINT_OPERATORS.LTE,
          value: 6,
          severity: 'soft',
          weight: 0.75,
        },
      ],
    },
  });

  const sigA = await aei.ingestSignal({
    signalId: 'sig-a-1',
    learnerId: 'learner-a-handson',
    kind: 'dwell',
    source: 'lab-ide',
    targetIds: ['hands_on'],
    observations: { hands_on: 0.95, visual: 0.85 },
    strength: 0.85,
    confidence: 0.9,
    timestamp: '2026-12-05T10:00:10.000Z',
  });
  assert.ok(sigA.adaptation.weightShifts.interest || sigA.adaptation.weightShifts.preferences);

  const respA = await aei.process(
    buildRequest('learner-a-handson', 'req-a-1', {
      timestamp: '2026-12-05T10:01:00.000Z',
    })
  );

  assert.equal(respA.status, 'ok');
  assert.equal(respA.governanceVerdict?.decision, GOVERNANCE_DECISIONS.ALLOW);
  assert.ok(respA.recommendations.length >= 1);
  assert.equal(respA.recommendations[0].recommendationId, 'rec-node-lab-microgrid');
  assert.ok(
    respA.personalization?.filteredRecommendations.some(
      (r) => r.recommendationId === 'rec-node-lab-expensive'
    ),
    'Expensive $950 bootcamp must be filtered by Learner A hard budget constraint'
  );
  assert.ok(respA.adaptation);
  assert.ok(respA.adaptation.snapshotVersionAfter > respA.adaptation.snapshotVersionBefore);
  assert.ok(Object.keys(respA.adaptation.weightShifts).length > 0);

  // -------------------------------------------------------------------------
  // Learner B: Theory-oriented high-uncertainty explorer (EXACT SAME AEI instance)
  // -------------------------------------------------------------------------
  await aei.contextManager.getOrCreateContext('learner-b-theory', {
    tags: ['systems-theory', 'theory', 'textual'],
    interestScores: { theory: 0.94, 'systems-theory': 0.9, hands_on: 0.08 },
    masteryScores: { theory: 0.65 },
    preferences: {
      weights: { theory: 0.82, textual: 0.15, hands_on: 0.03 },
      dimensions: { modality: { theory: 0.92, hands_on: 0.08 } },
      confidence: 0.25,
      uncertainty: 0.88,
    },
    objectives: [
      {
        id: 'obj-b',
        label: 'Explore formal categorical semantics and proofs',
        priority: 0.92,
        tags: ['theory', 'systems-theory', 'proofs'],
      },
    ],
  });

  const respB = await aei.process(
    buildRequest('learner-b-theory', 'req-b-1', {
      timestamp: '2026-12-05T10:02:00.000Z',
    })
  );

  assert.equal(respB.status, 'ok');
  assert.ok(respB.recommendations.length >= 2);
  assert.notEqual(
    respB.recommendations[0].recommendationId,
    respA.recommendations[0].recommendationId,
    'Recommendations must diverge meaningfully between Learner A and Learner B'
  );
  assert.equal(respB.recommendations[0].recommendationId, 'rec-node-theory-category');
  assert.ok(
    (respB.personalization?.explorationFactor ?? 0) >
      (respA.personalization?.explorationFactor ?? 0),
    'High-uncertainty Learner B must have a higher explorationFactor than low-uncertainty Learner A'
  );

  const hasExplorationBonus = Object.values(respB.personalization?.details ?? {}).some(
    (d) => d.explorationBonus > 0.01
  );
  assert.ok(hasExplorationBonus, 'Expected non-zero explorationBonus for high-uncertainty explorer');

  // -------------------------------------------------------------------------
  // Learner C: Mid-journey pivot after negative feedback + pivot signal
  // -------------------------------------------------------------------------
  await aei.contextManager.getOrCreateContext('learner-c-pivot', {
    tags: ['systems-theory', 'theory'],
    interestScores: { theory: 0.88, hands_on: 0.18 },
    preferences: {
      weights: { theory: 0.85, hands_on: 0.15 },
      dimensions: { modality: { theory: 0.85, hands_on: 0.15 } },
      confidence: 0.72,
      uncertainty: 0.3,
    },
    objectives: [
      {
        id: 'obj-c-initial',
        label: 'Formal systems study',
        priority: 0.85,
        tags: ['theory'],
      },
    ],
  });

  const respC1 = await aei.process(
    buildRequest('learner-c-pivot', 'req-c-1', {
      timestamp: '2026-12-05T10:03:00.000Z',
    })
  );
  assert.equal(respC1.recommendations[0].recommendationId, 'rec-node-theory-category');

  const theoryEngineWeightBefore = aei.orchestrator.getAdaptiveWeight('theory-seminar-engine');
  const theoryNodeBefore = await aei.knowledgeLayer.getNode('node-theory-category');
  const snapCBefore = await aei.contextManager.getSnapshot('learner-c-pivot');
  assert.ok(theoryNodeBefore && snapCBefore);

  // Learner C rejects theory recommendation and provides dimensionDeltas shifting toward hands_on
  const fbNeg = await aei.recordFeedback({
    feedbackId: 'fb-c-dismiss',
    learnerId: 'learner-c-pivot',
    requestId: 'req-c-1',
    recommendationId: 'rec-node-theory-category',
    kind: 'dismissed',
    score: -0.85,
    dimensionDeltas: {
      modality: { hands_on: 0.85, theory: -0.7 },
    },
    timestamp: '2026-12-05T10:04:00.000Z',
  });

  const theoryEngineWeightAfterNeg = aei.orchestrator.getAdaptiveWeight('theory-seminar-engine');
  const theoryNodeAfterNeg = await aei.knowledgeLayer.getNode('node-theory-category');
  assert.ok(
    theoryEngineWeightAfterNeg < theoryEngineWeightBefore,
    'Negative feedback must reduce EngineOrchestrator adaptive weight for theory-seminar-engine'
  );
  assert.ok(
    theoryNodeAfterNeg && theoryNodeAfterNeg.confidence < theoryNodeBefore.confidence,
    'Negative feedback must reduce KnowledgeLayer confidence for negatively-rated node'
  );
  assert.ok(
    fbNeg.context.adaptation.weightShifts['dimension:modality'] !== undefined ||
      fbNeg.context.adaptation.weightShifts.preferences !== undefined,
    'ContextManager AdaptationReport must reflect preference shift after feedback'
  );

  // Learner C reinforces pivot with an explicit pivot LearningSignal + objective update
  const pivotSig: LearningSignal = {
    signalId: 'sig-c-pivot',
    learnerId: 'learner-c-pivot',
    kind: 'pivot',
    source: 'learner-portal',
    targetIds: ['hands_on', 'applied-engineering'],
    observations: { hands_on: 0.96, visual: 0.9, 'applied-engineering': 0.92 },
    strength: 0.95,
    confidence: 0.9,
    timestamp: '2026-12-05T10:05:00.000Z',
    metadata: { pivot: true },
  };
  const pivotResult = await aei.ingestSignal(pivotSig);
  assert.equal(pivotResult.drift.driftDetected, true, 'Pivot signal should trigger drift detection');
  assert.ok(
    pivotResult.adaptation.uncertaintyDelta > 0,
    'Contradictory/pivot signal should raise epistemic uncertainty'
  );

  await aei.contextManager.setObjectives('learner-c-pivot', [
    {
      id: 'obj-c-new',
      label: 'Build practical microgrid prototypes',
      priority: 0.96,
      tags: ['hands-on', 'applied-engineering'],
    },
  ]);

  // Also explicitly nudge top-level preference weights via positive hands-on feedback/signal
  await aei.contextManager.applyDelta({
    deltaId: 'delta-c-pivot-weights',
    learnerId: 'learner-c-pivot',
    source: 'learner-portal',
    reason: 'Learner confirmed switch to practical hands-on track',
    preferenceDeltas: {
      top: { hands_on: 0.75, theory: -0.65 },
    },
    interestDeltas: { hands_on: 0.5, theory: -0.5 },
    confidence: 0.85,
    timestamp: '2026-12-05T10:05:30.000Z',
  });

  const respC2 = await aei.process(
    buildRequest('learner-c-pivot', 'req-c-2', {
      timestamp: '2026-12-05T10:06:00.000Z',
    })
  );

  assert.equal(respC2.status, 'ok');
  assert.equal(
    respC2.recommendations[0].recommendationId,
    'rec-node-lab-microgrid',
    'After negative feedback and pivot signal, top recommendation must shift to hands-on lab'
  );
  assert.equal(respC2.recommendations[0].engineId, 'hands-on-lab-engine');

  // Verify step priority in ExecutionPlan shifted in favor of hands-on-lab-engine
  const handsOnStep = respC2.executionPlan?.selectedEngines.find(
    (s) => s.engineId === 'hands-on-lab-engine'
  );
  const theoryStep = respC2.executionPlan?.selectedEngines.find(
    (s) => s.engineId === 'theory-seminar-engine'
  );
  assert.ok(handsOnStep && theoryStep);
  assert.ok(
    handsOnStep.priority > theoryStep.priority,
    'EngineOrchestrator routing priority must shift toward hands-on-lab-engine after pivot'
  );

  // -------------------------------------------------------------------------
  // Learner D: Exponential time-decay shifts stale interests over elapsed time
  // -------------------------------------------------------------------------
  const dayMs = 24 * 60 * 60 * 1000;
  const t0Ms = Date.now();
  const t0 = new Date(t0Ms).toISOString();
  const t28Days = new Date(t0Ms + 28 * dayMs).toISOString();

  await aei.contextManager.getOrCreateContext('learner-d-decay', {
    timestamp: t0,
    tags: ['applied-engineering'],
    interestScores: { legacy_plc: 0.94, adaptive_edge: 0.25 },
    masteryScores: { legacy_plc: 0.85 },
    preferences: {
      weights: { hands_on: 0.7, adaptive_edge: 0.15, legacy_plc: 0.15 },
      confidence: 0.8,
      uncertainty: 0.2,
    },
  });

  // At t0 (before time decay), high legacy_plc interest causes legacy_plc to outrank adaptive_edge
  const respDBefore = await aei.process(
    buildRequest('learner-d-decay', 'req-d-t0', {
      intent: {
        action: 'recommend.pathways',
        domains: ['applied-engineering'],
        goal: 'Pick next applied-engineering module',
      },
      timestamp: t0,
    }),
    {
      applyTimeDecay: true,
      decayOptions: { now: t0, halfLifeMs: 2 * dayMs },
    }
  );
  const edgeIdxBefore = respDBefore.recommendations.findIndex(
    (r) => r.recommendationId === 'rec-node-fresh-edge-ai'
  );
  const plcIdxBefore = respDBefore.recommendations.findIndex(
    (r) => r.recommendationId === 'rec-node-legacy-plc'
  );
  assert.ok(edgeIdxBefore !== -1 && plcIdxBefore !== -1);
  assert.ok(
    plcIdxBefore < edgeIdxBefore,
    'At t0 before decay, high legacy_plc interest should rank legacy_plc above adaptive_edge'
  );

  // Ingest fresh signals for adaptive_edge at t28Days
  await aei.ingestSignal({
    signalId: 'sig-d-fresh-1',
    learnerId: 'learner-d-decay',
    kind: 'assessment',
    source: 'studio-lab',
    targetIds: ['adaptive_edge'],
    observations: { adaptive_edge: 0.92 },
    strength: 0.95,
    confidence: 0.92,
    timestamp: t28Days,
  });
  await aei.ingestSignal({
    signalId: 'sig-d-fresh-2',
    learnerId: 'learner-d-decay',
    kind: 'dwell',
    source: 'studio-lab',
    targetIds: ['adaptive_edge'],
    observations: { adaptive_edge: 0.95 },
    strength: 0.95,
    confidence: 0.94,
    timestamp: t28Days,
  });

  // Project live decay at t28Days (14 half-lives of 2 days for stale legacy_plc)
  const decayedSnapshot = await aei.contextManager.getSnapshot('learner-d-decay', {
    applyDecay: true,
    decayOptions: { now: t28Days, halfLifeMs: 2 * dayMs },
  });
  assert.ok(decayedSnapshot);
  assert.ok(
    decayedSnapshot.profile.interestScores.legacy_plc < 0.01,
    `Expected stale legacy_plc interest to decay heavily after 28 days, got ${decayedSnapshot.profile.interestScores.legacy_plc}`
  );
  assert.ok(
    decayedSnapshot.profile.interestScores.adaptive_edge > 0.3 &&
      decayedSnapshot.profile.interestScores.adaptive_edge >
        decayedSnapshot.profile.interestScores.legacy_plc * 10,
    `Fresh adaptive_edge interest at t28Days must remain high above decayed legacy_plc, got adaptive_edge=${decayedSnapshot.profile.interestScores.adaptive_edge}, legacy_plc=${decayedSnapshot.profile.interestScores.legacy_plc}`
  );
  assert.ok(
    decayedSnapshot.profile.masteryScores.legacy_plc >= 0.45,
    'High-confidence mastery should retain a confidence-weighted floor under time decay'
  );

  // Process request at t28Days with decayOptions; fresh edge node must overtake stale legacy PLC node
  const respDDecayed = await aei.process(
    buildRequest('learner-d-decay', 'req-d-decayed', {
      intent: {
        action: 'recommend.pathways',
        domains: ['applied-engineering'],
        goal: 'Pick next applied-engineering module',
      },
      timestamp: t28Days,
    }),
    {
      applyTimeDecay: true,
      decayOptions: { now: t28Days, halfLifeMs: 2 * dayMs },
    }
  );

  const edgeIdx = respDDecayed.recommendations.findIndex(
    (r) => r.recommendationId === 'rec-node-fresh-edge-ai'
  );
  const plcIdx = respDDecayed.recommendations.findIndex(
    (r) => r.recommendationId === 'rec-node-legacy-plc'
  );
  assert.ok(edgeIdx !== -1 && plcIdx !== -1, 'Expected both edge AI and legacy PLC candidates');
  assert.ok(
    edgeIdx < plcIdx,
    'After 28 days of time decay, fresh adaptive_edge candidate must rank above stale legacy_plc candidate'
  );

  assert.ok(capturedTopics.includes(AEI_CORE_EVENT_TOPICS.SIGNAL_PROCESSED));
  assert.ok(capturedTopics.includes(AEI_CORE_EVENT_TOPICS.RESPONSE_COMPLETED));
  assert.ok(capturedTopics.includes(AEI_CORE_EVENT_TOPICS.FEEDBACK_RECORDED));
});
