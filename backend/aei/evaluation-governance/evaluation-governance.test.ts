import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { AEIEventBus } from '../intelligence-interface/index.ts';
import type {
  AdaptationReport,
  AdaptiveRecommendation,
  AEIMessageEnvelope,
  AEIRequest,
  EngineManifest,
  FeedbackEvent,
  KnowledgeGraphStats,
  KnowledgeMatch,
  KnowledgeNeighbor,
  KnowledgeNode,
  KnowledgeQuery,
  KnowledgeSourceAdapter,
  PermissionScope,
  ReasoningStep,
  StudentContextSnapshot,
} from '../intelligence-interface/index.ts';
import {
  AuditTrail,
  BASELINE_RULE_IDS,
  EvaluationGovernance,
  GOVERNANCE_EVENT_TOPICS,
  PermissionGate,
  PolicyEngine,
  QualityEvaluator,
} from './index.ts';

function makeSnapshot(
  overrides: Partial<StudentContextSnapshot> = {}
): StudentContextSnapshot {
  const now = '2026-12-05T10:00:00.000Z';
  return {
    snapshotId: 'snap-1',
    learnerId: 'learner-1',
    version: 2,
    profile: {
      learnerId: 'learner-1',
      displayName: 'Maya',
      tags: ['stem', 'ai'],
      masteryScores: { algebra: 0.75, python: 0.8 },
      interestScores: { machine_learning: 0.9, data_science: 0.85 },
      preferences: {
        weights: { interactive: 0.6, visual: 0.4 },
        confidence: 0.8,
        uncertainty: 0.2,
        updatedAt: now,
      },
      objectives: [{ id: 'obj-1', label: 'Master ML Foundations', priority: 0.9 }],
      attributes: {
        age: 16,
        guardianApproved: true,
        consents: { analytics: true, personalization: true },
        role: 'student',
      },
      createdAt: now,
      updatedAt: now,
    },
    constraints: {
      rules: [],
      updatedAt: now,
    },
    recentSignals: [],
    recentFeedback: [],
    sessionState: { environment: 'production' },
    confidence: 0.85,
    capturedAt: now,
    ...overrides,
  };
}

function makeRequest(overrides: Partial<AEIRequest> = {}): AEIRequest {
  return {
    requestId: 'req-1',
    correlationId: 'corr-1',
    learnerId: 'learner-1',
    intent: {
      action: 'recommend.pathways',
      domains: ['machine_learning', 'data_science'],
      goal: 'Find adaptive study modules',
    },
    payload: { topic: 'gradient descent' },
    timestamp: '2026-12-05T10:01:00.000Z',
    ...overrides,
  };
}

function makeRecommendation(
  overrides: Partial<AdaptiveRecommendation> = {}
): AdaptiveRecommendation {
  return {
    recommendationId: 'rec-1',
    engineId: 'pathway-engine',
    kind: 'course_module',
    title: 'Interactive Gradient Descent Lab',
    description: 'Visual walkthrough of optimization and backpropagation.',
    score: 0.88,
    confidence: 0.85,
    uncertainty: 0.15,
    tags: ['machine_learning', 'interactive'],
    preferenceAlignment: { interactive: 0.9, visual: 0.8 },
    knowledgeNodeIds: ['kn-1'],
    actionItems: ['Complete visual lab step 1'],
    rationale: 'Aligns strongly with learner preference for interactive ML content.',
    metadata: { difficultyLevel: 2, durationMinutes: 30 },
    ...overrides,
  };
}

function makeReasoningStep(overrides: Partial<ReasoningStep> = {}): ReasoningStep {
  return {
    stepId: 'step-1',
    engineId: 'pathway-engine',
    order: 1,
    operation: 'rank_candidates',
    summary: 'Ranked candidate modules against learner preferences and mastery.',
    inputsUsed: ['profile.preferences', 'knowledge:kn-1'],
    evidenceIds: ['kn-1'],
    weightContributions: { interactive: 0.6, mastery: 0.4 },
    confidence: 0.86,
    durationMs: 12,
    ...overrides,
  };
}

