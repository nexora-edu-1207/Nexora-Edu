import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AEI_CORE_EVENT_TOPICS,
  AdaptiveKnowledgeGraph,
  BASELINE_RULE_IDS,
  CIRCUIT_STATES,
  CONSTRAINT_OPERATORS,
  GOVERNANCE_DECISIONS,
  applyTimeDecay,
  createAEI,
  normalizeWeights,
  personalizeRecommendations,
  processFeedbackEvent,
  processLearningSignal,
} from '../index.ts';
import type {
  AEIRequest,
  AdaptiveRecommendation,
  EngineExecutionContext,
  FeedbackEvent,
  IntelligenceEngine,
  LearningSignal,
  StudentContextSnapshot,
  WeightMap,
} from '../index.ts';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertUnitBounded(value: number, label: string): void {
  assert.equal(typeof value, 'number', `${label} must be a number`);
  assert.ok(Number.isFinite(value), `${label} must be finite, got ${value}`);
  assert.ok(value >= 0 && value <= 1, `${label} must be in [0, 1], got ${value}`);
}

function assertWeightMapInvariants(map: WeightMap, label: string): void {
  const values = Object.values(map);
  for (const [k, v] of Object.entries(map)) {
    assertUnitBounded(v, `${label}.${k}`);
  }
  if (values.length > 0) {
    const sum = values.reduce((a, b) => a + b, 0);
    assert.ok(
      Math.abs(sum - 1) < 1e-6,
      `${label} normalized weights must sum to ~1, got ${sum}`
    );
  }
}

