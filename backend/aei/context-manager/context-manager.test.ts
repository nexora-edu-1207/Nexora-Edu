import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AEIEventBus, CONSTRAINT_OPERATORS } from '../intelligence-interface/index.ts';
import type {
  ConstraintRule,
  ConstraintSet,
  FeedbackEvent,
  LearningSignal,
} from '../intelligence-interface/index.ts';
import {
  CONTEXT_EVENT_TOPICS,
  ContextManager,
  ContextVersionConflictError,
  InMemoryContextPersistenceAdapter,
  applyTimeDecay,
  evaluateConstraints,
} from './index.ts';

describe('Signal ingestion & EMA mastery/interest updates', () => {
  it('updates interestScores, masteryScores, and custom signal observations via EMA', async () => {
    const bus = new AEIEventBus();
    const emittedTopics: string[] = [];
    bus.subscribe('*', (env) => {
      emittedTopics.push(env.topic);
    });

    const manager = new ContextManager({ eventBus: bus });
    const initial = await manager.getOrCreateContext('learner-ema', {
      interestScores: { 'concept:linear_algebra': 0.2 },
      masteryScores: { 'concept:linear_algebra': 0.25 },
      preferences: {
        weights: { interactive: 0.5, text: 0.5 },
        confidence: 0.4,
        uncertainty: 0.6,
      },
    });

    const dwellSignal: LearningSignal = {
      signalId: 'sig-dwell-1',
      learnerId: 'learner-ema',
      kind: 'dwell',
      source: 'activity-tracker',
      targetIds: ['concept:linear_algebra'],
      observations: {
        interest: 0.9,
        'pref:interactive': 0.3,
      },
      strength: 0.85,
      confidence: 0.9,
      timestamp: '2026-12-01T10:00:00.000Z',
    };

    const res1 = await manager.ingestSignal(dwellSignal);
    assert.equal(res1.snapshot.version, initial.version + 1);
    assert.ok(
      res1.snapshot.profile.interestScores['concept:linear_algebra'] >
        initial.profile.interestScores['concept:linear_algebra']
    );
    assert.ok(
      res1.snapshot.profile.preferences.weights.interactive >
        initial.profile.preferences.weights.text
    );
    assert.ok(
      res1.snapshot.profile.preferences.uncertainty <
        initial.profile.preferences.uncertainty
    );
    assert.ok(res1.adaptation.weightShifts.interest['concept:linear_algebra'] > 0);

    const assessSignal: LearningSignal = {
      signalId: 'sig-assess-1',
      learnerId: 'learner-ema',
      kind: 'assessment',
      source: 'adaptive-quiz',
      targetIds: ['concept:linear_algebra'],
      observations: { score: 0.92 },
      strength: 0.95,
      confidence: 0.95,
      timestamp: '2026-12-01T10:15:00.000Z',
    };

    const res2 = await manager.ingestSignal(assessSignal);
    assert.ok(
      res2.snapshot.profile.masteryScores['concept:linear_algebra'] >
        res1.snapshot.profile.masteryScores['concept:linear_algebra']
    );

    // Custom open-ended signal kind works without any hardcoded track/kind switch
    const customSignal: LearningSignal = {
      signalId: 'sig-custom-1',
      learnerId: 'learner-ema',
      kind: 'lab_simulation_completed',
      source: 'sim-lab',
      targetIds: ['skill:systems_modeling'],
      observations: {
        'interest:skill:systems_modeling': 0.85,
        'mastery:skill:systems_modeling': 0.78,
      },
      strength: 0.8,
      confidence: 0.85,
      timestamp: '2026-12-01T10:30:00.000Z',
    };

    const res3 = await manager.ingestSignal(customSignal);
    const interestAfterFirst = res3.snapshot.profile.interestScores['skill:systems_modeling'];
    const masteryAfterFirst = res3.snapshot.profile.masteryScores['skill:systems_modeling'];
    assert.ok(interestAfterFirst > 0 && interestAfterFirst < 0.85);
    assert.ok(masteryAfterFirst > 0 && masteryAfterFirst < 0.78);

    // Repeated consistent custom signal converges monotonically via EMA
    const res4 = await manager.ingestSignal({
      ...customSignal,
      signalId: 'sig-custom-2',
      timestamp: '2026-12-01T10:45:00.000Z',
    });
    assert.ok(res4.snapshot.profile.interestScores['skill:systems_modeling'] > interestAfterFirst);
    assert.ok(res4.snapshot.profile.masteryScores['skill:systems_modeling'] > masteryAfterFirst);
    assert.ok(emittedTopics.includes(CONTEXT_EVENT_TOPICS.SIGNAL_INGESTED));
    assert.ok(emittedTopics.includes(CONTEXT_EVENT_TOPICS.UPDATED));
  });
});