function makeManifest(
  engineId: string,
  requiredPermissions: readonly PermissionScope[]
): EngineManifest {
  return {
    engineId,
    name: `Engine ${engineId}`,
    version: '1.0.0',
    description: 'Test intelligence engine',
    capabilities: [
      {
        id: 'pathway.discovery',
        domain: 'machine_learning',
        description: 'Discover learning pathways',
        supportedIntents: ['recommend.*'],
        basePriority: 0.8,
      },
    ],
    requiredPermissions,
    defaultTimeoutMs: 1000,
  };
}

function makeKnowledgeAdapter(nodes: readonly KnowledgeNode[]): KnowledgeSourceAdapter {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return {
    sourceId: 'mock-kg',
    name: 'Mock Knowledge Graph',
    priority: 1,
    async query(_q: KnowledgeQuery): Promise<readonly KnowledgeMatch[]> {
      return [];
    },
    async getNode(nodeId: string): Promise<KnowledgeNode | null> {
      return byId.get(nodeId) ?? null;
    },
    async getNeighbors(): Promise<readonly KnowledgeNeighbor[]> {
      return [];
    },
    async getStats(): Promise<KnowledgeGraphStats> {
      return {
        nodeCount: nodes.length,
        edgeCount: 0,
        nodesByKind: {},
        edgesByRelation: {},
        sourceCount: 1,
        averageConfidence: 0.9,
        lastIndexedAt: '2026-12-05T10:00:00.000Z',
      };
    },
  };
}

describe('PermissionGate', () => {
  it('supports wildcard/hierarchical scopes, action checks, and admin override', () => {
    const gate = new PermissionGate();
    const granted: PermissionScope[] = [
      { scope: 'context.*', resource: 'learner-1', actions: ['read', 'write'] },
      { scope: 'knowledge:graph:*', actions: ['read'] },
      { scope: 'telemetry.*', actions: ['admin'] },
    ];

    assert.equal(
      gate.checkPermission({ scope: 'context.profile', resource: 'learner-1', actions: ['read'] }, granted)
        .allowed,
      true
    );
    assert.equal(
      gate.checkPermission({ scope: 'knowledge:graph:nodes', actions: ['read'] }, granted)
        .allowed,
      true
    );
    assert.equal(
      gate.checkPermission({ scope: 'telemetry.metrics', actions: ['emit', 'execute'] }, granted)
        .allowed,
      true
    );
    assert.equal(
      gate.checkPermission({ scope: 'context.profile', resource: 'learner-2', actions: ['read'] }, granted)
        .allowed,
      false
    );
    assert.equal(
      gate.checkPermission({ scope: 'context.profile', resource: 'learner-1', actions: ['execute'] }, granted)
        .allowed,
      false
    );
  });

  it('evaluates dynamic condition predicates (consent, age/guardian, custom) and filters manifests', () => {
    const gate = new PermissionGate();
    gate.registerConditionPredicate('cohortTier', (expected, _scope, ctx) => {
      return ctx.attributes?.cohortTier === expected;
    });

    const snapshotMinorNoGuardian = makeSnapshot({
      profile: {
        ...makeSnapshot().profile,
        attributes: {
          age: 14,
          guardianApproved: false,
          consents: { analytics: true, personalization: false },
        },
      },
    });

    const granted: PermissionScope[] = [
      {
        scope: 'context.*',
        actions: ['read'],
        conditions: { requireConsent: 'personalization' },
      },
      {
        scope: 'engine.advanced',
        actions: ['execute'],
        conditions: { minAgeOrGuardian: 18, cohortTier: 'beta' },
      },
    ];

    const manifestA = makeManifest('engine-a', [
      { scope: 'context.profile', actions: ['read'] },
    ]);
    const manifestB = makeManifest('engine-b', [
      { scope: 'engine.advanced', actions: ['execute'] },
    ]);
    const manifestC = makeManifest('engine-c', [
      { scope: 'billing.admin', actions: ['admin'] },
    ]);

    const deniedResult = gate.filterAuthorizedManifests(
      [manifestA, manifestB, manifestC],
      granted,
      { snapshot: snapshotMinorNoGuardian, attributes: { cohortTier: 'beta' } }
    );
    assert.equal(deniedResult.authorized.length, 0);
    assert.equal(deniedResult.denied.length, 3);
    assert.ok(deniedResult.denied[0].evaluation.failedConditions.length > 0);

    const snapshotWithConsentAndGuardian = makeSnapshot();
    const authorizedResult = gate.filterAuthorizedManifests(
      [manifestA, manifestB, manifestC],
      granted,
      { snapshot: snapshotWithConsentAndGuardian, attributes: { cohortTier: 'beta' } }
    );
    assert.deepEqual(
      authorizedResult.authorized.map((m) => m.engineId),
      ['engine-a', 'engine-b']
    );
    assert.deepEqual(
      authorizedResult.denied.map((d) => d.engineId),
      ['engine-c']
    );
  });
});