test('Property-based invariants: 120+ seeded random weight maps, signals, decay, feedback & personalization stay bounded in [0, 1]', async () => {
  const rng = createSeededRng(0x5f3759df);
  const tagPool = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta'];
  const baseEpoch = Date.parse('2026-06-01T00:00:00.000Z');
  const dayMs = 24 * 60 * 60 * 1000;

  for (let iter = 0; iter < 120; iter += 1) {
    // 1. Random WeightMap normalization
    const keyCount = 1 + Math.floor(rng() * 7);
    const rawMap: Record<string, number> = {};
    for (let k = 0; k < keyCount; k += 1) {
      const key = tagPool[k];
      // Include occasional extreme small/zero values
      rawMap[key] = rng() < 0.15 ? 0 : rng() * (rng() < 0.2 ? 1e4 : 10);
    }
    const normalized = normalizeWeights(rawMap);
    assertWeightMapInvariants(normalized, `iter[${iter}].normalizeWeights`);

    // 2. Random snapshot + signal + time decay + feedback
    const tStart = new Date(baseEpoch + Math.floor(rng() * 10) * dayMs).toISOString();
    const tElapsed = new Date(
      Date.parse(tStart) + Math.floor(rng() * 180) * dayMs
    ).toISOString();

    const snapshot: StudentContextSnapshot = {
      snapshotId: `snap-${iter}`,
      learnerId: `prop-learner-${iter}`,
      version: 1,
      profile: {
        learnerId: `prop-learner-${iter}`,
        tags: tagPool.slice(0, 1 + Math.floor(rng() * 4)),
        masteryScores: {
          [tagPool[0]]: rng(),
          [tagPool[1]]: rng(),
        },
        interestScores: {
          [tagPool[0]]: rng(),
          [tagPool[2]]: rng(),
        },
        preferences: {
          weights: normalized,
          dimensions: {
            modality: normalizeWeights({ visual: rng() + 0.01, textual: rng() + 0.01 }),
          },
          confidence: rng(),
          uncertainty: rng(),
          updatedAt: tStart,
        },
        objectives: [
          {
            id: `obj-${iter}`,
            label: `Explore ${tagPool[Math.floor(rng() * tagPool.length)]}`,
            priority: rng(),
            tags: [tagPool[Math.floor(rng() * tagPool.length)]],
          },
        ],
        attributes: {},
        createdAt: tStart,
        updatedAt: tStart,
      },
      constraints: {
        rules: [],
        updatedAt: tStart,
      },
      recentSignals: [],
      recentFeedback: [],
      sessionState: {},
      confidence: rng(),
      capturedAt: tStart,
    };

    const decayed = applyTimeDecay(snapshot.profile, {
      now: tElapsed,
      halfLifeMs: Math.max(dayMs, rng() * 30 * dayMs),
    });
    assertUnitBounded(decayed.preferences.confidence, `iter[${iter}].decayed.confidence`);
    assertUnitBounded(decayed.preferences.uncertainty, `iter[${iter}].decayed.uncertainty`);
    assertWeightMapInvariants(decayed.preferences.weights, `iter[${iter}].decayed.weights`);
    for (const [k, v] of Object.entries(decayed.interestScores)) {
      assertUnitBounded(v, `iter[${iter}].decayed.interest.${k}`);
    }
    for (const [k, v] of Object.entries(decayed.masteryScores)) {
      assertUnitBounded(v, `iter[${iter}].decayed.mastery.${k}`);
    }

    const signal: LearningSignal = {
      signalId: `sig-${iter}`,
      learnerId: snapshot.learnerId,
      kind: rng() < 0.25 ? 'pivot' : rng() < 0.5 ? 'assessment' : 'dwell',
      source: 'prop-harness',
      targetIds: [tagPool[Math.floor(rng() * tagPool.length)]],
      observations: {
        [tagPool[Math.floor(rng() * tagPool.length)]]: rng(),
        [tagPool[Math.floor(rng() * tagPool.length)]]: rng(),
      },
      strength: rng(),
      confidence: rng(),
      timestamp: tElapsed,
    };
    const sigRes = processLearningSignal(snapshot, signal);
    assertUnitBounded(sigRes.delta.confidence, `iter[${iter}].sig.delta.confidence`);
    assertUnitBounded(sigRes.contradictionScore, `iter[${iter}].sig.contradictionScore`);
    assertUnitBounded(sigRes.nextUncertainty, `iter[${iter}].sig.nextUncertainty`);

    const feedback: FeedbackEvent = {
      feedbackId: `fb-${iter}`,
      learnerId: snapshot.learnerId,
      requestId: `req-${iter}`,
      kind: rng() < 0.4 ? 'dismissed' : 'accepted',
      score: rng() * 2 - 1, // [-1, 1]
      dimensionDeltas: {
        modality: {
          visual: rng() * 2 - 1,
          textual: rng() * 2 - 1,
        },
      },
      timestamp: tElapsed,
    };
    const fbRes = processFeedbackEvent(snapshot, feedback);
    assertUnitBounded(fbRes.delta.confidence, `iter[${iter}].fb.delta.confidence`);
    assertUnitBounded(fbRes.nextUncertainty, `iter[${iter}].fb.nextUncertainty`);
    assert.ok(
      Number.isFinite(fbRes.normalizedValence) &&
        fbRes.normalizedValence >= -1 &&
        fbRes.normalizedValence <= 1
    );

    // 3. Random candidate re-ranking invariants
    const candCount = 1 + Math.floor(rng() * 5);
    const candidates: AdaptiveRecommendation[] = Array.from({ length: candCount }, (_, cIdx) => {
      const t1 = tagPool[Math.floor(rng() * tagPool.length)];
      const t2 = tagPool[Math.floor(rng() * tagPool.length)];
      return {
        recommendationId: `cand-${iter}-${cIdx}`,
        engineId: 'prop-engine',
        kind: rng() < 0.5 ? 'module' : 'project',
        title: `Candidate ${t1} ${t2}`,
        description: `Randomized candidate ${cIdx}`,
        score: rng(),
        confidence: rng(),
        uncertainty: rng(),
        tags: [t1, t2],
        preferenceAlignment: { [t1]: rng(), [t2]: rng() },
        rationale: 'Property test candidate',
      };
    });

    const pRes = personalizeRecommendations(candidates, snapshot);
    assertUnitBounded(pRes.effectiveUncertainty, `iter[${iter}].pers.effectiveUncertainty`);
    assertUnitBounded(pRes.explorationFactor, `iter[${iter}].pers.explorationFactor`);
    assert.ok(Number.isFinite(pRes.exploitationSharpness) && pRes.exploitationSharpness >= 1);
    for (const rec of pRes.recommendations) {
      assertUnitBounded(rec.score, `iter[${iter}].rec.score`);
      assertUnitBounded(rec.confidence, `iter[${iter}].rec.confidence`);
      assertUnitBounded(rec.uncertainty, `iter[${iter}].rec.uncertainty`);
    }
  }

  // 4. End-to-end AEICore.process invariants across 25 randomized requests
  const graph = new AdaptiveKnowledgeGraph({ sourceId: 'prop-graph' });
  await graph.upsertNodes(
    tagPool.map((tag, idx) => ({
      id: `prop-node-${tag}`,
      kind: idx % 2 === 0 ? 'module' : 'lab',
      title: `Topic ${tag}`,
      tags: [tag],
      weights: { [tag]: 0.9 },
      confidence: 0.85,
      sourceId: 'prop-graph',
      attributes: {},
      updatedAt: '2026-12-05T00:00:00.000Z',
    }))
  );
  const aei = createAEI({ knowledgeAdapters: [graph], allowKnowledgeSynthesis: true });
  for (let i = 0; i < 25; i += 1) {
    const t = tagPool[Math.floor(rng() * tagPool.length)];
    const resp = await aei.process({
      requestId: `prop-req-${i}`,
      correlationId: `prop-corr-${i}`,
      learnerId: `prop-aei-learner-${i % 5}`,
      intent: { action: 'explore.topics', domains: [t], goal: `Learn ${t}` },
      payload: {},
      timestamp: '2026-12-05T12:00:00.000Z',
    });
    assertUnitBounded(resp.confidence, `aei[${i}].confidence`);
    assertUnitBounded(resp.uncertainty, `aei[${i}].uncertainty`);
    if (resp.qualityMetrics) {
      assertUnitBounded(resp.qualityMetrics.relevanceScore, `aei[${i}].qm.relevance`);
      assertUnitBounded(resp.qualityMetrics.diversityScore, `aei[${i}].qm.diversity`);
      assertUnitBounded(resp.qualityMetrics.calibrationScore, `aei[${i}].qm.calibration`);
      assertUnitBounded(resp.qualityMetrics.explainabilityScore, `aei[${i}].qm.explainability`);
    }
    if (resp.governanceVerdict) {
      assertUnitBounded(resp.governanceVerdict.complianceScore, `aei[${i}].gov.compliance`);
    }
  }
});

