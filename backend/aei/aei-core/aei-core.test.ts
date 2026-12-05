import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AEI_CORE_EVENT_TOPICS,
  AEICore,
  AdaptiveKnowledgeGraph,
  BASELINE_RULE_IDS,
  CONSTRAINT_OPERATORS,
  GOVERNANCE_DECISIONS,
  createAEI,
  personalizeRecommendations,
} from '../index.ts';
import type {
  AEIRequest,
  AdaptiveRecommendation,
  EngineExecutionContext,
  FeedbackEvent,
  IntelligenceEngine,
  KnowledgeNode,
  LearningSignal,
  StudentContextSnapshot,
} from '../index.ts';

function makeRequest(overrides: Partial<AEIRequest> = {}): AEIRequest {
  return {
    requestId: overrides.requestId ?? 'req-1',
    correlationId: overrides.correlationId ?? 'corr-1',
    learnerId: overrides.learnerId ?? 'learner-1',
    intent: overrides.intent ?? {
      action: 'recommend.pathways',
      domains: ['systems', 'computation'],
      goal: 'Build distributed architecture fluency',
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

function makeCandidate(
  id: string,
  overrides: Partial<AdaptiveRecommendation> = {}
): AdaptiveRecommendation {
  return {
    recommendationId: id,
    engineId: overrides.engineId ?? 'test-engine',
    kind: overrides.kind ?? 'pathway',
    title: overrides.title ?? `Candidate ${id}`,
    description: overrides.description ?? `Description for ${id}`,
    score: overrides.score ?? 0.7,
    confidence: overrides.confidence ?? 0.8,
    uncertainty: overrides.uncertainty ?? 0.25,
    tags: overrides.tags ?? ['general'],
    preferenceAlignment: overrides.preferenceAlignment ?? {},
    ...(overrides.knowledgeNodeIds ? { knowledgeNodeIds: overrides.knowledgeNodeIds } : {}),
    ...(overrides.actionItems ? { actionItems: overrides.actionItems } : {}),
    rationale: overrides.rationale ?? `Base rationale for ${id}`,
    ...(overrides.metadata ? { metadata: overrides.metadata } : {}),
  };
}

function makeKnowledgeNode(id: string, overrides: Partial<KnowledgeNode> = {}): KnowledgeNode {
  return {
    id,
    kind: overrides.kind ?? 'concept',
    title: overrides.title ?? `Node ${id}`,
    summary: overrides.summary ?? `Summary for ${id}`,
    tags: overrides.tags ?? ['systems'],
    weights: overrides.weights ?? { systems: 0.8 },
    confidence: overrides.confidence ?? 0.82,
    sourceId: overrides.sourceId ?? 'graph-main',
    attributes: overrides.attributes ?? {},
    updatedAt: overrides.updatedAt ?? '2026-12-05T10:00:00.000Z',
  };
}

test('personalizeRecommendations: diverges across learner profiles, applies soft/hard constraints, and balances exploration without mutating inputs', async () => {
  const aei = createAEI();
  const candidates: AdaptiveRecommendation[] = [
    makeCandidate('rec-visual-systems', {
      kind: 'project',
      title: 'Interactive Systems Architecture Lab',
      score: 0.72,
      tags: ['systems', 'visual', 'hands-on'],
      preferenceAlignment: { visual: 0.95, hands_on: 0.9 },
      metadata: { effortHours: 6, difficulty: 0.65 },
    }),
    makeCandidate('rec-theory-proofs', {
      kind: 'reading',
      title: 'Formal Verification Monograph',
      score: 0.78,
      tags: ['theory', 'formal-methods', 'textual'],
      preferenceAlignment: { textual: 0.95, reading: 0.9 },
      metadata: { effortHours: 14, difficulty: 0.75 },
    }),
    makeCandidate('rec-hard-blocked', {
      kind: 'workshop',
      title: 'In-Person Weekend Intensive',
      score: 0.95,
      tags: ['systems', 'in-person'],
      preferenceAlignment: { visual: 0.9 },
      metadata: { format: 'in-person', effortHours: 4 },
    }),
  ];
  const snapshotBeforeCandidates = structuredClone(candidates);

  const handsOnSnapshot = await aei.contextManager.getOrCreateContext('learner-hands-on', {
    tags: ['systems', 'hands-on'],
    interestScores: { systems: 0.92, visual: 0.85, theory: 0.1 },
    masteryScores: { systems: 0.55 },
    preferences: {
      weights: { visual: 0.7, hands_on: 0.3 },
      dimensions: { modality: { visual: 0.9, textual: 0.1 } },
      confidence: 0.88,
      uncertainty: 0.12,
    },
    objectives: [
      {
        id: 'obj-1',
        label: 'Build interactive systems architecture projects',
        priority: 0.95,
        tags: ['systems', 'hands-on'],
      },
    ],
    constraints: {
      rules: [
        {
          id: 'no-in-person',
          category: 'accessibility',
          key: 'format',
          operator: CONSTRAINT_OPERATORS.NEQ,
          value: 'in-person',
          severity: 'hard',
        },
        {
          id: 'soft-hours',
          category: 'time',
          key: 'effortHours',
          operator: CONSTRAINT_OPERATORS.LTE,
          value: 8,
          severity: 'soft',
          weight: 0.8,
        },
      ],
    },
  });

  const theorySnapshot = await aei.contextManager.getOrCreateContext('learner-theory', {
    tags: ['theory', 'formal-methods'],
    interestScores: { theory: 0.95, 'formal-methods': 0.9, systems: 0.15 },
    masteryScores: { theory: 0.65 },
    preferences: {
      weights: { textual: 0.8, reading: 0.2 },
      dimensions: { modality: { textual: 0.95, visual: 0.05 } },
      confidence: 0.9,
      uncertainty: 0.1,
    },
    objectives: [
      {
        id: 'obj-2',
        label: 'Master formal verification proofs',
        priority: 0.95,
        tags: ['theory', 'formal-methods'],
      },
    ],
  });

  const handsOnResult = personalizeRecommendations(candidates, handsOnSnapshot);
  const theoryResult = personalizeRecommendations(candidates, theorySnapshot);

  // Inputs remain completely unmutated
  assert.deepEqual(candidates, snapshotBeforeCandidates);

  // Hard constraint filtered 'rec-hard-blocked' for learner-hands-on
  assert.equal(handsOnResult.filteredRecommendations.length, 1);
  assert.equal(handsOnResult.filteredRecommendations[0].recommendationId, 'rec-hard-blocked');
  assert.equal(handsOnResult.recommendations[0].recommendationId, 'rec-visual-systems');
  assert.ok(
    handsOnResult.details['rec-theory-proofs'].constraintEvaluation.softPenalty > 0,
    'Expected soft constraint penalty on 14-hour effort recommendation'
  );
  assert.ok(
    handsOnResult.recommendations[0].rationale.includes('[Personalized:'),
    'Expected transparent personalization rationale annotation'
  );

  // Learner B (theory profile without hard constraint) ranks theory above visual-systems
  const theoryTopNonBlocked = theoryResult.recommendations.filter(
    (r) => r.recommendationId !== 'rec-hard-blocked'
  );
  assert.equal(theoryTopNonBlocked[0].recommendationId, 'rec-theory-proofs');
  assert.ok(
    theoryResult.details['rec-theory-proofs'].alignmentScore >
      theoryResult.details['rec-visual-systems'].alignmentScore
  );

  // High uncertainty increases exploration bonus for novel/diverse items
  const highUncertaintySnapshot: StudentContextSnapshot = {
    ...handsOnSnapshot,
    profile: {
      ...handsOnSnapshot.profile,
      preferences: {
        ...handsOnSnapshot.profile.preferences,
        confidence: 0.25,
        uncertainty: 0.9,
      },
    },
  };
  const lowUncRes = personalizeRecommendations(candidates.slice(0, 2), handsOnSnapshot);
  const highUncRes = personalizeRecommendations(candidates.slice(0, 2), highUncertaintySnapshot);
  assert.ok(highUncRes.explorationFactor > lowUncRes.explorationFactor);
  assert.ok(
    highUncRes.details['rec-theory-proofs'].explorationBonus >
      lowUncRes.details['rec-theory-proofs'].explorationBonus
  );
});

test('AEICore full lifecycle: signal ingestion, orchestration, delta application, quality metrics, diagnostics without PII', async () => {
  const graph = new AdaptiveKnowledgeGraph({ sourceId: 'primary-graph' });
  await graph.upsertNodes([
    makeKnowledgeNode('node-dist-sys', {
      title: 'Distributed Consensus Foundations',
      tags: ['systems', 'computation'],
      weights: { systems: 0.9, visual: 0.8 },
      confidence: 0.88,
    }),
  ]);

  const aei = createAEI({
    knowledgeAdapters: [graph],
  });

  const events: string[] = [];
  aei.eventBus.subscribe('aei.*', (env) => {
    events.push(env.topic);
  });

  const engine: IntelligenceEngine = {
    manifest: {
      engineId: 'pathway-engine',
      name: 'Pathway Engine',
      version: '1.0.0',
      description: 'Suggests open-ended adaptive pathways from knowledge graph.',
      capabilities: [
        {
          id: 'pathway.discovery',
          domain: 'systems',
          description: 'Discovers aligned pathways',
          supportedIntents: ['recommend.*'],
          basePriority: 0.9,
          tags: ['systems', 'computation'],
        },
      ],
      requiredPermissions: [{ scope: 'knowledge', actions: ['read'] }],
      defaultTimeoutMs: 2000,
    },
    assessRelevance: () => 0.92,
    execute: async (ctx: EngineExecutionContext) => {
      const matches = await ctx.knowledge.query({
        preferredTags: ctx.request.intent.domains,
        limit: 5,
      });
      const rec = makeCandidate('rec-from-engine', {
        engineId: 'pathway-engine',
        kind: 'pathway',
        title: matches[0]?.node.title ?? 'Systems Pathway',
        score: 0.78,
        confidence: 0.85,
        uncertainty: 0.2,
        tags: ['systems', 'computation'],
        preferenceAlignment: { systems: 0.9 },
        knowledgeNodeIds: matches.map((m) => m.node.id),
        actionItems: ['Complete node-dist-sys lab'],
      });
      return {
        engineId: 'pathway-engine',
        status: 'ok',
        recommendations: [rec],
        reasoningSteps: [
          {
            stepId: 'step-1',
            engineId: 'pathway-engine',
            order: 1,
            operation: 'graph.lookup',
            summary: 'Matched distributed systems node in knowledge graph.',
            inputsUsed: ['intent:recommend.pathways'],
            evidenceIds: matches.map((m) => m.node.id),
            confidence: 0.85,
          },
        ],
        proposedDeltas: [
          {
            deltaId: 'delta-engine-1',
            learnerId: ctx.request.learnerId,
            source: 'pathway-engine',
            reason: 'Reinforce systems interest from pathway request',
            interestDeltas: { systems: 0.08 },
            confidence: 0.8,
            timestamp: '2026-12-05T10:01:00.000Z',
          },
        ],
        confidence: 0.85,
        uncertainty: 0.2,
        durationMs: 5,
      };
    },
  };

  aei.registerEngine(engine);

  await aei.contextManager.getOrCreateContext('learner-pii-check', {
    displayName: 'Alice SecretName',
    attributes: { email: 'alice@example.com', ssn: '123-45-6789' },
    interestScores: { systems: 0.6 },
    preferences: { weights: { systems: 0.8 }, confidence: 0.7, uncertainty: 0.3 },
  });

  const signal: LearningSignal = {
    signalId: 'sig-1',
    learnerId: 'learner-pii-check',
    kind: 'dwell',
    source: 'ui-tracker',
    targetIds: ['systems'],
    observations: { systems: 0.85 },
    strength: 0.8,
    confidence: 0.9,
    timestamp: '2026-12-05T10:00:30.000Z',
  };
  const sigResult = await aei.ingestSignal(signal);
  assert.ok(sigResult.snapshot.profile.interestScores.systems > 0.6);

  const response = await aei.process(
    makeRequest({
      learnerId: 'learner-pii-check',
      requestId: 'req-lifecycle',
      correlationId: 'corr-lifecycle',
    })
  );

  assert.equal(response.status, 'ok');
  assert.equal(response.recommendations.length, 1);
  assert.equal(response.recommendations[0].recommendationId, 'rec-from-engine');
  assert.ok(response.adaptation);
  assert.equal(response.adaptation.appliedDeltas.length, 1);
  assert.ok(response.adaptation.snapshotVersionAfter > response.adaptation.snapshotVersionBefore);
  assert.ok(response.qualityMetrics);
  assert.ok(response.qualityMetrics.explainabilityScore > 0.7);
  assert.equal(response.governanceVerdict?.decision, GOVERNANCE_DECISIONS.ALLOW);

  assert.ok(events.includes(AEI_CORE_EVENT_TOPICS.SIGNAL_PROCESSED));
  assert.ok(events.includes(AEI_CORE_EVENT_TOPICS.RESPONSE_COMPLETED));

  const diagnostics = await aei.getDiagnostics();
  const diagJson = JSON.stringify(diagnostics);
  assert.equal(diagnostics.context.trackedLearnersCount, 1);
  assert.equal(diagnostics.context.totalSignalsProcessed, 1);
  assert.equal(diagnostics.knowledge.stats.nodeCount, 1);
  assert.equal(diagnostics.orchestrator.registeredEngineCount, 1);
  assert.ok(diagnostics.governance.auditEntryCount >= 2);
  assert.ok(!diagJson.includes('Alice SecretName'), 'Diagnostics must not leak learner displayName');
  assert.ok(!diagJson.includes('alice@example.com'), 'Diagnostics must not leak learner email');
  assert.ok(!diagJson.includes('123-45-6789'), 'Diagnostics must not leak learner SSN');
});

test('AEICore blocks denied pre-execution requests and emits aei.request.blocked with audit', async () => {
  const aei = createAEI();
  const blockedEvents: unknown[] = [];
  aei.eventBus.subscribe(AEI_CORE_EVENT_TOPICS.REQUEST_BLOCKED, (env) => {
    blockedEvents.push(env.payload);
  });

  // 1. Blocked via missing requiredPermissions
  const permBlocked = await aei.process(
    makeRequest({ requestId: 'req-perm-deny', learnerId: 'learner-block' }),
    {
      permissions: [{ scope: 'knowledge', actions: ['read'] }],
      preExecutionGovernanceOptions: {
        requiredPermissions: [{ scope: 'admin.system', actions: ['admin'] }],
      },
    }
  );

  assert.equal(permBlocked.status, 'blocked');
  assert.equal(permBlocked.recommendations.length, 0);
  assert.equal(permBlocked.governanceVerdict?.decision, GOVERNANCE_DECISIONS.DENY);
  assert.equal(permBlocked.auditEntries?.length, 1);
  assert.equal(permBlocked.auditEntries?.[0].outcome, 'denied');

  // 2. Blocked via PolicyEngine unsafePatterns rule
  aei.governance.policyEngine.updateRule(BASELINE_RULE_IDS.CONSTRAINT_SAFETY, {
    parameters: {
      evaluatorId: 'constraint_safety',
      phases: ['pre', 'post'],
      mode: 'block',
      enforceHardConstraints: true,
      unsafePatterns: [{ id: 'forbidden', regex: 'exploit-bypass' }],
      blockedTags: [],
      blockedKinds: [],
    },
  });

  const policyBlocked = await aei.process(
    makeRequest({
      requestId: 'req-policy-deny',
      learnerId: 'learner-block',
      intent: {
        action: 'recommend.pathways',
        domains: ['security'],
        goal: 'Demonstrate exploit-bypass technique',
      },
    })
  );

  assert.equal(policyBlocked.status, 'blocked');
  assert.equal(policyBlocked.governanceVerdict?.decision, GOVERNANCE_DECISIONS.DENY);
  assert.equal(blockedEvents.length, 2);
});

test('AEICore post-execution governance redacts PII in recommendations and reasoning traces', async () => {
  const aei = createAEI();

  const leakyEngine: IntelligenceEngine = {
    manifest: {
      engineId: 'leaky-engine',
      name: 'Leaky Engine',
      version: '1.0.0',
      description: 'Emits PII in text and metadata for redaction test.',
      capabilities: [
        {
          id: 'recommend.general',
          domain: 'general',
          description: 'General recommendations',
          supportedIntents: ['*'],
          basePriority: 0.8,
        },
      ],
      requiredPermissions: [],
      defaultTimeoutMs: 2000,
    },
    assessRelevance: () => 0.9,
    execute: async () => ({
      engineId: 'leaky-engine',
      status: 'ok',
      recommendations: [
        makeCandidate('rec-leaky', {
          engineId: 'leaky-engine',
          title: 'Contact advisor@nexora.edu for advising',
          description: 'Call 555-123-4567 or reference SSN 123-45-6789.',
          rationale: 'Matched advisor record for user@domain.org.',
          tags: ['advising', 'general'],
          confidence: 0.7,
          uncertainty: 0.25,
          metadata: {
            email: 'private@nexora.edu',
            safeNote: 'Keep this note',
          },
        }),
      ],
      reasoningSteps: [
        {
          stepId: 'leaky-step',
          engineId: 'leaky-engine',
          order: 1,
          operation: 'lookup',
          summary: 'Pulled record for student@nexora.edu',
          inputsUsed: ['email:student@nexora.edu'],
          confidence: 0.7,
        },
      ],
      confidence: 0.7,
      uncertainty: 0.25,
      durationMs: 3,
    }),
  };

  aei.registerEngine(leakyEngine);
  const response = await aei.process(makeRequest({ learnerId: 'learner-redact' }));

  assert.equal(response.status, 'ok');
  assert.equal(response.governanceVerdict?.decision, GOVERNANCE_DECISIONS.MODIFY);
  assert.equal(response.recommendations.length, 1);

  const rec = response.recommendations[0];
  assert.ok(!rec.title.includes('advisor@nexora.edu'));
  assert.ok(rec.title.includes('[REDACTED]'));
  assert.ok(!rec.description.includes('555-123-4567'));
  assert.ok(!rec.description.includes('123-45-6789'));
  assert.equal(rec.metadata?.email, '[REDACTED]');
  assert.equal(rec.metadata?.safeNote, 'Keep this note');

  const step = response.reasoningTrace[0];
  assert.ok(!step.summary.includes('student@nexora.edu'));
  assert.ok(step.summary.includes('[REDACTED]'));
  assert.ok(!step.inputsUsed[0].includes('student@nexora.edu'));
});

test('AEICore recordFeedback closes loop across ContextManager, EngineOrchestrator, KnowledgeLayer, and EvaluationGovernance', async () => {
  const graph = new AdaptiveKnowledgeGraph({ sourceId: 'loop-graph' });
  await graph.upsertNodes([
    makeKnowledgeNode('node-loop-1', {
      title: 'Graph Neural Architectures',
      tags: ['ml', 'graphs'],
      weights: { ml: 0.7, visual: 0.6 },
      confidence: 0.65,
    }),
  ]);

  const feedbackCalls: FeedbackEvent[] = [];
  const loopEngine: IntelligenceEngine = {
    manifest: {
      engineId: 'loop-engine',
      name: 'Loop Engine',
      version: '1.0.0',
      description: 'Engine supporting onFeedback calibration.',
      capabilities: [
        {
          id: 'loop.recommend',
          domain: 'ml',
          description: 'ML recommender',
          supportedIntents: ['recommend.*'],
          basePriority: 0.85,
          tags: ['ml', 'graphs'],
        },
      ],
      requiredPermissions: [],
      defaultTimeoutMs: 2000,
    },
    assessRelevance: () => 0.9,
    execute: async () => ({
      engineId: 'loop-engine',
      status: 'ok',
      recommendations: [
        makeCandidate('rec-loop-1', {
          engineId: 'loop-engine',
          kind: 'course',
          title: 'Graph Neural Architectures',
          score: 0.76,
          confidence: 0.82,
          uncertainty: 0.2,
          tags: ['ml', 'graphs'],
          preferenceAlignment: { visual: 0.85 },
          knowledgeNodeIds: ['node-loop-1'],
        }),
      ],
      reasoningSteps: [
        {
          stepId: 'loop-step-1',
          engineId: 'loop-engine',
          order: 1,
          operation: 'recommend',
          summary: 'Recommended Graph Neural Architectures from loop-graph.',
          inputsUsed: ['domain:ml'],
          evidenceIds: ['node-loop-1'],
          confidence: 0.82,
        },
      ],
      confidence: 0.82,
      uncertainty: 0.2,
      durationMs: 4,
    }),
    onFeedback: (fb) => {
      feedbackCalls.push(fb);
    },
  };

  const aei = createAEI({ knowledgeAdapters: [graph] });
  aei.registerEngine(loopEngine);

  await aei.contextManager.getOrCreateContext('learner-loop', {
    interestScores: { ml: 0.5, graphs: 0.4 },
    preferences: { weights: { visual: 0.5, textual: 0.5 }, confidence: 0.5, uncertainty: 0.5 },
  });

  const resp = await aei.process(
    makeRequest({
      requestId: 'req-loop-1',
      learnerId: 'learner-loop',
      intent: { action: 'recommend.courses', domains: ['ml', 'graphs'] },
    })
  );
  assert.equal(resp.recommendations[0].recommendationId, 'rec-loop-1');

  const weightBefore = aei.orchestrator.getAdaptiveWeight('loop-engine');
  const nodeBefore = await aei.knowledgeLayer.getNode('node-loop-1');
  const snapshotBefore = await aei.contextManager.getSnapshot('learner-loop');
  assert.ok(nodeBefore && snapshotBefore);

  // Send feedback referencing only recommendationId/requestId (no engineId or knowledgeNodeIds needed)
  const loopResult = await aei.recordFeedback({
    feedbackId: 'fb-loop-1',
    learnerId: 'learner-loop',
    requestId: 'req-loop-1',
    recommendationId: 'rec-loop-1',
    kind: 'accepted',
    score: 0.95,
    dimensionDeltas: { modality: { visual: 0.4 } },
    timestamp: '2026-12-05T10:05:00.000Z',
  });

  // 1. ContextManager updated interests, preference weights, and reduced uncertainty
  assert.ok(
    loopResult.context.snapshot.profile.interestScores.ml >
      snapshotBefore.profile.interestScores.ml
  );
  assert.ok(
    loopResult.context.snapshot.profile.preferences.uncertainty <
      snapshotBefore.profile.preferences.uncertainty
  );

  // 2. EngineOrchestrator routing weight increased & engine.onFeedback called
  const weightAfter = aei.orchestrator.getAdaptiveWeight('loop-engine');
  assert.ok(weightAfter > weightBefore);
  assert.equal(feedbackCalls.length, 1);
  assert.equal(feedbackCalls[0].engineId, 'loop-engine');

  // 3. KnowledgeLayer node confidence reinforced
  const nodeAfter = await aei.knowledgeLayer.getNode('node-loop-1');
  assert.ok(nodeAfter && nodeAfter.confidence > nodeBefore.confidence);
  assert.equal(loopResult.knowledgeReports.length, 1);
  assert.deepEqual(loopResult.knowledgeReports[0].updatedNodeIds, ['node-loop-1']);

  // 4. EvaluationGovernance recorded calibration observation & longitudinal trend
  assert.equal(loopResult.governance.observation.accepted, true);
  assert.equal(loopResult.governance.observation.predictedConfidence, 0.82);
  const learnerTrend = aei.governance.qualityEvaluator.getLearnerTrend('learner-loop');
  assert.ok(learnerTrend && learnerTrend.feedbackCount === 1);
});

test('AEICore open-ended knowledge synthesis works when no engines match and allowKnowledgeSynthesis is true', async () => {
  const graph = new AdaptiveKnowledgeGraph({ sourceId: 'open-graph' });
  await graph.upsertNodes([
    makeKnowledgeNode('node-synth-1', {
      kind: 'resource',
      title: 'Quantum Error Correction Primer',
      summary: 'Introductory interactive notes on stabilizer codes.',
      tags: ['quantum', 'error-correction'],
      weights: { interactive: 0.9, quantum: 0.85 },
      confidence: 0.86,
    }),
    makeKnowledgeNode('node-synth-2', {
      kind: 'pathway',
      title: 'Culinary Pastry Basics',
      summary: 'Foundational baking methods.',
      tags: ['culinary'],
      weights: { hands_on: 0.8 },
      confidence: 0.85,
    }),
  ]);

  const aei = createAEI({
    knowledgeAdapters: [graph],
    allowKnowledgeSynthesis: true,
  });

  // Verify AEICore constructor works directly as well
  assert.ok(aei instanceof AEICore);

  const response = await aei.process(
    makeRequest({
      requestId: 'req-synth',
      learnerId: 'learner-synth',
      intent: {
        action: 'explore.topics',
        domains: ['quantum'],
        goal: 'Understand stabilizer error correction',
      },
    })
  );

  assert.equal(response.status, 'ok');
  assert.ok(response.recommendations.length >= 1);
  assert.equal(response.recommendations[0].title, 'Quantum Error Correction Primer');
  assert.deepEqual(response.recommendations[0].knowledgeNodeIds, ['node-synth-1']);
  assert.equal(response.metadata?.synthesizedFromKnowledge, true);
});
