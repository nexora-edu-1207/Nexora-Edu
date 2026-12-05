import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  AEI_MESSAGE_KINDS,
  AEI_PROTOCOL_VERSION,
  AEIEventBus,
  clampUnit,
  createEnvelope,
  negotiateCapabilities,
  normalizeWeights,
  validateEnvelope,
} from './index.ts';
import type { AEIRequest, EngineManifest, PermissionScope } from './index.ts';

describe('clampUnit', () => {
  it('clamps numbers into [0, 1] and preserves in-range values', () => {
    assert.equal(clampUnit(0.42), 0.42);
    assert.equal(clampUnit(-0.5), 0);
    assert.equal(clampUnit(-0), 0);
    assert.equal(clampUnit(1.75), 1);
    assert.equal(clampUnit(0), 0);
    assert.equal(clampUnit(1), 1);
  });

  it('uses finite fallback when provided, or throws RangeError on NaN/Infinity', () => {
    assert.equal(clampUnit(Number.NaN, 0.5), 0.5);
    assert.equal(clampUnit(Number.POSITIVE_INFINITY, 2), 1);
    assert.throws(() => clampUnit(Number.NaN), /finite number/i);
    assert.throws(() => clampUnit(Number.NEGATIVE_INFINITY), /finite number/i);
  });
});

describe('normalizeWeights', () => {
  it('normalizes positive weights so they sum to 1', () => {
    const normalized = normalizeWeights({ analytical: 2, creative: 3, practical: 5 });
    assert.ok(Math.abs(normalized.analytical - 0.2) < 1e-12);
    assert.ok(Math.abs(normalized.creative - 0.3) < 1e-12);
    assert.ok(Math.abs(normalized.practical - 0.5) < 1e-12);
  });

  it('distributes all-zero weights uniformly and handles empty maps', () => {
    const uniform = normalizeWeights({ a: 0, b: 0, c: 0, d: 0 });
    assert.deepEqual(uniform, { a: 0.25, b: 0.25, c: 0.25, d: 0.25 });
    assert.deepEqual(normalizeWeights({}), {});
    assert.throws(() => normalizeWeights({}, { allowEmpty: false }), /at least one/i);
  });

  it('rejects negative, non-finite, or empty-key weights unless configured to drop', () => {
    assert.throws(() => normalizeWeights({ a: 1, b: -0.2 }), /cannot be negative/i);
    assert.throws(() => normalizeWeights({ a: Number.NaN }), /finite number/i);
    assert.throws(() => normalizeWeights({ '   ': 1 }), /empty/i);

    const dropped = normalizeWeights(
      { a: 3, b: -1, c: 0, d: 1 },
      { dropNonPositive: true }
    );
    assert.deepEqual(dropped, { a: 0.75, d: 0.25 });
  });
});

describe('createEnvelope & validateEnvelope', () => {
  it('creates a valid envelope with defaults and accepts falsy non-undefined payloads', () => {
    const envelope = createEnvelope({
      kind: AEI_MESSAGE_KINDS.REQUEST,
      topic: 'orchestrator.dispatch',
      source: 'gateway',
      payload: 0,
      metadata: { trace: true },
    });

    assert.equal(envelope.protocolVersion, AEI_PROTOCOL_VERSION);
    assert.equal(envelope.kind, 'request');
    assert.equal(envelope.topic, 'orchestrator.dispatch');
    assert.equal(envelope.source, 'gateway');
    assert.equal(envelope.payload, 0);
    assert.ok(envelope.envelopeId.length > 0);
    assert.ok(envelope.correlationId.length > 0);
    assert.ok(!Number.isNaN(Date.parse(envelope.timestamp)));

    const validation = validateEnvelope<number>(envelope);
    assert.equal(validation.valid, true);
    if (validation.valid) {
      assert.equal(validation.envelope.payload, 0);
    }
  });

  it('rejects invalid envelopes and undefined payloads with clear errors', () => {
    assert.throws(
      () =>
        createEnvelope({
          kind: AEI_MESSAGE_KINDS.EVENT,
          topic: '   ',
          source: 'context-manager',
          payload: undefined,
        }),
      /topic.*payload/i
    );

    const nonObject = validateEnvelope('not-an-object');
    assert.equal(nonObject.valid, false);
    assert.match(nonObject.errors[0], /plain object/i);

    const badFields = validateEnvelope({
      envelopeId: '',
      protocolVersion: '',
      kind: 'unknown_kind',
      topic: '',
      source: '',
      correlationId: '',
      timestamp: 'not-a-date',
      ttlMs: -5,
      metadata: ['bad'],
    });

    assert.equal(badFields.valid, false);
    assert.ok(badFields.errors.length >= 8);
    assert.ok(badFields.errors.some((e) => e.includes("'envelopeId'")));
    assert.ok(badFields.errors.some((e) => e.includes("'kind'")));
    assert.ok(badFields.errors.some((e) => e.includes("'timestamp'")));
    assert.ok(badFields.errors.some((e) => e.includes("'ttlMs'")));
    assert.ok(badFields.errors.some((e) => e.includes("'payload'")));
    assert.ok(badFields.errors.some((e) => e.includes("'metadata'")));
  });
});