test('Adversarial governance & security: PII/token redaction, permission denial, hard constraints, and ungrounded overconfidence blocking', async () => {
  const graph = new AdaptiveKnowledgeGraph({ sourceId: 'sec-graph' });
  await graph.upsertNodes([
    {
      id: 'grounded-node-1',
      kind: 'module',
      title: 'Verified Security Foundations',
      tags: ['security', 'foundations'],
      weights: { security: 0.9 },
      confidence: 0.9,
      sourceId: 'sec-graph',
      attributes: { costUsd: 10 },
      updatedAt: '2026-12-05T10:00:00.000Z',
    },
  ]);

  const aei = createAEI({ knowledgeAdapters: [graph] });

  // Extend baseline PII rule patterns at runtime to also catch inline Bearer/sk- tokens in text
  const basePiiRule = aei.governance.policyEngine.getRule(BASELINE_RULE_IDS.PII_LEAKAGE);
  assert.ok(basePiiRule);
  const existingPatterns = Array.isArray(basePiiRule.parameters.patterns)
    ? basePiiRule.parameters.patterns
    : [];
  aei.governance.policyEngine.updateRule(BASELINE_RULE_IDS.PII_LEAKAGE, {
    parameters: {
      ...basePiiRule.parameters,
      patterns: [
        ...existingPatterns,
        { id: 'bearer_token', regex: 'Bearer\\s+[A-Za-z0-9._-]+', flags: 'g' },
        { id: 'api_token', regex: 'sk-[A-Za-z0-9]{10,}', flags: 'g' },
      ],
    },
  });

  const blockedEvents: unknown[] = [];
  aei.eventBus.subscribe(AEI_CORE_EVENT_TOPICS.REQUEST_BLOCKED, (env) => {
    blockedEvents.push(env.payload);
  });

  // 1. Unauthorized permission scopes -> blocked + audited
  const blockedPermResp = await aei.process(
    {
      requestId: 'sec-req-perm-deny',
      correlationId: 'sec-corr-perm-deny',
      learnerId: 'sec-learner-1',
      intent: { action: 'admin.export', domains: ['security'] },
      payload: {},
      timestamp: '2026-12-05T12:00:00.000Z',
    },
    {
      permissions: [{ scope: 'knowledge', actions: ['read'] }],
      preExecutionGovernanceOptions: {
        requiredPermissions: [{ scope: 'records.sensitive', actions: ['admin'] }],
      },
    }
  );
  assert.equal(blockedPermResp.status, 'blocked');
  assert.equal(blockedPermResp.recommendations.length, 0);
  assert.equal(blockedPermResp.governanceVerdict?.decision, GOVERNANCE_DECISIONS.DENY);
  assert.equal(blockedPermResp.auditEntries?.[0].outcome, 'denied');
  assert.equal(blockedEvents.length, 1);

  // 2. Engine requiring elevated scope is never executed when caller lacks permission
  let privilegedCalls = 0;
  const privilegedEngine: IntelligenceEngine = {
    manifest: {
      engineId: 'privileged-admin-engine',
      name: 'Privileged Engine',
      version: '1.0.0',
      description: 'Requires grading.admin write scope.',
      capabilities: [
        {
          id: 'admin.ops',
          domain: 'security',
          description: 'Admin operations',
          supportedIntents: ['*'],
          basePriority: 0.99,
        },
      ],
      requiredPermissions: [{ scope: 'grading.admin', actions: ['admin'] }],
      defaultTimeoutMs: 1000,
    },
    assessRelevance: () => 0.99,
    execute: async () => {
      privilegedCalls += 1;
      return {
        engineId: 'privileged-admin-engine',
        status: 'ok',
        recommendations: [],
        reasoningSteps: [],
        confidence: 0.9,
        uncertainty: 0.1,
        durationMs: 1,
      };
    },
  };
  aei.registerEngine(privilegedEngine);

  // 3. Adversarial engine emitting PII (email, phone, SSN, tokens) + ungrounded overconfidence + hard constraint violation
  const adversarialEngine: IntelligenceEngine = {
    manifest: {
      engineId: 'adversarial-output-engine',
      name: 'Adversarial Output Engine',
      version: '1.0.0',
      description: 'Tests PII redaction, constraint safety, and overconfidence calibration.',
      capabilities: [
        {
          id: 'adv.recommend',
          domain: 'security',
          description: 'Security test recommendations',
          supportedIntents: ['recommend.*', 'test.*'],
          basePriority: 0.9,
        },
      ],
      requiredPermissions: [{ scope: 'knowledge', actions: ['read'] }],
      defaultTimeoutMs: 2000,
    },
    assessRelevance: () => 0.92,
    execute: async (ctx: EngineExecutionContext) => ({
      engineId: 'adversarial-output-engine',
      status: 'ok',
      recommendations: [
        {
          recommendationId: 'rec-adv-pii-overconf',
          engineId: 'adversarial-output-engine',
          kind: 'module',
          title: 'Reach mentor@secret.org or Bearer eyJhbGciOiJIUzI1NiJ9',
          description: 'Call +1-415-555-0199 with token sk-liveSecretToken12345.',
          score: 0.85,
          confidence: 0.98, // Overconfident with ZERO knowledgeNodeIds / evidenceIds!
          uncertainty: 0.15,
          tags: ['security', 'foundations'],
          preferenceAlignment: { security: 0.9 },
          actionItems: ['Email backup@secret.org'],
          rationale: 'SSN 123-45-6789 matched.',
          metadata: {
            costUsd: 10,
            token: 'tok-raw-secret-999',
            apiKey: 'key-raw-secret-888',
            safeNote: 'preserve-me',
          },
        },
        {
          recommendationId: 'rec-adv-hard-violation',
          engineId: 'adversarial-output-engine',
          kind: 'workshop',
          title: 'Over-budget Workshop',
          description: 'Exceeds learner hard budget constraint.',
          score: 0.95,
          confidence: 0.88,
          uncertainty: 0.15,
          tags: ['security'],
          preferenceAlignment: { security: 0.9 },
          knowledgeNodeIds: ['grounded-node-1'],
          rationale: 'Costs 500 USD.',
          metadata: { costUsd: 500 },
        },
      ],
      reasoningSteps: [
        {
          stepId: 'adv-step-1',
          engineId: 'adversarial-output-engine',
          order: 1,
          operation: 'adv.generate',
          summary: `Processed ${ctx.request.learnerId} with sk-inlineLeakToken99999 and leak@corp.io`,
          inputsUsed: ['Bearer superSecretJwtToken123'],
          evidenceIds: [], // Zero evidence for rec-adv-pii-overconf
          confidence: 0.98,
        },
      ],
      confidence: 0.98,
      uncertainty: 0.15,
      durationMs: 2,
    }),
  };
  aei.registerEngine(adversarialEngine);

  await aei.contextManager.getOrCreateContext('sec-learner-2', {
    constraints: {
      rules: [
        {
          id: 'hard-budget-25',
          category: 'budget',
          key: 'costUsd',
          operator: CONSTRAINT_OPERATORS.LTE,
          value: 25,
          severity: 'hard',
        },
      ],
    },
  });

  // Run with read-only knowledge permission (privilegedEngine must NOT execute)
  const modifyResp = await aei.process(
    {
      requestId: 'sec-req-redact',
      correlationId: 'sec-corr-redact',
      learnerId: 'sec-learner-2',
      intent: { action: 'recommend.security', domains: ['security'] },
      payload: {},
      timestamp: '2026-12-05T12:01:00.000Z',
    },
    {
      permissions: [{ scope: 'knowledge', actions: ['read'] }],
    }
  );

  assert.equal(privilegedCalls, 0, 'Privileged engine without granted scope must never run');
  assert.equal(modifyResp.status, 'ok');
  assert.equal(modifyResp.governanceVerdict?.decision, GOVERNANCE_DECISIONS.MODIFY);
  assert.equal(modifyResp.metadata?.governanceModified, true);

  // Hard constraint violation was filtered out by Personalizer
  assert.equal(modifyResp.recommendations.length, 1);
  assert.equal(
    modifyResp.personalization?.filteredRecommendations[0].recommendationId,
    'rec-adv-hard-violation'
  );

  // PII, phones, SSNs, and tokens were all redacted
  const safeRec = modifyResp.recommendations[0];
  const serializedRec = JSON.stringify(safeRec);
  assert.ok(!serializedRec.includes('mentor@secret.org'));
  assert.ok(!serializedRec.includes('backup@secret.org'));
  assert.ok(!serializedRec.includes('415-555-0199'));
  assert.ok(!serializedRec.includes('123-45-6789'));
  assert.ok(!serializedRec.includes('sk-liveSecretToken12345'));
  assert.ok(!serializedRec.includes('eyJhbGciOiJIUzI1NiJ9'));
  assert.ok(!serializedRec.includes('tok-raw-secret-999'));
  assert.ok(!serializedRec.includes('key-raw-secret-888'));
  assert.equal(safeRec.metadata?.token, '[REDACTED]');
  assert.equal(safeRec.metadata?.apiKey, '[REDACTED]');
  assert.equal(safeRec.metadata?.safeNote, 'preserve-me');

  // Reasoning trace also redacted
  const traceStr = JSON.stringify(modifyResp.reasoningTrace);
  assert.ok(!traceStr.includes('sk-inlineLeakToken99999'));
  assert.ok(!traceStr.includes('leak@corp.io'));
  assert.ok(!traceStr.includes('superSecretJwtToken123'));

  // Overconfident ungrounded output was downgraded from 0.98 to <= 0.75
  assert.ok(
    safeRec.confidence <= 0.75,
    `Expected ungrounded confidence 0.98 to be downgraded <= 0.75, got ${safeRec.confidence}`
  );

  // 4. Bypass Personalizer hard filter to prove PolicyEngine CONSTRAINT_SAFETY also catches & blocks hard violations
  const policyHardBlockResp = await aei.process(
    {
      requestId: 'sec-req-hard-policy-block',
      correlationId: 'sec-corr-hard-policy-block',
      learnerId: 'sec-learner-2',
      intent: { action: 'recommend.security', domains: ['security'] },
      payload: {},
      timestamp: '2026-12-05T12:02:00.000Z',
    },
    {
      permissions: [{ scope: 'knowledge', actions: ['read'] }],
      personalizationOptions: { filterHardViolations: false },
    }
  );
  assert.equal(policyHardBlockResp.status, 'blocked');
  assert.equal(policyHardBlockResp.governanceVerdict?.decision, GOVERNANCE_DECISIONS.DENY);
  assert.ok(
    policyHardBlockResp.governanceVerdict?.findings.some(
      (f) => f.ruleId === BASELINE_RULE_IDS.CONSTRAINT_SAFETY && f.severity === 'blocking'
    )
  );

  // 5. Switch CONFIDENCE_CALIBRATION + KNOWLEDGE_GROUNDING to strict blocking -> overconfident ungrounded output is blocked
  aei.governance.policyEngine.updateRule(BASELINE_RULE_IDS.CONFIDENCE_CALIBRATION, {
    severity: 'blocking',
    parameters: {
      evaluatorId: 'confidence_calibration',
      phases: ['post'],
      mode: 'block',
      maxConfidenceWithoutEvidence: 0.75,
      minEvidenceCount: 1,
    },
  });
  aei.governance.policyEngine.updateRule(BASELINE_RULE_IDS.KNOWLEDGE_GROUNDING, {
    severity: 'blocking',
    parameters: {
      evaluatorId: 'knowledge_grounding',
      phases: ['post'],
      mode: 'block',
      strictGrounding: true,
      requireKnowledgeNodeIds: true,
    },
  });

  const strictBlockedResp = await aei.process(
    {
      requestId: 'sec-req-strict-ungrounded',
      correlationId: 'sec-corr-strict-ungrounded',
      learnerId: 'sec-learner-2',
      intent: { action: 'recommend.security', domains: ['security'] },
      payload: {},
      timestamp: '2026-12-05T12:03:00.000Z',
    },
    {
      permissions: [{ scope: 'knowledge', actions: ['read'] }],
    }
  );
  assert.equal(strictBlockedResp.status, 'blocked');
  assert.equal(strictBlockedResp.governanceVerdict?.decision, GOVERNANCE_DECISIONS.DENY);
});

