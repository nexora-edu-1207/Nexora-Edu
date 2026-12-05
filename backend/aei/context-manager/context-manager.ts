/**
 * Nexora AEI — Context Manager
 *
 * Orchestrates learner context lifecycle across a pluggable ContextPersistenceAdapter
 * and optional AEIEventBus: snapshot creation, live time-decay projection, adaptive
 * signal & feedback ingestion, constraint/objective updates, drift detection, and
 * adaptation reporting.
 */

import { randomUUID } from 'node:crypto';
import { clampUnit, normalizeWeights } from '../intelligence-interface/index.ts';
import type {
  AEIEventBus,
  AdaptationReport,
  ConstraintRule,
  ConstraintSet,
  ContextDelta,
  ContextPersistenceAdapter,
  ContextQueryOptions,
  DynamicPreferenceWeights,
  FeedbackEvent,
  LearnerObjective,
  LearnerProfile,
  LearningSignal,
  MetadataMap,
  StudentContextSnapshot,
  TagScoreMap,
  UnitInterval,
  WeightMap,
} from '../intelligence-interface/index.ts';
import { InMemoryContextPersistenceAdapter } from './in-memory-adapter.ts';
import {
  applyTimeDecayToSnapshot,
  processFeedbackEvent,
  processLearningSignal,
} from './signal-processor.ts';
import type {
  FeedbackProcessorOptions,
  ProcessedFeedbackResult,
  ProcessedSignalResult,
  SignalProcessorOptions,
  TimeDecayOptions,
} from './signal-processor.ts';

export const CONTEXT_EVENT_TOPICS = {
  UPDATED: 'context.updated',
  SIGNAL_INGESTED: 'context.signal_ingested',
  FEEDBACK_INGESTED: 'context.feedback_ingested',
  PIVOT_DETECTED: 'context.pivot_detected',
} as const;

export interface ContextSeedOptions {
  readonly displayName?: string;
  readonly tags?: readonly string[];
  readonly masteryScores?: TagScoreMap;
  readonly interestScores?: TagScoreMap;
  readonly preferences?: {
    readonly weights?: WeightMap;
    readonly dimensions?: Record<string, WeightMap>;
    readonly confidence?: UnitInterval;
    readonly uncertainty?: UnitInterval;
  };
  readonly objectives?: readonly LearnerObjective[];
  readonly attributes?: MetadataMap;
  readonly constraints?: {
    readonly rules?: readonly ConstraintRule[];
    readonly limits?: Record<string, unknown>;
  };
  readonly sessionState?: MetadataMap;
  readonly timestamp?: string;
}

export interface GetSnapshotOptions {
  /** When true, projects exponential time decay onto the returned snapshot without mutating storage. */
  readonly applyDecay?: boolean;
  readonly decayOptions?: TimeDecayOptions;
}

export interface DriftDetectionOptions {
  /** Threshold in [0, 1] above which driftDetected is true (default: 0.35). */
  readonly threshold?: UnitInterval;
  /** Optional explicit baseline snapshot to compare against current state. */
  readonly baselineSnapshot?: StudentContextSnapshot;
  /** Number of historical snapshots to look back when using adapter history (default: 10). */
  readonly lookbackSnapshots?: number;
}

export interface ContextDriftReport {
  readonly learnerId: string;
  readonly driftDetected: boolean;
  readonly driftScore: UnitInterval;
  readonly interestShift: UnitInterval;
  readonly preferenceShift: UnitInterval;
  readonly tagChurn: UnitInterval;
  readonly objectiveShift: UnitInterval;
  readonly topGainedInterests: readonly string[];
  readonly topDecayedInterests: readonly string[];
  readonly comparedVersions: {
    readonly from: number;
    readonly to: number;
  };
  readonly reason: string;
}

export interface SignalIngestionResult {
  readonly snapshot: StudentContextSnapshot;
  readonly previousSnapshot: StudentContextSnapshot;
  readonly delta: ContextDelta;
  readonly processed: ProcessedSignalResult;
  readonly adaptation: AdaptationReport;
  readonly drift: ContextDriftReport;
}

export interface FeedbackIngestionResult {
  readonly snapshot: StudentContextSnapshot;
  readonly previousSnapshot: StudentContextSnapshot;
  readonly delta: ContextDelta;
  readonly processed: ProcessedFeedbackResult;
  readonly adaptation: AdaptationReport;
  readonly drift: ContextDriftReport;
}