describe('PolicyEngine', () => {
  it('returns allow for clean, grounded, calibrated, and diverse recommendations', async () => {
    const engine = new PolicyEngine();
    const snapshot = makeSnapshot();
    const request = makeRequest();
    const recs = [
      makeRecommendation({
        recommendationId: 'rec-1',
        kind: 'course_module',
        tags: ['machine_learning', 'visual'],
      }),
      makeRecommendation({
        recommendationId: 'rec-2',
        kind: 'practice_lab',
        tags: ['data_science', 'python'],
      }),
    ];
    const knowledge = makeKnowledgeAdapter([
      {
        id: 'kn-1',
        kind: 'concept',
        title: 'Gradient Descent',
        tags: ['machine_learning'],
        weights: { machine_learning: 1 },
        confidence: 0.92,
        sourceId: 'mock-kg',
        attributes: {},
        updatedAt: '2026-12-05T10:00:00.000Z',
      },
    ]);

    const res = await engine.evaluatePostExecution(
      request,
      snapshot,
      recs,
      [makeReasoningStep()],
      knowledge
    );

    assert.equal(res.verdict.decision, 'allow');
    assert.equal(res.verdict.passed, true);
    assert.equal(res.verdict.findings.length, 0);
    assert.equal(res.verdict.complianceScore, 1);
    assert.equal(res.modified, false);
  });

  it('returns modify and redacts PII from recommendations, metadata, and reasoning traces', async () => {
    const engine = new PolicyEngine();
    const snapshot = makeSnapshot();
    const request = makeRequest();
    const recs = [
      makeRecommendation({
        recommendationId: 'rec-pii',
        title: 'Tutoring Session with mentor@nexora.edu',
        description: 'Call 555-234-5678 or submit SSN 123-45-6789 before joining.',
        tags: ['machine_learning', 'tutoring'],
        metadata: { email: 'student@example.com', difficultyLevel: 2 },
      }),
      makeRecommendation({
        recommendationId: 'rec-clean',
        kind: 'practice_quiz',
        tags: ['data_science', 'assessment'],
      }),
    ];
    const trace = [
      makeReasoningStep({
        summary: 'Matched mentor contact mentor@nexora.edu for learner.',
      }),
    ];

    const res = await engine.evaluatePostExecution(request, snapshot, recs, trace);

    assert.equal(res.verdict.decision, 'modify');
    assert.equal(res.verdict.passed, true);
    assert.equal(res.modified, true);
    assert.ok(!res.recommendations[0].title.includes('mentor@nexora.edu'));
    assert.ok(!res.recommendations[0].description.includes('555-234-5678'));
    assert.ok(!res.recommendations[0].description.includes('123-45-6789'));
    assert.equal(res.recommendations[0].metadata?.email, '[REDACTED]');
    assert.ok(!res.trace[0].summary.includes('mentor@nexora.edu'));
    assert.ok(res.verdict.findings.some((f) => f.ruleId === BASELINE_RULE_IDS.PII_LEAKAGE));
  });

  it('returns warn on diversity collapse and supports runtime rule updates/additions without code edits', async () => {
    const engine = new PolicyEngine();
    const snapshot = makeSnapshot();
    const request = makeRequest();

    // Two identical-tag, identical-kind recommendations -> low diversity -> warn
    const narrowRecs = [
      makeRecommendation({
        recommendationId: 'rec-a',
        kind: 'video',
        tags: ['ml'],
        confidence: 0.7,
      }),
      makeRecommendation({
        recommendationId: 'rec-b',
        kind: 'video',
        tags: ['ml'],
        confidence: 0.7,
      }),
    ];

    const warnRes = await engine.evaluatePostExecution(
      request,
      snapshot,
      narrowRecs,
      [makeReasoningStep()]
    );
    assert.equal(warnRes.verdict.decision, 'warn');
    assert.equal(warnRes.verdict.passed, true);
    assert.ok(
      warnRes.verdict.findings.some((f) => f.ruleId === BASELINE_RULE_IDS.DIVERSITY_CHECK)
    );

    // Mutate rule at runtime: disable diversity check, register a custom evaluator & rule
    engine.updateRule(BASELINE_RULE_IDS.DIVERSITY_CHECK, { enabled: false });
    engine.registerEvaluator('min_score_gate', (rule, ctx) => {
      const minScore = Number(rule.parameters.minScore ?? 0.5);
      const low = ctx.recommendations.filter((r) => r.score < minScore);
      if (low.length === 0) return {};
      return {
        findings: low.map((r) => ({
          findingId: `low-${r.recommendationId}`,
          ruleId: rule.ruleId,
          severity: rule.severity,
          targetId: r.recommendationId,
          message: `Score ${r.score} below dynamic threshold ${minScore}.`,
        })),
      };
    });
    engine.registerRule(
      {
        ruleId: 'runtime-min-score',
        name: 'Dynamic Minimum Score Gate',
        category: 'quality',
        description: 'Blocks recommendations below dynamic threshold.',
        severity: 'blocking',
        enabled: true,
        parameters: { phases: ['post'], minScore: 0.9 },
      },
      'min_score_gate'
    );

    const denyRes = await engine.evaluatePostExecution(
      request,
      snapshot,
      narrowRecs,
      [makeReasoningStep()]
    );
    assert.equal(denyRes.verdict.decision, 'deny');
    assert.equal(denyRes.verdict.passed, false);
    assert.ok(denyRes.verdict.findings.some((f) => f.ruleId === 'runtime-min-score'));

    // Lower threshold at runtime -> passes with allow
    engine.updateRule('runtime-min-score', { parameters: { minScore: 0.5 } });
    const allowRes = await engine.evaluatePostExecution(
      request,
      snapshot,
      narrowRecs,
      [makeReasoningStep()]
    );
    assert.equal(allowRes.verdict.decision, 'allow');
  });

  it('detects hard constraint violations, dynamic unsafe patterns, and knowledge grounding failures', async () => {
    const engine = new PolicyEngine();
    engine.updateRule(BASELINE_RULE_IDS.CONSTRAINT_SAFETY, {
      parameters: {
        unsafePatterns: [{ id: 'forbidden_topic', regex: '\\bunauthorized-cheat\\b', flags: 'i' }],
        blockedTags: ['nsfw'],
      },
    });
    engine.updateRule(BASELINE_RULE_IDS.KNOWLEDGE_GROUNDING, {
      severity: 'blocking',
      parameters: {
        strictGrounding: true,
        requireKnowledgeNodeIds: true,
        verifyNodesExist: true,
        minNodeConfidence: 0.6,
        mode: 'block',
      },
    });

    const snapshot = makeSnapshot({
      constraints: {
        rules: [
          {
            id: 'max-duration',
            category: 'time',
            key: 'durationMinutes',
            operator: 'lte',
            value: 25,
            severity: 'hard',
          },
          {
            id: 'no-excluded-tags',
            category: 'accessibility',
            key: 'tags',
            operator: 'not_in',
            value: ['audio_only'],
            severity: 'hard',
          },
        ],
        updatedAt: '2026-12-05T10:00:00.000Z',
      },
    });

    const knowledge = makeKnowledgeAdapter([
      {
        id: 'kn-low',
        kind: 'concept',
        title: 'Low Confidence Node',
        tags: ['ml'],
        weights: {},
        confidence: 0.2,
        sourceId: 'mock-kg',
        attributes: {},
        updatedAt: '2026-12-05T10:00:00.000Z',
      },
    ]);

    const recs = [
      makeRecommendation({
        recommendationId: 'rec-violating',
        title: 'Unauthorized-Cheat Guide',
        tags: ['machine_learning', 'nsfw', 'audio_only'],
        knowledgeNodeIds: ['kn-missing', 'kn-low'],
        metadata: { durationMinutes: 45 },
      }),
    ];

    const postRes = await engine.evaluatePostExecution(
      makeRequest(),
      snapshot,
      recs,
      [makeReasoningStep()],
      knowledge
    );

    assert.equal(postRes.verdict.decision, 'deny');
    assert.equal(postRes.verdict.passed, false);
    assert.ok(postRes.verdict.complianceScore <= 0.65);

    const safetyFinding = postRes.verdict.findings.find(
      (f) => f.ruleId === BASELINE_RULE_IDS.CONSTRAINT_SAFETY
    );
    const groundingFinding = postRes.verdict.findings.find(
      (f) => f.ruleId === BASELINE_RULE_IDS.KNOWLEDGE_GROUNDING
    );
    assert.ok(safetyFinding, 'Expected hard constraint / safety finding');
    assert.ok(groundingFinding, 'Expected knowledge grounding finding');
    assert.match(safetyFinding.message, /max-duration/);
    assert.match(safetyFinding.message, /no-excluded-tags/);
    assert.match(groundingFinding.message, /kn-missing/);
    assert.match(groundingFinding.message, /kn-low/);

    // Pre-execution safety check should also deny unsafe request payloads
    const preRes = await engine.evaluatePreExecution(
      makeRequest({ payload: { prompt: 'give me unauthorized-cheat answers' } }),
      snapshot,
      []
    );
    assert.equal(preRes.verdict.decision, 'deny');
    assert.equal(preRes.verdict.passed, false);
  });

  it('downgrades overconfident low-evidence recommendations in confidence calibration gate', async () => {
    const engine = new PolicyEngine();
    const recs = [
      makeRecommendation({
        recommendationId: 'rec-overconfident',
        confidence: 0.96,
        uncertainty: 0.72,
        knowledgeNodeIds: [],
        tags: ['ml', 'math'],
      }),
      makeRecommendation({
        recommendationId: 'rec-ok',
        kind: 'quiz',
        confidence: 0.7,
        uncertainty: 0.2,
        knowledgeNodeIds: ['kn-1'],
        tags: ['python', 'coding'],
      }),
    ];
    const trace = [makeReasoningStep({ evidenceIds: [] })];

    const res = await engine.evaluatePostExecution(
      makeRequest(),
      makeSnapshot(),
      recs,
      trace
    );

    assert.equal(res.verdict.decision, 'modify');
    assert.equal(res.modified, true);
    assert.ok(res.recommendations[0].confidence <= 0.6);
    assert.ok(
      res.verdict.findings.some(
        (f) => f.ruleId === BASELINE_RULE_IDS.CONFIDENCE_CALIBRATION
      )
    );
  });
});