describe('Feedback adaptation of preference weights', () => {
  it('dynamically shifts dimensions and top-level weights on positive & negative feedback', async () => {
    const bus = new AEIEventBus();
    const feedbackEvents: string[] = [];
    bus.subscribe(CONTEXT_EVENT_TOPICS.FEEDBACK_INGESTED, (env) => {
      feedbackEvents.push(env.envelopeId);
    });

    const manager = new ContextManager({ eventBus: bus });
    const seeded = await manager.getOrCreateContext('learner-fb', {
      interestScores: { 'topic:distributed_systems': 0.6 },
      preferences: {
        weights: { modality: 0.5, pacing: 0.5 },
        dimensions: {
          modality: { visual: 0.5, text: 0.5 },
          pacing: { self_paced: 0.5, cohort: 0.5 },
        },
        confidence: 0.5,
        uncertainty: 0.5,
      },
    });

    // Positive signed feedback boosts visual modality
    const positiveFb: FeedbackEvent = {
      feedbackId: 'fb-pos-1',
      learnerId: 'learner-fb',
      requestId: 'req-1',
      engineId: 'pathway-engine',
      kind: 'accepted',
      score: 0.9,
      dimensionDeltas: {
        modality: { visual: 0.4, text: -0.2 },
      },
      metadata: {
        targetIds: ['topic:distributed_systems'],
      },
      timestamp: '2026-12-02T09:00:00.000Z',
    };

    const afterPos = await manager.ingestFeedback(positiveFb);
    const posModality = afterPos.snapshot.profile.preferences.dimensions?.modality;
    assert.ok(posModality !== undefined);
    assert.ok(posModality.visual > posModality.text);
    assert.ok(Math.abs(posModality.visual + posModality.text - 1) < 1e-9);
    assert.ok(
      afterPos.snapshot.profile.interestScores['topic:distributed_systems'] >
        seeded.profile.interestScores['topic:distributed_systems']
    );

    // Negative feedback (in [-1, 1]) shifts away from cohort pacing & increases uncertainty
    const negativeFb: FeedbackEvent = {
      feedbackId: 'fb-neg-1',
      learnerId: 'learner-fb',
      requestId: 'req-2',
      engineId: 'pathway-engine',
      kind: 'dismissed',
      score: -0.85,
      dimensionDeltas: {
        pacing: { cohort: 0.4 },
      },
      metadata: {
        targetIds: ['topic:distributed_systems'],
      },
      timestamp: '2026-12-02T09:30:00.000Z',
    };

    const afterNeg = await manager.ingestFeedback(negativeFb);
    const negPacing = afterNeg.snapshot.profile.preferences.dimensions?.pacing;
    assert.ok(negPacing !== undefined);
    assert.ok(negPacing.cohort < negPacing.self_paced);
    assert.ok(
      afterNeg.snapshot.profile.preferences.uncertainty >
        afterPos.snapshot.profile.preferences.uncertainty
    );

    // Unit [0, 1] feedback score with scoreRange: 'unit' works identically
    const unitNegFb: FeedbackEvent = {
      feedbackId: 'fb-unit-1',
      learnerId: 'learner-fb',
      requestId: 'req-3',
      kind: 'rating',
      score: 0.1,
      dimensionDeltas: {
        modality: { visual: 0.3 },
      },
      timestamp: '2026-12-02T10:00:00.000Z',
    };

    const afterUnit = await manager.ingestFeedback(unitNegFb, { scoreRange: 'unit' });
    assert.ok(afterUnit.processed.normalizedValence < 0);
    assert.ok(
      (afterUnit.snapshot.profile.preferences.dimensions?.modality.visual ?? 1) <
        posModality.visual
    );
    assert.equal(feedbackEvents.length, 3);
  });
});