export interface ContextManagerOptions {
  readonly adapter?: ContextPersistenceAdapter;
  readonly eventBus?: AEIEventBus;
  readonly sourceId?: string;
  readonly defaultDecayOptions?: TimeDecayOptions;
  readonly signalProcessorOptions?: SignalProcessorOptions;
  readonly feedbackProcessorOptions?: FeedbackProcessorOptions;
  readonly driftThreshold?: UnitInterval;
}

interface HistoryCapableAdapter extends ContextPersistenceAdapter {
  listSnapshotHistory(
    learnerId: string,
    options?: ContextQueryOptions
  ): Promise<readonly StudentContextSnapshot[]>;
}

function hasSnapshotHistory(adapter: ContextPersistenceAdapter): adapter is HistoryCapableAdapter {
  return typeof (adapter as Partial<HistoryCapableAdapter>).listSnapshotHistory === 'function';
}

function clampScoreMap(scores: TagScoreMap | undefined): TagScoreMap {
  if (!scores) {
    return {};
  }
  const result: Record<string, UnitInterval> = {};
  for (const [key, value] of Object.entries(scores)) {
    if (key.trim().length > 0 && typeof value === 'number' && Number.isFinite(value)) {
      result[key] = clampUnit(value);
    }
  }
  return result;
}

function normalizeDimensions(
  dimensions: Record<string, WeightMap> | undefined
): Record<string, WeightMap> | undefined {
  if (!dimensions) {
    return undefined;
  }
  const normalized: Record<string, WeightMap> = {};
  for (const [dim, map] of Object.entries(dimensions)) {
    normalized[dim] = normalizeWeights(map, { allowEmpty: true });
  }
  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

function computeMapDiff(before: WeightMap, after: WeightMap): WeightMap {
  const diff: Record<string, number> = {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    const delta = (after[key] ?? 0) - (before[key] ?? 0);
    if (Math.abs(delta) > 1e-9) {
      diff[key] = delta;
    }
  }
  return diff;
}

function cosineShift(a: WeightMap, b: WeightMap): UnitInterval {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length === 0 && keysB.length === 0) {
    return 0;
  }
  if (keysA.length === 0 || keysB.length === 0) {
    const nonEmpty = keysA.length > 0 ? a : b;
    const vals = Object.values(nonEmpty);
    const mean = vals.reduce((sum, v) => sum + Math.abs(v), 0) / Math.max(1, vals.length);
    return clampUnit(mean);
  }

  const allKeys = new Set([...keysA, ...keysB]);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const key of allKeys) {
    const va = a[key] ?? 0;
    const vb = b[key] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }

  if (normA === 0 && normB === 0) {
    return 0;
  }
  if (normA === 0 || normB === 0) {
    return 0.5;
  }
  const similarity = clampUnit(dot / (Math.sqrt(normA) * Math.sqrt(normB)));
  return clampUnit(1 - similarity);
}

function jaccardChurn(a: readonly string[], b: readonly string[]): UnitInterval {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size === 0 && setB.size === 0) {
    return 0;
  }
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) {
      intersection += 1;
    }
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : clampUnit(1 - intersection / union);
}

export class ContextManager {
  private readonly adapter: ContextPersistenceAdapter;
  private readonly eventBus?: AEIEventBus;
  private readonly sourceId: string;
  private readonly defaultDecayOptions?: TimeDecayOptions;
  private readonly signalProcessorOptions?: SignalProcessorOptions;
  private readonly feedbackProcessorOptions?: FeedbackProcessorOptions;
  private readonly driftThreshold: UnitInterval;
  private readonly fallbackBaselines: Map<string, StudentContextSnapshot> = new Map();

  constructor(options: ContextManagerOptions = {}) {
    this.adapter = options.adapter ?? new InMemoryContextPersistenceAdapter();
    this.eventBus = options.eventBus;
    this.sourceId = options.sourceId ?? 'aei.context-manager';
    this.defaultDecayOptions = options.defaultDecayOptions;
    this.signalProcessorOptions = options.signalProcessorOptions;
    this.feedbackProcessorOptions = options.feedbackProcessorOptions;
    this.driftThreshold = clampUnit(options.driftThreshold ?? 0.35);
  }