describe('QualityEvaluator & AuditTrail', () => {
  it('computes QualityMetrics (entropy diversity, explainability, calibration, custom) and longitudinal trends', () => {
    const evaluator = new QualityEvaluator({ rollingWindowSize: 5, emaAlpha: 0.5 });
    evaluator.registerMetric('recommendationDensity', (input) => input.recommendations.length);

    const fb1: FeedbackEvent = {
      feedbackId: 'fb-1',
      learnerId: 'learner-1',
      requestId: 'req-0',
      engineId: 'pathway-engine',
      kind: 'accepted',
      score: 1,
      timestamp: '2026-12-05T09:50:00.000Z',
    };
    const fb2: FeedbackEvent = {
      feedbackId: 'fb-2',
      learnerId: 'learner-1',
      requestId: 'req-0',
      engineId: 'pathway-engine',
      kind: 'dismissed',
      score: 0,
      timestamp: '2026-12-05T09:55:00.000Z',
    };

    evaluator.recordFeedback(fb1, 0.9);
    evaluator.recordFeedback(fb2, 0.2);

    const diverseRecs = [
      makeRecommendation({
        recommendationId: 'rec-1',
        engineId: 'pathway-engine',
        kind: 'course',
        tags: ['machine_learning', 'visual'],
      }),
      makeRecommendation({
        recommendationId: 'rec-2',
        engineId: 'practice-engine',
        kind: 'exercise',
        tags: ['data_science', 'python'],
      }),
    ];

    const collapsedRecs = [
      makeRecommendation({
        recommendationId: 'rec-c1',
        engineId: 'pathway-engine',
        kind: 'course',
        tags: ['machine_learning'],
      }),
      makeRecommendation({
        recommendationId: 'rec-c2',
        engineId: 'pathway-engine',
        kind: 'course',
        tags: ['machine_learning'],
      }),
    ];

    const adaptation: AdaptationReport = {
      learnerId: 'learner-1',
      snapshotVersionBefore: 1,
      snapshotVersionAfter: 2,
      appliedDeltas: [
        {
          deltaId: 'd-1',
          learnerId: 'learner-1',
          source: 'context-manager',
          reason: 'feedback',
          confidence: 0.9,
          timestamp: '2026-12-05T10:00:00.000Z',
        },
      ],
      weightShifts: { modality: { interactive: 0.15 } },
      uncertaintyDelta: -0.1,
      notes: ['Reduced uncertainty'],
    };

    const diverseMetrics = evaluator.evaluate({
      request: makeRequest(),
      snapshot: makeSnapshot(),
      recommendations: diverseRecs,
      reasoningTrace: [
        makeReasoningStep({ engineId: 'pathway-engine' }),
        makeReasoningStep({ stepId: 'step-2', engineId: 'practice-engine' }),
      ],
      latencyMs: 42,
      adaptation,
      feedbackHistory: [fb1, fb2],
    });

    const collapsedMetrics = evaluator.evaluate({
      request: makeRequest({ requestId: 'req-2' }),
      snapshot: makeSnapshot(),
      recommendations: collapsedRecs,
      reasoningTrace: [makeReasoningStep()],
      latencyMs: 25,
      recordTrend: false,
    });

    assert.ok(diverseMetrics.diversityScore > 0.85);
    assert.equal(collapsedMetrics.diversityScore, 0);
    assert.ok(diverseMetrics.explainabilityScore > 0.9);
    assert.ok(diverseMetrics.calibrationScore > 0.7);
    assert.ok(diverseMetrics.adaptationGain > 0);
    assert.equal(diverseMetrics.acceptanceRate, 0.5);
    assert.equal(diverseMetrics.latencyMs, 42);
    assert.equal(diverseMetrics.customMetrics?.recommendationDensity, 2);

    const learnerTrend = evaluator.getLearnerTrend('learner-1');
    const engineTrend = evaluator.getEngineTrend('pathway-engine');
    assert.ok(learnerTrend);
    assert.ok(engineTrend);
    assert.equal(learnerTrend.sampleCount, 1);
    assert.equal(learnerTrend.feedbackCount, 2);
    assert.ok(learnerTrend.meanBrierError !== undefined && learnerTrend.meanBrierError < 0.2);
  });

  it('records immutable frozen AuditLogEntry records with bounded retention and query filters', () => {
    const audit = new AuditTrail({ maxEntries: 3 });

    const e1 = audit.record({
      actorId: 'engine-1',
      actorKind: 'engine',
      action: 'engine.authorize',
      resource: 'engine-1',
      correlationId: 'corr-a',
      outcome: 'success',
      timestamp: '2026-12-05T10:00:00.000Z',
      details: { nested: { note: 'immutable' } },
    });

    assert.throws(() => {
      (e1 as unknown as { outcome: string }).outcome = 'denied';
    }, TypeError);

    audit.record({
      actorId: 'engine-2',
      actorKind: 'engine',
      action: 'engine.authorize',
      resource: 'engine-2',
      correlationId: 'corr-a',
      outcome: 'denied',
      timestamp: '2026-12-05T10:01:00.000Z',
    });
    audit.record({
      actorId: 'governance',
      actorKind: 'governance',
      action: 'governance.post_execution',
      resource: 'recommend.pathways',
      correlationId: 'corr-b',
      outcome: 'success',
      timestamp: '2026-12-05T10:02:00.000Z',
    });
    audit.record({
      actorId: 'engine-2',
      actorKind: 'engine',
      action: 'governance.post_execution',
      resource: 'recommend.pathways',
      correlationId: 'corr-c',
      outcome: 'denied',
      timestamp: '2026-12-05T10:03:00.000Z',
    });

    // Retention bounded to 3 (e1 evicted)
    assert.equal(audit.count(), 3);
    assert.equal(audit.getById(e1.auditId), undefined);

    assert.equal(audit.query({ actorId: 'engine-2', outcome: 'denied' }).length, 2);
    assert.equal(audit.query({ correlationId: 'corr-b' }).length, 1);
    assert.equal(audit.query({ since: '2026-12-05T10:02:00.000Z' }).length, 2);
    assert.equal(audit.query({ outcome: 'denied', limit: 1 })[0].correlationId, 'corr-c');
  });
});