describe('negotiateCapabilities', () => {
  const manifests: readonly EngineManifest[] = [
    {
      engineId: 'pathway-engine',
      name: 'Adaptive Pathway Engine',
      version: '1.0.0',
      description: 'Discovers personalized learning and career pathways.',
      defaultTimeoutMs: 2500,
      tags: ['pathways', 'exploration'],
      requiredPermissions: [{ scope: 'context:profile', actions: ['read'] }],
      capabilities: [
        {
          id: 'pathway.discovery',
          domain: 'pathways',
          description: 'Matches learner weights to open pathway graphs.',
          supportedIntents: ['discover.pathways', 'discover.*'],
          basePriority: 0.9,
          tags: ['stem', 'interdisciplinary'],
        },
      ],
    },
    {
      engineId: 'diagnostic-engine',
      name: 'Skill Gap Diagnostic Engine',
      version: '1.0.0',
      description: 'Assesses readiness and prerequisite gaps.',
      defaultTimeoutMs: 2000,
      requiredPermissions: [
        { scope: 'context:profile', actions: ['read'] },
        { scope: 'context:delta', actions: ['write'] },
      ],
      capabilities: [
        {
          id: 'skill.diagnostics',
          domain: 'diagnostics',
          description: 'Analyzes mastery uncertainty.',
          supportedIntents: ['diagnose.*', 'discover.*'],
          basePriority: 0.6,
          tags: ['stem'],
        },
      ],
    },
    {
      engineId: 'unrelated-engine',
      name: 'Scheduling Engine',
      version: '1.0.0',
      description: 'Schedules study blocks.',
      defaultTimeoutMs: 1500,
      requiredPermissions: [],
      capabilities: [
        {
          id: 'schedule.calendar',
          domain: 'scheduling',
          description: 'Builds study calendars.',
          supportedIntents: ['schedule.plan'],
          basePriority: 0.8,
        },
      ],
    },
  ];

  const baseRequest: AEIRequest = {
    requestId: 'req-101',
    correlationId: 'corr-101',
    learnerId: 'learner-42',
    intent: {
      action: 'discover.pathways',
      domains: ['pathways', 'stem'],
      goal: 'Explore interdisciplinary engineering pathways',
    },
    payload: { horizon: '2y' },
    preferredCapabilities: ['pathway.discovery'],
    timestamp: new Date().toISOString(),
  };

  it('ranks matching engines dynamically and rejects non-matching ones', () => {
    const result = negotiateCapabilities(baseRequest, manifests);

    assert.equal(result.satisfied, true);
    assert.deepEqual(result.selectedEngineIds, ['pathway-engine', 'diagnostic-engine']);
    assert.ok(result.matches[0].score > result.matches[1].score);
    assert.equal(result.rejectedEngines.length, 1);
    assert.equal(result.rejectedEngines[0].engineId, 'unrelated-engine');
  });

  it('enforces grantedPermissions and maxEngines limits', () => {
    const granted: readonly PermissionScope[] = [
      { scope: 'context:profile', actions: ['read'] },
    ];

    const result = negotiateCapabilities(baseRequest, manifests, {
      grantedPermissions: granted,
      maxEngines: 1,
    });

    assert.equal(result.satisfied, true);
    assert.deepEqual(result.selectedEngineIds, ['pathway-engine']);
    const diagRejection = result.rejectedEngines.find((r) => r.engineId === 'diagnostic-engine');
    assert.ok(diagRejection);
    assert.match(diagRejection.reason, /Missing required permissions/i);
    assert.equal(diagRejection.missingPermissions?.[0].scope, 'context:delta');
  });

  it('supports weighted multi-facet intent matching without hardcoded action switch-cases', () => {
    const multiFacetRequest: AEIRequest = {
      requestId: 'req-102',
      correlationId: 'corr-102',
      learnerId: 'learner-42',
      intent: {
        action: 'composite.blend',
        domains: ['scheduling'],
        facetWeights: {
          'schedule.plan': 0.8,
          'discover.pathways': 0.2,
        },
      },
      payload: {},
      timestamp: new Date().toISOString(),
    };

    const result = negotiateCapabilities(multiFacetRequest, manifests);
    assert.equal(result.satisfied, true);
    assert.equal(result.selectedEngineIds[0], 'unrelated-engine');
  });
});