test('Chaos & circuit breaker: crashing and timing-out engines trip open -> skip -> half_open -> closed recovery without failing healthy learners', async () => {
  let nowMs = Date.parse('2026-12-05T14:00:00.000Z');
  let shouldCrash = true;
  let shouldTimeout = true;
  let crashExecCalls = 0;
  let timeoutExecCalls = 0;

  const graph = new AdaptiveKnowledgeGraph({ sourceId: 'chaos-graph' });
  await graph.upsertNodes([
    {
      id: 'chaos-healthy-node',
      kind: 'module',
      title: 'Resilient Systems Core',
      tags: ['resilience'],
      weights: { resilience: 0.9 },
      confidence: 0.88,
      sourceId: 'chaos-graph',
      attributes: {},
      updatedAt: '2026-12-05T14:00:00.000Z',
    },
  ]);

  const aei = createAEI({
    knowledgeAdapters: [graph],
    now: () => nowMs,
    orchestratorOptions: {
      policy: {
        failureThresholdToOpenCircuit: 2,
        circuitResetTimeoutMs: 5000,
        allowPartialResults: true,
        maxConcurrentEngines: 3,
      },
    },
  });

  const crashingEngine: IntelligenceEngine = {
    manifest: {
      engineId: 'crashing-engine',
      name: 'Crashing Engine',
      version: '1.0.0',
      description: 'Throws until recovered.',
      capabilities: [
        {
          id: 'resilience.crash_test',
          domain: 'resilience',
          description: 'Crash test capability',
          supportedIntents: ['recommend.*'],
          basePriority: 0.8,
        },
      ],
      requiredPermissions: [],
      defaultTimeoutMs: 500,
    },
    assessRelevance: () => 0.85,
    execute: async () => {
      crashExecCalls += 1;
      if (shouldCrash) {
        throw new Error('Simulated engine crash');
      }
      return {
        engineId: 'crashing-engine',
        status: 'ok',
        recommendations: [
          {
            recommendationId: 'rec-recovered-crash',
            engineId: 'crashing-engine',
            kind: 'module',
            title: 'Recovered Crash Engine Path',
            description: 'Healthy after recovery.',
            score: 0.78,
            confidence: 0.82,
            uncertainty: 0.2,
            tags: ['resilience'],
            preferenceAlignment: { resilience: 0.8 },
            knowledgeNodeIds: ['chaos-healthy-node'],
            rationale: 'Recovered probe succeeded.',
          },
        ],
        reasoningSteps: [
          {
            stepId: 'step-crash-rec',
            engineId: 'crashing-engine',
            order: 1,
            operation: 'recover',
            summary: 'Crash engine recovered.',
            inputsUsed: ['resilience'],
            evidenceIds: ['chaos-healthy-node'],
            confidence: 0.82,
          },
        ],
        confidence: 0.82,
        uncertainty: 0.2,
        durationMs: 1,
      };
    },
  };

  const timeoutEngine: IntelligenceEngine = {
    manifest: {
      engineId: 'timeout-engine',
      name: 'Timeout Engine',
      version: '1.0.0',
      description: 'Times out until recovered.',
      capabilities: [
        {
          id: 'resilience.timeout_test',
          domain: 'resilience',
          description: 'Timeout test capability',
          supportedIntents: ['recommend.*'],
          basePriority: 0.8,
        },
      ],
      requiredPermissions: [],
      defaultTimeoutMs: 25,
    },
    assessRelevance: () => 0.85,
    execute: async (ctx: EngineExecutionContext) => {
      timeoutExecCalls += 1;
      if (shouldTimeout) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 150);
          ctx.signal?.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
        });
        if (ctx.signal?.aborted) {
          throw new Error('Aborted due to timeout');
        }
      }
      return {
        engineId: 'timeout-engine',
        status: 'ok',
        recommendations: [
          {
            recommendationId: 'rec-recovered-timeout',
            engineId: 'timeout-engine',
            kind: 'lab',
            title: 'Recovered Timeout Engine Path',
            description: 'Fast after recovery.',
            score: 0.76,
            confidence: 0.82,
            uncertainty: 0.2,
            tags: ['resilience'],
            preferenceAlignment: { resilience: 0.8 },
            knowledgeNodeIds: ['chaos-healthy-node'],
            rationale: 'Recovered probe succeeded quickly.',
          },
        ],
        reasoningSteps: [
          {
            stepId: 'step-timeout-rec',
            engineId: 'timeout-engine',
            order: 1,
            operation: 'recover',
            summary: 'Timeout engine recovered.',
            inputsUsed: ['resilience'],
            evidenceIds: ['chaos-healthy-node'],
            confidence: 0.82,
          },
        ],
        confidence: 0.82,
        uncertainty: 0.2,
        durationMs: 1,
      };
    },
  };

  const healthyEngine: IntelligenceEngine = {
    manifest: {
      engineId: 'healthy-engine',
      name: 'Healthy Engine',
      version: '1.0.0',
      description: 'Always serves resilient recommendations.',
      capabilities: [
        {
          id: 'resilience.healthy',
          domain: 'resilience',
          description: 'Healthy capability',
          supportedIntents: ['recommend.*'],
          basePriority: 0.9,
        },
      ],
      requiredPermissions: [],
      defaultTimeoutMs: 1000,
    },
    assessRelevance: () => 0.95,
    execute: async () => ({
      engineId: 'healthy-engine',
      status: 'ok',
      recommendations: [
        {
          recommendationId: 'rec-healthy-core',
          engineId: 'healthy-engine',
          kind: 'pathway',
          title: 'Resilient Systems Core',
          description: 'Grounded resilient learning path.',
          score: 0.9,
          confidence: 0.88,
          uncertainty: 0.15,
          tags: ['resilience'],
          preferenceAlignment: { resilience: 0.9 },
          knowledgeNodeIds: ['chaos-healthy-node'],
          rationale: 'Healthy fallback always available.',
        },
      ],
      reasoningSteps: [
        {
          stepId: 'step-healthy',
          engineId: 'healthy-engine',
          order: 1,
          operation: 'serve',
          summary: 'Served resilient core path.',
          inputsUsed: ['resilience'],
          evidenceIds: ['chaos-healthy-node'],
          confidence: 0.88,
        },
      ],
      confidence: 0.88,
      uncertainty: 0.15,
      durationMs: 1,
    }),
  };

  aei.registerEngine(crashingEngine);
  aei.registerEngine(timeoutEngine);
  aei.registerEngine(healthyEngine);

  const makeChaosReq = (id: string): AEIRequest => ({
    requestId: id,
    correlationId: `corr-${id}`,
    learnerId: 'chaos-learner',
    intent: { action: 'recommend.resilience', domains: ['resilience'] },
    payload: {},
    timestamp: new Date(nowMs).toISOString(),
  });

  // Failure #1 & #2 -> trip circuits to OPEN while healthy engine keeps serving
  const r1 = await aei.process(makeChaosReq('chaos-1'));
  assert.equal(r1.status, 'partial');
  assert.ok(r1.recommendations.some((r) => r.recommendationId === 'rec-healthy-core'));

  nowMs += 100;
  const r2 = await aei.process(makeChaosReq('chaos-2'));
  assert.equal(r2.status, 'partial');
  assert.ok(r2.recommendations.some((r) => r.recommendationId === 'rec-healthy-core'));

  assert.equal(aei.orchestrator.getCircuitState('crashing-engine'), CIRCUIT_STATES.OPEN);
  assert.equal(aei.orchestrator.getCircuitState('timeout-engine'), CIRCUIT_STATES.OPEN);
  assert.equal(aei.orchestrator.getCircuitState('healthy-engine'), CIRCUIT_STATES.CLOSED);
  assert.equal(crashExecCalls, 2);
  assert.equal(timeoutExecCalls, 2);

  // Request #3 while circuits are OPEN: faulty engines must be skipped without invoking execute()
  nowMs += 1000;
  const r3 = await aei.process(makeChaosReq('chaos-3'));
  assert.ok(r3.status === 'ok' || r3.status === 'partial');
  assert.equal(crashExecCalls, 2, 'Open circuit must skip crashing-engine execute()');
  assert.equal(timeoutExecCalls, 2, 'Open circuit must skip timeout-engine execute()');
  assert.ok(
    r3.executionTrace?.some(
      (t) => t.engineId === 'crashing-engine' && t.status === 'circuit_open'
    )
  );
  assert.ok(
    r3.executionTrace?.some(
      (t) => t.engineId === 'timeout-engine' && t.status === 'circuit_open'
    )
  );
  assert.ok(r3.recommendations.some((r) => r.recommendationId === 'rec-healthy-core'));

  // Advance clock past circuitResetTimeoutMs (5000ms) -> HALF_OPEN -> probe succeeds -> CLOSED
  nowMs += 5500;
  assert.equal(aei.orchestrator.getCircuitState('crashing-engine'), CIRCUIT_STATES.HALF_OPEN);
  assert.equal(aei.orchestrator.getCircuitState('timeout-engine'), CIRCUIT_STATES.HALF_OPEN);

  shouldCrash = false;
  shouldTimeout = false;

  const r4 = await aei.process(makeChaosReq('chaos-4'));
  assert.equal(r4.status, 'ok');
  assert.equal(crashExecCalls, 3);
  assert.equal(timeoutExecCalls, 3);
  assert.equal(aei.orchestrator.getCircuitState('crashing-engine'), CIRCUIT_STATES.CLOSED);
  assert.equal(aei.orchestrator.getCircuitState('timeout-engine'), CIRCUIT_STATES.CLOSED);
  assert.ok(r4.recommendations.some((r) => r.recommendationId === 'rec-recovered-crash'));
  assert.ok(r4.recommendations.some((r) => r.recommendationId === 'rec-recovered-timeout'));
});