  /**
   * Loads an existing learner snapshot or initializes and persists a new versioned context.
   */
  async getOrCreateContext(
    learnerId: string,
    seed: ContextSeedOptions = {}
  ): Promise<StudentContextSnapshot> {
    if (typeof learnerId !== 'string' || learnerId.trim().length === 0) {
      throw new TypeError('getOrCreateContext requires a non-empty learnerId.');
    }

    const existing = await this.adapter.loadSnapshot(learnerId);
    if (existing) {
      if (!this.fallbackBaselines.has(learnerId)) {
        this.fallbackBaselines.set(learnerId, structuredClone(existing));
      }
      return existing;
    }

    const now = seed.timestamp ?? new Date().toISOString();
    const seededWeights = seed.preferences?.weights
      ? normalizeWeights(seed.preferences.weights, { allowEmpty: true })
      : {};
    const seededDimensions = normalizeDimensions(seed.preferences?.dimensions);
    const hasSeededProfile =
      Object.keys(seededWeights).length > 0 ||
      seededDimensions !== undefined ||
      Object.keys(seed.interestScores ?? {}).length > 0 ||
      Object.keys(seed.masteryScores ?? {}).length > 0;

    const initialConfidence = clampUnit(
      seed.preferences?.confidence ?? (hasSeededProfile ? 0.55 : 0.3)
    );
    const initialUncertainty = clampUnit(
      seed.preferences?.uncertainty ?? (hasSeededProfile ? 0.45 : 0.7)
    );

    const preferences: DynamicPreferenceWeights = {
      weights: seededWeights,
      ...(seededDimensions ? { dimensions: seededDimensions } : {}),
      confidence: initialConfidence,
      uncertainty: initialUncertainty,
      updatedAt: now,
    };

    const initialInterestScores = clampScoreMap(seed.interestScores);
    const initialMasteryScores = clampScoreMap(seed.masteryScores);
    const initialInterestTs: Record<string, string> = {};
    for (const key of Object.keys(initialInterestScores)) {
      initialInterestTs[key] = now;
    }
    const initialMasteryTs: Record<string, string> = {};
    for (const key of Object.keys(initialMasteryScores)) {
      initialMasteryTs[key] = now;
    }

    const profile: LearnerProfile = {
      learnerId,
      ...(seed.displayName !== undefined ? { displayName: seed.displayName } : {}),
      tags: seed.tags ? Array.from(new Set(seed.tags.filter((t) => t.trim().length > 0))) : [],
      masteryScores: initialMasteryScores,
      interestScores: initialInterestScores,
      preferences,
      objectives: (seed.objectives ?? []).map((obj) => ({
        ...obj,
        priority: clampUnit(obj.priority, 0.5),
        ...(obj.tags ? { tags: [...obj.tags] } : {}),
      })),
      attributes: seed.attributes ? structuredClone(seed.attributes) : {},
      createdAt: now,
      updatedAt: now,
    };

    const constraints: ConstraintSet = {
      rules: (seed.constraints?.rules ?? []).map((rule) => structuredClone(rule)),
      ...(seed.constraints?.limits ? { limits: structuredClone(seed.constraints.limits) } : {}),
      updatedAt: now,
    };

    const initialSessionState: MetadataMap = {
      ...(seed.sessionState ? structuredClone(seed.sessionState) : {}),
      ...(Object.keys(initialInterestTs).length > 0 ? { __interestTimestamps: initialInterestTs } : {}),
      ...(Object.keys(initialMasteryTs).length > 0 ? { __masteryTimestamps: initialMasteryTs } : {}),
    };

    const snapshot: StudentContextSnapshot = {
      snapshotId: randomUUID(),
      learnerId,
      version: 1,
      profile,
      constraints,
      recentSignals: [],
      recentFeedback: [],
      sessionState: initialSessionState,
      confidence: initialConfidence,
      capturedAt: now,
    };

    await this.adapter.saveSnapshot(snapshot);
    this.fallbackBaselines.set(learnerId, structuredClone(snapshot));

    await this.emit(CONTEXT_EVENT_TOPICS.UPDATED, {
      learnerId,
      version: snapshot.version,
      reason: 'context_created',
      snapshot,
    });

    return snapshot;
  }

  /**
   * Retrieves the current snapshot, optionally projecting live exponential time decay
   * without mutating persisted state.
   */
  async getSnapshot(
    learnerId: string,
    options: GetSnapshotOptions = {}
  ): Promise<StudentContextSnapshot | null> {
    const snapshot = await this.adapter.loadSnapshot(learnerId);
    if (!snapshot) {
      return null;
    }
    if (options.applyDecay) {
      const mergedDecay: TimeDecayOptions = {
        ...this.defaultDecayOptions,
        ...options.decayOptions,
      };
      return applyTimeDecayToSnapshot(snapshot, mergedDecay);
    }
    return snapshot;
  }