describe('Exponential time decay', () => {
  it('decays stale interests while preserving high-confidence mastery and recent signals', async () => {
    const manager = new ContextManager();
    const thirtyDaysAgo = '2026-11-01T00:00:00.000Z';
    const oneHourAgo = '2026-12-01T23:00:00.000Z';
    const now = '2026-12-02T00:00:00.000Z';

    await manager.getOrCreateContext('learner-decay', {
      interestScores: {
        'topic:stale_topic': 0.9,
        'topic:recent_topic': 0.5,
      },
      masteryScores: {
        'skill:core_foundations': 0.9,
      },
      preferences: {
        weights: { modality: 0.85, pacing: 0.15 },
        confidence: 0.92,
        uncertainty: 0.1,
      },
      timestamp: thirtyDaysAgo,
    });

    // Recent signal touches only topic:recent_topic
    await manager.ingestSignal({
      signalId: 'sig-fresh-1',
      learnerId: 'learner-decay',
      kind: 'dwell',
      source: 'reader',
      targetIds: ['topic:recent_topic'],
      observations: { interest: 0.85 },
      strength: 0.9,
      confidence: 0.95,
      timestamp: oneHourAgo,
    });

    const persistedBefore = await manager.getSnapshot('learner-decay');
    assert.ok(persistedBefore !== null);

    const projected = await manager.getSnapshot('learner-decay', {
      applyDecay: true,
      decayOptions: {
        now,
        interestHalfLifeMs: 7 * 24 * 60 * 60 * 1000,
      },
    });
    assert.ok(projected !== null);

    // Stale interest decayed strongly (> 4 half-lives across ~31 days)
    assert.ok(projected.profile.interestScores['topic:stale_topic'] < 0.15);
    // Recent signal target preserved (1 hour elapsed << 7-day half-life)
    assert.ok(
      projected.profile.interestScores['topic:recent_topic'] >
        persistedBefore.profile.interestScores['topic:recent_topic'] * 0.95
    );
    // High-confidence mastery strongly preserved
    assert.ok(projected.profile.masteryScores['skill:core_foundations'] > 0.6);

    // Persisted snapshot remains unmutated by live projection
    const persistedAfter = await manager.getSnapshot('learner-decay');
    assert.equal(
      persistedAfter?.profile.interestScores['topic:stale_topic'],
      persistedBefore.profile.interestScores['topic:stale_topic']
    );

    // Direct applyTimeDecay test on preference weights toward uniform
    const directDecayed = applyTimeDecay(persistedBefore.profile, {
      now,
      halfLifeMs: 5 * 24 * 60 * 60 * 1000,
    });
    assert.ok(
      directDecayed.preferences.weights.modality < persistedBefore.profile.preferences.weights.modality
    );
    assert.ok(
      directDecayed.preferences.weights.pacing > persistedBefore.profile.preferences.weights.pacing
    );
  });
});

describe('Contradictory signals, uncertainty & pivot/drift detection', () => {
  it('raises uncertainty on contradictory signals and detects learner pivot across snapshots', async () => {
    const bus = new AEIEventBus();
    const pivotPayloads: unknown[] = [];
    bus.subscribe(CONTEXT_EVENT_TOPICS.PIVOT_DETECTED, (env) => {
      pivotPayloads.push(env.payload);
    });

    const manager = new ContextManager({ eventBus: bus, driftThreshold: 0.3 });
    await manager.getOrCreateContext('learner-pivot', {
      tags: ['domain:biotech'],
      interestScores: { 'domain:biotech': 0.9 },
      preferences: {
        weights: { theory: 0.85, applied: 0.15 },
        confidence: 0.8,
        uncertainty: 0.2,
      },
      timestamp: '2026-12-01T08:00:00.000Z',
    });

    // Contradictory skip signal against previously high-interest topic
    const skipRes = await manager.ingestSignal({
      signalId: 'sig-skip-1',
      learnerId: 'learner-pivot',
      kind: 'skip',
      source: 'feed',
      targetIds: ['domain:biotech'],
      observations: { interest: 0.05 },
      strength: 0.95,
      confidence: 0.9,
      timestamp: '2026-12-01T09:00:00.000Z',
    });

    assert.ok(skipRes.processed.contradictionScore > 0.3);
    assert.ok(skipRes.snapshot.profile.preferences.uncertainty > 0.2);

    // Explicit pivot toward an entirely new open-ended domain & applied preference
    const pivotRes = await manager.ingestSignal({
      signalId: 'sig-pivot-1',
      learnerId: 'learner-pivot',
      kind: 'pivot',
      source: 'goal-assistant',
      targetIds: ['domain:robotics_control'],
      observations: {
        'interest:domain:robotics_control': 0.95,
        'pref:applied': 0.9,
      },
      strength: 0.95,
      confidence: 0.95,
      timestamp: '2026-12-01T09:10:00.000Z',
    });

    assert.equal(pivotRes.processed.isPivotSignal, true);
    assert.equal(pivotRes.drift.driftDetected, true);
    assert.ok(pivotRes.drift.driftScore >= 0.3);
    assert.ok(pivotRes.drift.topGainedInterests.includes('domain:robotics_control'));
    assert.ok(pivotRes.drift.topDecayedInterests.includes('domain:biotech'));
    assert.ok(pivotPayloads.length >= 1);
  });
});