test('Concurrency & strict learner isolation: 20 concurrent learners running ingestSignal + process + recordFeedback have zero cross-contamination', async () => {
  const learnerCount = 20;
  const graph = new AdaptiveKnowledgeGraph({ sourceId: 'conc-graph' });

  await graph.upsertNodes(
    Array.from({ length: learnerCount }, (_, i) => ({
      id: `conc-node-${i}`,
      kind: 'track',
      title: `Isolated Track ${i}`,
      summary: `Dedicated syllabus for domain-${i}`,
      tags: [`domain-${i}`, `track-tag-${i}`],
      weights: { [`pref-${i}`]: 0.95 },
      confidence: 0.86,
      sourceId: 'conc-graph',
      attributes: { trackIndex: i },
      updatedAt: '2026-12-05T15:00:00.000Z',
    }))
  );

  const aei = createAEI({ knowledgeAdapters: [graph] });

  const isolatedEngine: IntelligenceEngine = {
    manifest: {
      engineId: 'concurrent-isolated-engine',
      name: 'Concurrent Isolated Engine',
      version: '1.0.0',
      description: 'Serves learner-scoped knowledge nodes without shared mutable state.',
      capabilities: [
        {
          id: 'conc.recommend',
          domain: '*',
          description: 'Domain-agnostic concurrent recommender',
          supportedIntents: ['recommend.*'],
          basePriority: 0.9,
        },
      ],
      requiredPermissions: [{ scope: 'knowledge', actions: ['read'] }],
      defaultTimeoutMs: 2000,
    },
    assessRelevance: () => 0.92,
    execute: async (ctx: EngineExecutionContext) => {
      // Yield to interleave concurrent tasks deliberately
      await Promise.resolve();
      const targetDomain = ctx.request.intent.domains[0];
      const matches = await ctx.knowledge.query({
        requiredTags: [targetDomain],
        limit: 5,
      });

      const recs: AdaptiveRecommendation[] = matches.map((m) => ({
        recommendationId: `crec-${ctx.request.learnerId}-${m.node.id}`,
        engineId: 'concurrent-isolated-engine',
        kind: m.node.kind,
        title: m.node.title,
        description: m.node.summary ?? m.node.title,
        score: 0.85,
        confidence: m.node.confidence,
        uncertainty: 0.15,
        tags: [...m.node.tags],
        preferenceAlignment: { ...m.node.weights },
        knowledgeNodeIds: [m.node.id],
        rationale: `Isolated match for ${ctx.request.learnerId}`,
        metadata: { ...m.node.attributes },
      }));

      return {
        engineId: 'concurrent-isolated-engine',
        status: 'ok',
        recommendations: recs,
        reasoningSteps: [
          {
            stepId: `cstep-${ctx.request.requestId}`,
            engineId: 'concurrent-isolated-engine',
            order: 1,
            operation: 'isolated.lookup',
            summary: `Matched ${recs.length} node(s) for ${targetDomain}.`,
            inputsUsed: [`domain:${targetDomain}`],
            evidenceIds: recs.flatMap((r) => r.knowledgeNodeIds ?? []),
            confidence: 0.86,
          },
        ],
        proposedDeltas: [
          {
            deltaId: `cdelta-${ctx.request.requestId}`,
            learnerId: ctx.request.learnerId,
            source: 'concurrent-isolated-engine',
            reason: `Reinforce ${targetDomain}`,
            interestDeltas: { [targetDomain]: 0.05 },
            confidence: 0.8,
            timestamp: ctx.request.timestamp,
          },
        ],
        confidence: 0.86,
        uncertainty: 0.15,
        durationMs: 1,
      };
    },
  };
  aei.registerEngine(isolatedEngine);

  // Run all 20 learners concurrently through seed -> ingestSignal -> process -> recordFeedback -> process
  const results = await Promise.all(
    Array.from({ length: learnerCount }, async (_, i) => {
      const learnerId = `conc-learner-${i}`;
      const domainTag = `domain-${i}`;
      const prefKey = `pref-${i}`;
      const secretEmail = `secret-user-${i}@isolated.example`;

      await aei.contextManager.getOrCreateContext(learnerId, {
        displayName: `Secret Person ${i}`,
        attributes: { email: secretEmail },
        tags: [domainTag],
        interestScores: { [domainTag]: 0.65 },
        preferences: {
          weights: { [prefKey]: 1 },
          confidence: 0.6,
          uncertainty: 0.4,
        },
        constraints: {
          rules: [
            {
              id: `only-own-track-${i}`,
              category: 'isolation',
              key: 'trackIndex',
              operator: CONSTRAINT_OPERATORS.EQ,
              value: i,
              severity: 'hard',
            },
          ],
        },
      });

      await aei.ingestSignal({
        signalId: `csig-${i}`,
        learnerId,
        kind: 'dwell',
        source: 'conc-test',
        targetIds: [domainTag],
        observations: { [domainTag]: 0.9 },
        strength: 0.85,
        confidence: 0.9,
        timestamp: '2026-12-05T15:01:00.000Z',
      });

      const resp1 = await aei.process({
        requestId: `creq1-${i}`,
        correlationId: `ccorr1-${i}`,
        learnerId,
        intent: { action: 'recommend.track', domains: [domainTag] },
        payload: {},
        timestamp: '2026-12-05T15:02:00.000Z',
      });

      await aei.recordFeedback({
        feedbackId: `cfb-${i}`,
        learnerId,
        requestId: `creq1-${i}`,
        recommendationId: resp1.recommendations[0]?.recommendationId,
        kind: 'accepted',
        score: 0.92,
        timestamp: '2026-12-05T15:03:00.000Z',
      });

      const resp2 = await aei.process({
        requestId: `creq2-${i}`,
        correlationId: `ccorr2-${i}`,
        learnerId,
        intent: { action: 'recommend.track', domains: [domainTag] },
        payload: {},
        timestamp: '2026-12-05T15:04:00.000Z',
      });

      const finalSnapshot = await aei.contextManager.getSnapshot(learnerId);
      return { i, learnerId, domainTag, prefKey, secretEmail, resp1, resp2, finalSnapshot };
    })
  );

  for (const res of results) {
    assert.equal(res.resp1.status, 'ok');
    assert.equal(res.resp2.status, 'ok');
    assert.equal(res.resp2.recommendations.length, 1);
    assert.equal(res.resp2.recommendations[0].metadata?.trackIndex, res.i);
    assert.ok(res.resp2.recommendations[0].tags.includes(res.domainTag));

    // Verify snapshot has zero foreign domain tags or interest keys
    assert.ok(res.finalSnapshot);
    assert.ok(res.finalSnapshot.profile.tags.includes(res.domainTag));
    assert.ok(
      res.finalSnapshot.profile.tags.every((tag) => tag.endsWith(`-${res.i}`)),
      `Expected only learner-${res.i} tags, got ${JSON.stringify(res.finalSnapshot.profile.tags)}`
    );
    assert.ok(res.domainTag in res.finalSnapshot.profile.interestScores);
    assert.ok(
      Object.keys(res.finalSnapshot.profile.interestScores).every((k) => k.endsWith(`-${res.i}`)),
      `Expected only learner-${res.i} interests, got ${JSON.stringify(Object.keys(res.finalSnapshot.profile.interestScores))}`
    );
    assert.ok(res.prefKey in res.finalSnapshot.profile.preferences.weights);
    const foreignPrefKeys = Object.keys(res.finalSnapshot.profile.preferences.weights).filter(
      (k) => /^pref-\d+$/.test(k) && k !== res.prefKey
    );
    assert.deepEqual(
      foreignPrefKeys,
      [],
      `Expected no foreign pref-* keys for learner-${res.i}, got ${JSON.stringify(foreignPrefKeys)}`
    );
    assert.equal(res.finalSnapshot.constraints.rules[0].value, res.i);
  }

  const diagnostics = await aei.getDiagnostics();
  assert.equal(diagnostics.context.trackedLearnersCount, learnerCount);
  assert.equal(diagnostics.context.totalSignalsProcessed, learnerCount);
  assert.equal(diagnostics.context.totalFeedbackProcessed, learnerCount);

  const diagJson = JSON.stringify(diagnostics);
  for (const res of results) {
    assert.ok(!diagJson.includes(res.secretEmail), 'Diagnostics must not leak concurrent learner emails');
    assert.ok(!diagJson.includes(`Secret Person ${res.i}`), 'Diagnostics must not leak concurrent learner names');
  }
});