describe('AEIEventBus', () => {
  it('delivers messages to exact and wildcard subscribers and stops after unsubscribe', async () => {
    const bus = new AEIEventBus();
    const exactTopics: string[] = [];
    const wildcardTopics: string[] = [];
    const globalTopics: string[] = [];

    const subExact = bus.subscribe('context.signal.ingested', (env) => {
      exactTopics.push(env.topic);
    });
    bus.subscribe('context.*', (env) => {
      wildcardTopics.push(env.topic);
    });
    bus.subscribe('*', (env) => {
      globalTopics.push(env.topic);
    });

    const report1 = await bus.emit('context.signal.ingested', 'context-manager', { strength: 0.9 });
    assert.equal(report1.deliveredCount, 3);
    assert.equal(report1.failedCount, 0);

    subExact.unsubscribe();

    const report2 = await bus.emit('context.signal.ingested', 'context-manager', { strength: 0.7 });
    assert.equal(report2.deliveredCount, 2);
    assert.deepEqual(exactTopics, ['context.signal.ingested']);
    assert.deepEqual(wildcardTopics, ['context.signal.ingested', 'context.signal.ingested']);
    assert.deepEqual(globalTopics, ['context.signal.ingested', 'context.signal.ingested']);
  });

  it('isolates failing sync and async listeners without breaking delivery to others', async () => {
    const capturedErrors: string[] = [];
    const bus = new AEIEventBus({
      onListenerError: (err, ctx) => {
        capturedErrors.push(`${ctx.topic}:${err instanceof Error ? err.message : String(err)}`);
      },
    });

    const healthyReceived: unknown[] = [];

    bus.subscribe('engine.*', () => {
      throw new Error('sync boom');
    });
    bus.subscribe('engine.*', async () => {
      await Promise.resolve();
      throw new Error('async boom');
    });
    bus.subscribe('engine.*', (env) => {
      healthyReceived.push(env.payload);
    });

    const report = await bus.emit('engine.completed', 'pathway-engine', { count: 4 });
    assert.equal(report.deliveredCount, 1);
    assert.equal(report.failedCount, 2);
    assert.equal(report.errors.length, 2);
    assert.deepEqual(healthyReceived, [{ count: 4 }]);
    assert.equal(capturedErrors.length, 2);
  });

  it('retains bounded replay history and replays matching events on subscribe', async () => {
    const bus = new AEIEventBus({ maxHistorySize: 3 });

    await bus.emit('context.a', 'cm', { seq: 1 });
    await bus.emit('knowledge.b', 'kl', { seq: 2 });
    await bus.emit('context.c', 'cm', { seq: 3 });
    await bus.emit('context.d', 'cm', { seq: 4 });

    // Bounded at 3: seq 1 was evicted
    const allHistory = bus.getHistory('*');
    assert.equal(allHistory.length, 3);
    assert.deepEqual(
      allHistory.map((e) => (e.payload as { seq: number }).seq),
      [2, 3, 4]
    );

    const replayed: number[] = [];
    const sub = bus.subscribe<{ seq: number }>(
      'context.*',
      async (env) => {
        await Promise.resolve();
        replayed.push(env.payload.seq);
      },
      { replay: { limit: 2 } }
    );
    await sub.replayComplete;

    assert.deepEqual(replayed, [3, 4]);
    bus.clearHistory();
    assert.equal(bus.getHistory().length, 0);
  });
});