describe('EvaluationGovernance Coordinator', () => {
  it('coordinates permissions, pre/post gates, quality metrics, audit trail, and AEIEventBus events', async () => {
    const bus = new AEIEventBus();
    const events: AEIMessageEnvelope[] = [];
    bus.subscribe('governance.*', (env) => {
      events.push(env);
    });

    const governance = new EvaluationGovernance({ eventBus: bus });

    const granted: PermissionScope[] = [
      { scope: 'context.*', actions: ['read'] },
      { scope: 'knowledge.*', actions: ['read'] },
    ];
    const authorizedManifest = makeManifest('pathway-engine', [
      { scope: 'context.profile', actions: ['read'] },
    ]);
    const unauthorizedManifest = makeManifest('restricted-engine', [
      { scope: 'system.secrets', actions: ['admin'] },
    ]);

    const authPartition = await governance.filterAuthorizedEngines(
      [authorizedManifest, unauthorizedManifest],
      granted,
      { snapshot: makeSnapshot(), request: makeRequest() }
    );
    assert.deepEqual(
      authPartition.authorized.map((m) => m.engineId),
      ['pathway-engine']
    );
    assert.deepEqual(
      authPartition.denied.map((d) => d.engineId),
      ['restricted-engine']
    );

    // Pre-execution denied when requiredPermissions fail
    const preDenied = await governance.evaluatePreExecution(
      makeRequest(),
      makeSnapshot(),
      granted,
      { requiredPermissions: [{ scope: 'admin.panel', actions: ['admin'] }] }
    );
    assert.equal(preDenied.verdict.decision, 'deny');
    assert.equal(preDenied.verdict.passed, false);

    // Pre-execution passes when permissions satisfied
    const preOk = await governance.evaluatePreExecution(
      makeRequest(),
      makeSnapshot(),
      granted,
      { requiredPermissions: [{ scope: 'context.profile', actions: ['read'] }] }
    );
    assert.equal(preOk.verdict.decision, 'allow');

    // Post-execution computes qualityMetrics & emits verdict + audit
    const postOk = await governance.evaluatePostExecution({
      request: makeRequest(),
      snapshot: makeSnapshot(),
      recommendations: [
        makeRecommendation({ tags: ['machine_learning', 'visual'] }),
        makeRecommendation({
          recommendationId: 'rec-2',
          kind: 'lab',
          tags: ['data_science', 'python'],
        }),
      ],
      trace: [makeReasoningStep()],
      latencyMs: 35,
    });
    assert.equal(postOk.verdict.decision, 'allow');
    assert.ok(postOk.qualityMetrics);
    assert.equal(postOk.qualityMetrics.latencyMs, 35);

    const auditEntries = governance.queryAuditTrail({ correlationId: 'corr-1' });
    assert.ok(auditEntries.length >= 3);

    const topics = events.map((e) => e.topic);
    assert.ok(topics.includes(GOVERNANCE_EVENT_TOPICS.VERDICT));
    assert.ok(topics.includes(GOVERNANCE_EVENT_TOPICS.BLOCKED));
    assert.ok(topics.includes(GOVERNANCE_EVENT_TOPICS.AUDIT));
  });
});