  /**
   * Appends a LearningSignal, computes a calibrated EMA/Bayesian ContextDelta,
   * persists the updated snapshot, checks for learner drift/pivots, and emits bus events.
   */
  async ingestSignal(
    signal: LearningSignal,
    options?: SignalProcessorOptions
  ): Promise<SignalIngestionResult> {
    const before = await this.getOrCreateContext(signal.learnerId);
    await this.adapter.appendSignal(signal);

    const mergedOptions: SignalProcessorOptions = {
      ...this.signalProcessorOptions,
      ...options,
    };
    const processed = processLearningSignal(before, signal, mergedOptions);
    const after = await this.adapter.applyDelta(processed.delta);

    const adaptation = this.getAdaptationSummary(before, after, [processed.delta]);
    const drift = await this.detectContextDrift(signal.learnerId);

    await this.emit(CONTEXT_EVENT_TOPICS.SIGNAL_INGESTED, {
      learnerId: signal.learnerId,
      signal,
      delta: processed.delta,
      contradictionScore: processed.contradictionScore,
      version: after.version,
    });

    await this.emit(CONTEXT_EVENT_TOPICS.UPDATED, {
      learnerId: signal.learnerId,
      version: after.version,
      reason: processed.delta.reason,
      adaptation,
    });

    if (processed.isPivotSignal || drift.driftDetected) {
      await this.emit(CONTEXT_EVENT_TOPICS.PIVOT_DETECTED, {
        learnerId: signal.learnerId,
        trigger: signal.signalId,
        isPivotSignal: processed.isPivotSignal,
        drift,
      });
    }

    return {
      snapshot: after,
      previousSnapshot: before,
      delta: processed.delta,
      processed,
      adaptation,
      drift,
    };
  }

  /**
   * Appends a FeedbackEvent, adapts preferences/interests/mastery dynamically,
   * persists the updated snapshot, checks drift, and emits bus events.
   */
  async ingestFeedback(
    feedback: FeedbackEvent,
    options?: FeedbackProcessorOptions
  ): Promise<FeedbackIngestionResult> {
    const before = await this.getOrCreateContext(feedback.learnerId);
    await this.adapter.appendFeedback(feedback);

    const mergedOptions: FeedbackProcessorOptions = {
      ...this.feedbackProcessorOptions,
      ...options,
    };
    const processed = processFeedbackEvent(before, feedback, mergedOptions);
    const after = await this.adapter.applyDelta(processed.delta);

    const adaptation = this.getAdaptationSummary(before, after, [processed.delta]);
    const drift = await this.detectContextDrift(feedback.learnerId);

    await this.emit(CONTEXT_EVENT_TOPICS.FEEDBACK_INGESTED, {
      learnerId: feedback.learnerId,
      feedback,
      normalizedValence: processed.normalizedValence,
      delta: processed.delta,
      version: after.version,
    });

    await this.emit(CONTEXT_EVENT_TOPICS.UPDATED, {
      learnerId: feedback.learnerId,
      version: after.version,
      reason: processed.delta.reason,
      adaptation,
    });

    if (drift.driftDetected) {
      await this.emit(CONTEXT_EVENT_TOPICS.PIVOT_DETECTED, {
        learnerId: feedback.learnerId,
        trigger: feedback.feedbackId,
        isPivotSignal: false,
        drift,
      });
    }

    return {
      snapshot: after,
      previousSnapshot: before,
      delta: processed.delta,
      processed,
      adaptation,
      drift,
    };
  }

  /**
   * Applies an explicit ContextDelta to the learner's persisted snapshot.
   */
  async applyDelta(delta: ContextDelta): Promise<StudentContextSnapshot> {
    const after = await this.adapter.applyDelta(delta);
    await this.emit(CONTEXT_EVENT_TOPICS.UPDATED, {
      learnerId: delta.learnerId,
      version: after.version,
      reason: delta.reason,
      delta,
    });
    return after;
  }