describe('Constraint evaluation across operators', () => {
  it('evaluates hard filtering and soft weighted penalties across all CONSTRAINT_OPERATORS', () => {
    const rules: ConstraintRule[] = [
      {
        id: 'rule-format-eq',
        category: 'delivery',
        key: 'format',
        operator: CONSTRAINT_OPERATORS.EQ,
        value: 'cohort',
        severity: 'hard',
      },
      {
        id: 'rule-lang-neq',
        category: 'locale',
        key: 'language',
        operator: CONSTRAINT_OPERATORS.NEQ,
        value: 'archived',
        severity: 'hard',
      },
      {
        id: 'rule-cost-lte',
        category: 'budget',
        key: 'costUsd',
        operator: CONSTRAINT_OPERATORS.LTE,
        value: 500,
        severity: 'hard',
      },
      {
        id: 'rule-hours-lt',
        category: 'time',
        key: 'schedule.hoursPerWeek',
        operator: CONSTRAINT_OPERATORS.LT,
        value: 15,
        severity: 'soft',
        weight: 0.6,
      },
      {
        id: 'rule-rating-gte',
        category: 'quality',
        key: 'rating',
        operator: CONSTRAINT_OPERATORS.GTE,
        value: 4.0,
        severity: 'soft',
        weight: 0.4,
      },
      {
        id: 'rule-level-gt',
        category: 'difficulty',
        key: 'level',
        operator: CONSTRAINT_OPERATORS.GT,
        value: 1,
        severity: 'hard',
      },
      {
        id: 'rule-region-in',
        category: 'access',
        key: 'region',
        operator: CONSTRAINT_OPERATORS.IN,
        value: ['global', 'eu', 'us'],
        severity: 'hard',
      },
      {
        id: 'rule-status-not-in',
        category: 'status',
        key: 'status',
        operator: CONSTRAINT_OPERATORS.NOT_IN,
        value: ['deprecated', 'full'],
        severity: 'hard',
      },
      {
        id: 'rule-tags-contains',
        category: 'topic',
        key: 'tags',
        operator: CONSTRAINT_OPERATORS.CONTAINS,
        value: 'hands_on',
        severity: 'soft',
        weight: 0.5,
      },
      {
        id: 'rule-custom-window',
        category: 'schedule',
        key: 'durationWeeks',
        operator: CONSTRAINT_OPERATORS.CUSTOM,
        value: { predicate: 'evenWeeks', max: 12 },
        severity: 'soft',
        weight: 0.5,
      },
    ];

    const constraintSet: ConstraintSet = {
      rules,
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    const customPredicates = {
      evenWeeks: (actual: unknown, rule: ConstraintRule) => {
        const cfg = rule.value as { max: number };
        return typeof actual === 'number' && actual % 2 === 0 && actual <= cfg.max;
      },
    };

    // Candidate satisfies all hard rules, violates soft rule-hours-lt (0.6) and rule-custom-window (0.5)
    const softViolator = {
      format: 'cohort',
      language: 'en',
      costUsd: 350,
      schedule: { hoursPerWeek: 20 },
      rating: 4.6,
      level: 3,
      region: 'global',
      status: 'open',
      tags: ['interactive', 'hands_on'],
      durationWeeks: 9,
    };

    const softResult = evaluateConstraints(softViolator, constraintSet, { customPredicates });
    assert.equal(softResult.passed, true);
    assert.equal(softResult.hardPassed, true);
    assert.equal(softResult.violatedHardRules.length, 0);
    assert.equal(softResult.violatedSoftRules.length, 2);
    // Total soft weight = 0.6 + 0.4 + 0.5 + 0.5 = 2.0; violated = 0.6 + 0.5 = 1.1 -> penalty 0.55
    assert.ok(Math.abs(softResult.softPenalty - 0.55) < 1e-9);
    assert.ok(Math.abs(softResult.totalScoreMultiplier - 0.45) < 1e-9);

    // Candidate violating a hard rule fails hardPassed
    const hardViolator = {
      ...softViolator,
      costUsd: 900,
    };
    const hardResult = evaluateConstraints(hardViolator, constraintSet, { customPredicates });
    assert.equal(hardResult.passed, false);
    assert.equal(hardResult.hardPassed, false);
    assert.equal(hardResult.violatedHardRules.length, 1);
    assert.equal(hardResult.violatedHardRules[0].ruleId, 'rule-cost-lte');
    assert.equal(hardResult.totalScoreMultiplier, 0);
  });
});

describe('Snapshot versioning, queries & learner isolation', () => {
  it('enforces optimistic version checks, bounded logs, objectives/constraints updates, and learner isolation', async () => {
    const adapter = new InMemoryContextPersistenceAdapter({
      maxSignalsPerLearner: 3,
      maxFeedbackPerLearner: 2,
    });
    const manager = new ContextManager({ adapter });

    const snapA1 = await manager.getOrCreateContext('learner-A', {
      interestScores: { 'skill:rust': 0.7 },
    });
    const snapB1 = await manager.getOrCreateContext('learner-B', {
      interestScores: { 'skill:design': 0.8 },
    });

    assert.equal(snapA1.version, 1);
    assert.equal(snapB1.version, 1);

    // Update constraints & objectives on learner-A only
    const snapA2 = await manager.updateConstraints(
      'learner-A',
      [
        {
          id: 'c-1',
          category: 'time',
          key: 'hoursPerWeek',
          operator: CONSTRAINT_OPERATORS.LTE,
          value: 10,
          severity: 'hard',
        },
      ],
      { maxHours: 10 }
    );
    assert.equal(snapA2.version, 2);
    assert.equal(snapA2.constraints.rules.length, 1);

    const snapA3 = await manager.setObjectives('learner-A', [
      { id: 'obj-1', label: 'Build embedded firmware', priority: 0.9, tags: ['systems'] },
    ]);
    assert.equal(snapA3.version, 3);
    assert.equal(snapA3.profile.objectives.length, 1);

    // Learner-B remains completely isolated
    const loadedB = await manager.getSnapshot('learner-B');
    assert.equal(loadedB?.version, 1);
    assert.equal(loadedB?.constraints.rules.length, 0);
    assert.equal(loadedB?.profile.objectives.length, 0);
    assert.equal(loadedB?.profile.interestScores['skill:rust'], undefined);

    // Optimistic version conflict check on applyDelta
    await assert.rejects(
      () =>
        manager.applyDelta({
          deltaId: 'stale-delta',
          learnerId: 'learner-A',
          baseVersion: 1,
          source: 'test',
          reason: 'stale write',
          confidence: 0.5,
          timestamp: '2026-12-03T00:00:00.000Z',
        }),
      ContextVersionConflictError
    );

    // Bounded signal log + since/limit queries
    for (let i = 1; i <= 5; i += 1) {
      await manager.ingestSignal({
        signalId: `sig-${i}`,
        learnerId: 'learner-A',
        kind: 'dwell',
        source: 'tracker',
        targetIds: ['skill:rust'],
        observations: { interest: 0.7 + i * 0.04 },
        strength: 0.7,
        confidence: 0.8,
        timestamp: `2026-12-03T0${i}:00:00.000Z`,
      });
    }

    const boundedSignals = await adapter.listSignals('learner-A');
    assert.equal(boundedSignals.length, 3);
    assert.deepEqual(
      boundedSignals.map((s) => s.signalId),
      ['sig-3', 'sig-4', 'sig-5']
    );

    const filteredSignals = await adapter.listSignals('learner-A', {
      since: '2026-12-03T04:00:00.000Z',
      limit: 1,
    });
    assert.equal(filteredSignals.length, 1);
    assert.equal(filteredSignals[0].signalId, 'sig-5');
  });
});