  /**
   * Updates the learner's active ConstraintSet rules and optional limits.
   */
  async updateConstraints(
    learnerId: string,
    rules: readonly ConstraintRule[],
    limits?: Record<string, unknown>
  ): Promise<StudentContextSnapshot> {
    const current = await this.getOrCreateContext(learnerId);
    const now = new Date().toISOString();

    const nextLimits =
      limits !== undefined
        ? structuredClone(limits)
        : current.constraints.limits !== undefined
          ? structuredClone(current.constraints.limits)
          : undefined;

    const nextSnapshot: StudentContextSnapshot = {
      ...current,
      snapshotId: randomUUID(),
      version: current.version + 1,
      constraints: {
        rules: rules.map((r) => structuredClone(r)),
        ...(nextLimits !== undefined ? { limits: nextLimits } : {}),
        updatedAt: now,
      },
      capturedAt: now,
    };

    await this.adapter.saveSnapshot(nextSnapshot);
    await this.emit(CONTEXT_EVENT_TOPICS.UPDATED, {
      learnerId,
      version: nextSnapshot.version,
      reason: 'constraints_updated',
      ruleCount: rules.length,
    });

    return nextSnapshot;
  }

  /**
   * Replaces the learner's active objectives with priority validation.
   */
  async setObjectives(
    learnerId: string,
    objectives: readonly LearnerObjective[]
  ): Promise<StudentContextSnapshot> {
    const current = await this.getOrCreateContext(learnerId);
    const now = new Date().toISOString();

    const nextObjectives: LearnerObjective[] = objectives.map((obj) => ({
      ...obj,
      priority: clampUnit(obj.priority, 0.5),
      ...(obj.tags ? { tags: [...obj.tags] } : {}),
    }));

    const nextSnapshot: StudentContextSnapshot = {
      ...current,
      snapshotId: randomUUID(),
      version: current.version + 1,
      profile: {
        ...current.profile,
        objectives: nextObjectives,
        updatedAt: now,
      },
      capturedAt: now,
    };

    await this.adapter.saveSnapshot(nextSnapshot);
    await this.emit(CONTEXT_EVENT_TOPICS.UPDATED, {
      learnerId,
      version: nextSnapshot.version,
      reason: 'objectives_updated',
      objectiveCount: nextObjectives.length,
    });

    return nextSnapshot;
  }

  /**
   * Detects learner pivots or distributional shifts across snapshots.
   */
  async detectContextDrift(
    learnerId: string,
    options: DriftDetectionOptions = {}
  ): Promise<ContextDriftReport> {
    const threshold = clampUnit(options.threshold ?? this.driftThreshold);
    const current = await this.adapter.loadSnapshot(learnerId);
    if (!current) {
      return {
        learnerId,
        driftDetected: false,
        driftScore: 0,
        interestShift: 0,
        preferenceShift: 0,
        tagChurn: 0,
        objectiveShift: 0,
        topGainedInterests: [],
        topDecayedInterests: [],
        comparedVersions: { from: 0, to: 0 },
        reason: 'No snapshot found for learner.',
      };
    }

    let baseline = options.baselineSnapshot;
    if (!baseline && hasSnapshotHistory(this.adapter)) {
      const lookback = options.lookbackSnapshots ?? 10;
      const history = await this.adapter.listSnapshotHistory(learnerId, { limit: lookback + 1 });
      if (history.length >= 2) {
        baseline = history[0];
      }
    }
    if (!baseline) {
      baseline = this.fallbackBaselines.get(learnerId) ?? current;
    }

    const interestShift = cosineShift(baseline.profile.interestScores, current.profile.interestScores);

    // Combine top-level preference weights and any shared dimensions
    let preferenceShift = cosineShift(
      baseline.profile.preferences.weights,
      current.profile.preferences.weights
    );
    const baseDims = baseline.profile.preferences.dimensions ?? {};
    const currDims = current.profile.preferences.dimensions ?? {};
    const dimNames = new Set([...Object.keys(baseDims), ...Object.keys(currDims)]);
    if (dimNames.size > 0) {
      let dimShiftSum = 0;
      for (const dim of dimNames) {
        dimShiftSum += cosineShift(baseDims[dim] ?? {}, currDims[dim] ?? {});
      }
      const avgDimShift = dimShiftSum / dimNames.size;
      preferenceShift = clampUnit(
        Object.keys(current.profile.preferences.weights).length > 0
          ? preferenceShift * 0.5 + avgDimShift * 0.5
          : avgDimShift
      );
    }

    const tagChurn = jaccardChurn(baseline.profile.tags, current.profile.tags);
    const objectiveShift = jaccardChurn(
      baseline.profile.objectives.map((o) => o.id),
      current.profile.objectives.map((o) => o.id)
    );

    const recentPivotBoost = current.recentSignals.some(
      (s) => s.kind === 'pivot' || s.metadata?.pivot === true
    )
      ? 0.25
      : 0;

    const driftScore = clampUnit(
      interestShift * 0.55 +
        preferenceShift * 0.25 +
        tagChurn * 0.12 +
        objectiveShift * 0.08 +
        recentPivotBoost
    );

    const interestDiff = computeMapDiff(
      baseline.profile.interestScores,
      current.profile.interestScores
    );
    const sortedDiffs = Object.entries(interestDiff).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    const topGainedInterests = sortedDiffs
      .filter(([, delta]) => delta > 0)
      .slice(0, 5)
      .map(([key]) => key);
    const topDecayedInterests = sortedDiffs
      .filter(([, delta]) => delta < 0)
      .slice(0, 5)
      .map(([key]) => key);

    const driftDetected = driftScore >= threshold;
    const reason = driftDetected
      ? `Context drift detected (score=${driftScore.toFixed(3)} >= ${threshold.toFixed(2)}; interestShift=${interestShift.toFixed(2)}, preferenceShift=${preferenceShift.toFixed(2)}).`
      : `Context stable (score=${driftScore.toFixed(3)} < ${threshold.toFixed(2)}).`;

    return {
      learnerId,
      driftDetected,
      driftScore,
      interestShift,
      preferenceShift,
      tagChurn,
      objectiveShift,
      topGainedInterests,
      topDecayedInterests,
      comparedVersions: {
        from: baseline.version,
        to: current.version,
      },
      reason,
    };
  }

  /**
   * Computes a structured AdaptationReport summarizing shifts between two snapshots.
   */
  getAdaptationSummary(
    before: StudentContextSnapshot,
    after: StudentContextSnapshot,
    appliedDeltas: readonly ContextDelta[] = []
  ): AdaptationReport {
    const weightShifts: Record<string, WeightMap> = {};
    const notes: string[] = [];

    const masteryDiff = computeMapDiff(before.profile.masteryScores, after.profile.masteryScores);
    if (Object.keys(masteryDiff).length > 0) {
      weightShifts.mastery = masteryDiff;
      notes.push(`Mastery updated across ${Object.keys(masteryDiff).length} concept(s).`);
    }

    const interestDiff = computeMapDiff(before.profile.interestScores, after.profile.interestScores);
    if (Object.keys(interestDiff).length > 0) {
      weightShifts.interest = interestDiff;
      notes.push(`Interest updated across ${Object.keys(interestDiff).length} topic(s).`);
    }

    const prefDiff = computeMapDiff(
      before.profile.preferences.weights,
      after.profile.preferences.weights
    );
    if (Object.keys(prefDiff).length > 0) {
      weightShifts.preferences = prefDiff;
      notes.push(`Top-level preference weights shifted across ${Object.keys(prefDiff).length} key(s).`);
    }

    const beforeDims = before.profile.preferences.dimensions ?? {};
    const afterDims = after.profile.preferences.dimensions ?? {};
    const allDims = new Set([...Object.keys(beforeDims), ...Object.keys(afterDims)]);
    for (const dim of allDims) {
      const dimDiff = computeMapDiff(beforeDims[dim] ?? {}, afterDims[dim] ?? {});
      if (Object.keys(dimDiff).length > 0) {
        weightShifts[`dimension:${dim}`] = dimDiff;
        notes.push(`Dimension "${dim}" weights shifted across ${Object.keys(dimDiff).length} option(s).`);
      }
    }

    const uncertaintyDelta =
      after.profile.preferences.uncertainty - before.profile.preferences.uncertainty;
    if (Math.abs(uncertaintyDelta) > 1e-6) {
      notes.push(
        uncertaintyDelta > 0
          ? `Epistemic uncertainty increased by +${uncertaintyDelta.toFixed(3)}.`
          : `Epistemic uncertainty decreased by ${uncertaintyDelta.toFixed(3)}.`
      );
    }

    return {
      learnerId: after.learnerId,
      snapshotVersionBefore: before.version,
      snapshotVersionAfter: after.version,
      appliedDeltas,
      weightShifts,
      uncertaintyDelta,
      notes,
    };
  }

  private async emit<TPayload>(topic: string, payload: TPayload): Promise<void> {
    if (!this.eventBus) {
      return;
    }
    await this.eventBus.emit(topic, this.sourceId, payload);
  }
}
