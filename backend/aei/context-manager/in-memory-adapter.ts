/**
 * Nexora AEI — In-Memory Context Persistence Adapter
 *
 * Provides versioned snapshot storage, optimistic concurrency checks,
 * atomic ContextDelta merges, and bounded signal/feedback logs per learner.
 */

import { randomUUID } from 'node:crypto';
import { clampUnit, normalizeWeights } from '../intelligence-interface/index.ts';
import type {
  ConstraintRule,
  ContextDelta,
  ContextPersistenceAdapter,
  ContextQueryOptions,
  DynamicPreferenceWeights,
  FeedbackEvent,
  LearnerProfile,
  LearningSignal,
  MetadataMap,
  StudentContextSnapshot,
  TagScoreMap,
  UnitInterval,
  WeightMap,
} from '../intelligence-interface/index.ts';

export interface InMemoryContextAdapterOptions {
  readonly adapterId?: string;
  /** Maximum versioned snapshots retained per learner for drift inspection (default: 50). */
  readonly maxSnapshotsPerLearner?: number;
  /** Maximum learning signals retained per learner (default: 500). */
  readonly maxSignalsPerLearner?: number;
  /** Maximum feedback events retained per learner (default: 500). */
  readonly maxFeedbackPerLearner?: number;
  /** Number of recent signals/feedback embedded in each snapshot (default: 25). */
  readonly recentWindowSize?: number;
}

/**
 * Extended ContextDelta accepted by InMemoryContextPersistenceAdapter while
 * remaining 100% assignable to the base ContextDelta contract.
 */
export interface CalibratedContextDelta extends ContextDelta {
  readonly preferenceConfidence?: UnitInterval;
  readonly preferenceUncertainty?: UnitInterval;
  readonly recentSignal?: LearningSignal;
  readonly recentFeedback?: FeedbackEvent;
}

export class ContextVersionConflictError extends Error {
  readonly learnerId: string;
  readonly expectedVersion: number;
  readonly actualVersion: number;

  constructor(learnerId: string, expectedVersion: number, actualVersion: number) {
    super(
      `Context version conflict for learner "${learnerId}": expected version ${expectedVersion}, actual version ${actualVersion}.`
    );
    this.name = 'ContextVersionConflictError';
    this.learnerId = learnerId;
    this.expectedVersion = expectedVersion;
    this.actualVersion = actualVersion;
  }
}

interface LearnerStorage {
  snapshots: StudentContextSnapshot[];
  signals: LearningSignal[];
  feedback: FeedbackEvent[];
}

function cloneValue<T>(value: T): T {
  return structuredClone(value);
}

function assertNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError(`${fieldName} must be a non-empty string.`);
  }
  return value.trim();
}

function validateQueryOptions(options: ContextQueryOptions | undefined): {
  readonly sinceMs?: number;
  readonly limit?: number;
} {
  if (!options) {
    return {};
  }
  let sinceMs: number | undefined;
  if (options.since !== undefined) {
    sinceMs = Date.parse(options.since);
    if (Number.isNaN(sinceMs)) {
      throw new TypeError(`Invalid 'since' ISO timestamp: ${options.since}`);
    }
  }
  if (options.limit !== undefined) {
    if (!Number.isInteger(options.limit) || options.limit < 0) {
      throw new RangeError(`Query 'limit' must be a non-negative integer, received: ${options.limit}.`);
    }
  }
  return { sinceMs, limit: options.limit };
}

function filterTimestampedEntries<T extends { readonly timestamp: string }>(
  entries: readonly T[],
  options?: ContextQueryOptions
): readonly T[] {
  const { sinceMs, limit } = validateQueryOptions(options);
  let filtered = entries;
  if (sinceMs !== undefined) {
    filtered = entries.filter((entry) => Date.parse(entry.timestamp) >= sinceMs);
  }
  if (limit !== undefined) {
    filtered = limit === 0 ? [] : filtered.slice(-limit);
  }
  return filtered.map((entry) => cloneValue(entry));
}

function applyScoreDeltas(base: TagScoreMap, deltas: WeightMap | undefined): TagScoreMap {
  if (!deltas) {
    return { ...base };
  }
  const next: Record<string, UnitInterval> = { ...base };
  for (const [key, rawDelta] of Object.entries(deltas)) {
    if (key.trim().length === 0 || typeof rawDelta !== 'number' || !Number.isFinite(rawDelta)) {
      continue;
    }
    const current = next[key] ?? 0;
    next[key] = clampUnit(current + rawDelta);
  }
  return next;
}

function applyWeightMapDelta(current: WeightMap, deltas: WeightMap): WeightMap {
  const next: Record<string, number> = { ...current };
  for (const [key, rawDelta] of Object.entries(deltas)) {
    if (key.trim().length === 0 || typeof rawDelta !== 'number' || !Number.isFinite(rawDelta)) {
      continue;
    }
    const baseline = next[key] ?? (Object.keys(next).length === 0 ? 0.5 : 0);
    next[key] = Math.max(0, baseline + rawDelta);
  }
  return normalizeWeights(next, { allowEmpty: true });
}

function mergePreferenceDeltas(
  current: DynamicPreferenceWeights,
  preferenceDeltas: Record<string, WeightMap> | undefined,
  timestamp: string,
  confidenceOverride?: UnitInterval,
  uncertaintyOverride?: UnitInterval
): DynamicPreferenceWeights {
  let nextWeights: WeightMap = { ...current.weights };
  const nextDimensions: Record<string, WeightMap> = {};
  if (current.dimensions) {
    for (const [dim, map] of Object.entries(current.dimensions)) {
      nextDimensions[dim] = { ...map };
    }
  }

  if (preferenceDeltas) {
    const existingDimNames = new Set(Object.keys(nextDimensions));
    const weightsTrackDimensions =
      Object.keys(nextWeights).length === 0 ||
      Object.keys(nextWeights).every((k) => existingDimNames.has(k) || k in preferenceDeltas);

    for (const [dimKey, deltaMap] of Object.entries(preferenceDeltas)) {
      if (dimKey === 'weights') {
        nextWeights = applyWeightMapDelta(nextWeights, deltaMap);
        continue;
      }

      const prevDimMap = nextDimensions[dimKey] ?? {};
      nextDimensions[dimKey] = applyWeightMapDelta(prevDimMap, deltaMap);

      if (dimKey in nextWeights || weightsTrackDimensions) {
        let salienceDelta = 0;
        for (const val of Object.values(deltaMap)) {
          if (typeof val === 'number' && Number.isFinite(val)) {
            salienceDelta += Math.abs(val) * 0.25;
          }
        }
        if (salienceDelta > 0 || !(dimKey in nextWeights)) {
          const currentDimWeight = nextWeights[dimKey] ?? (Object.keys(nextWeights).length === 0 ? 1 : 0.2);
          nextWeights[dimKey] = Math.max(0, currentDimWeight + salienceDelta);
          nextWeights = normalizeWeights(nextWeights, { allowEmpty: true });
        }
      }
    }
  }

  return {
    weights: nextWeights,
    ...(Object.keys(nextDimensions).length > 0 ? { dimensions: nextDimensions } : {}),
    confidence: confidenceOverride !== undefined ? clampUnit(confidenceOverride) : current.confidence,
    uncertainty: uncertaintyOverride !== undefined ? clampUnit(uncertaintyOverride) : current.uncertainty,
    updatedAt: timestamp,
  };
}

function mergeConstraintRules(
  existing: readonly ConstraintRule[],
  updates: readonly ConstraintRule[] | undefined
): readonly ConstraintRule[] {
  if (!updates || updates.length === 0) {
    return existing.map((rule) => cloneValue(rule));
  }
  const byId = new Map<string, ConstraintRule>();
  for (const rule of existing) {
    byId.set(rule.id, cloneValue(rule));
  }
  for (const rule of updates) {
    byId.set(rule.id, cloneValue(rule));
  }
  return Array.from(byId.values());
}

function mergeTags(
  existing: readonly string[],
  addTags: readonly string[] | undefined,
  removeTags: readonly string[] | undefined
): readonly string[] {
  const removeSet = new Set(removeTags ?? []);
  const result: string[] = [];
  const seen = new Set<string>();

  for (const tag of existing) {
    if (!removeSet.has(tag) && !seen.has(tag)) {
      seen.add(tag);
      result.push(tag);
    }
  }
  if (addTags) {
    for (const tag of addTags) {
      if (tag.trim().length > 0 && !seen.has(tag)) {
        seen.add(tag);
        result.push(tag);
      }
    }
  }
  return result;
}

export class InMemoryContextPersistenceAdapter implements ContextPersistenceAdapter {
  readonly adapterId: string;
  private readonly maxSnapshotsPerLearner: number;
  private readonly maxSignalsPerLearner: number;
  private readonly maxFeedbackPerLearner: number;
  private readonly recentWindowSize: number;
  private readonly learners: Map<string, LearnerStorage> = new Map();

  constructor(options: InMemoryContextAdapterOptions = {}) {
    this.adapterId = options.adapterId ?? 'in-memory-context-adapter';
    this.maxSnapshotsPerLearner = options.maxSnapshotsPerLearner ?? 50;
    this.maxSignalsPerLearner = options.maxSignalsPerLearner ?? 500;
    this.maxFeedbackPerLearner = options.maxFeedbackPerLearner ?? 500;
    this.recentWindowSize = options.recentWindowSize ?? 25;

    if (!Number.isInteger(this.maxSnapshotsPerLearner) || this.maxSnapshotsPerLearner < 1) {
      throw new RangeError('maxSnapshotsPerLearner must be a positive integer.');
    }
    if (!Number.isInteger(this.maxSignalsPerLearner) || this.maxSignalsPerLearner < 0) {
      throw new RangeError('maxSignalsPerLearner must be a non-negative integer.');
    }
    if (!Number.isInteger(this.maxFeedbackPerLearner) || this.maxFeedbackPerLearner < 0) {
      throw new RangeError('maxFeedbackPerLearner must be a non-negative integer.');
    }
    if (!Number.isInteger(this.recentWindowSize) || this.recentWindowSize < 0) {
      throw new RangeError('recentWindowSize must be a non-negative integer.');
    }
  }

  async loadSnapshot(learnerId: string): Promise<StudentContextSnapshot | null> {
    const id = assertNonEmptyString(learnerId, 'learnerId');
    const storage = this.learners.get(id);
    if (!storage || storage.snapshots.length === 0) {
      return null;
    }
    const latest = storage.snapshots[storage.snapshots.length - 1];
    return cloneValue(latest);
  }

  async saveSnapshot(snapshot: StudentContextSnapshot): Promise<void> {
    const learnerId = assertNonEmptyString(snapshot.learnerId, 'snapshot.learnerId');
    if (!Number.isInteger(snapshot.version) || snapshot.version < 1) {
      throw new RangeError(`snapshot.version must be an integer >= 1, received: ${snapshot.version}.`);
    }

    const storage = this.getOrCreateStorage(learnerId);
    const current = storage.snapshots[storage.snapshots.length - 1];
    if (current && snapshot.version <= current.version) {
      throw new ContextVersionConflictError(learnerId, current.version + 1, snapshot.version);
    }

    this.pushSnapshot(storage, cloneValue(snapshot));
  }

  async appendSignal(signal: LearningSignal): Promise<void> {
    const learnerId = assertNonEmptyString(signal.learnerId, 'signal.learnerId');
    assertNonEmptyString(signal.signalId, 'signal.signalId');
    const storage = this.getOrCreateStorage(learnerId);

    if (this.maxSignalsPerLearner > 0) {
      storage.signals.push(cloneValue(signal));
      if (storage.signals.length > this.maxSignalsPerLearner) {
        storage.signals.splice(0, storage.signals.length - this.maxSignalsPerLearner);
      }
    }
  }

  async appendFeedback(feedback: FeedbackEvent): Promise<void> {
    const learnerId = assertNonEmptyString(feedback.learnerId, 'feedback.learnerId');
    assertNonEmptyString(feedback.feedbackId, 'feedback.feedbackId');
    const storage = this.getOrCreateStorage(learnerId);

    if (this.maxFeedbackPerLearner > 0) {
      storage.feedback.push(cloneValue(feedback));
      if (storage.feedback.length > this.maxFeedbackPerLearner) {
        storage.feedback.splice(0, storage.feedback.length - this.maxFeedbackPerLearner);
      }
    }
  }

  async applyDelta(delta: ContextDelta): Promise<StudentContextSnapshot> {
    const learnerId = assertNonEmptyString(delta.learnerId, 'delta.learnerId');
    const storage = this.learners.get(learnerId);
    if (!storage || storage.snapshots.length === 0) {
      throw new Error(`Cannot apply delta: no snapshot exists for learner "${learnerId}".`);
    }

    const current = storage.snapshots[storage.snapshots.length - 1];
    if (delta.baseVersion !== undefined && delta.baseVersion !== current.version) {
      throw new ContextVersionConflictError(learnerId, delta.baseVersion, current.version);
    }

    const calibrated = delta as CalibratedContextDelta;
    const timestamp = delta.timestamp || new Date().toISOString();

    const nextPreferences = mergePreferenceDeltas(
      current.profile.preferences,
      delta.preferenceDeltas,
      timestamp,
      calibrated.preferenceConfidence,
      calibrated.preferenceUncertainty
    );

    const nextProfile: LearnerProfile = {
      ...cloneValue(current.profile),
      tags: mergeTags(current.profile.tags, delta.addTags, delta.removeTags),
      masteryScores: applyScoreDeltas(current.profile.masteryScores, delta.masteryDeltas),
      interestScores: applyScoreDeltas(current.profile.interestScores, delta.interestDeltas),
      preferences: nextPreferences,
      updatedAt: timestamp,
    };

    const nextConstraints =
      delta.constraintUpdates && delta.constraintUpdates.length > 0
        ? {
            rules: mergeConstraintRules(current.constraints.rules, delta.constraintUpdates),
            ...(current.constraints.limits !== undefined
              ? { limits: cloneValue(current.constraints.limits) }
              : {}),
            updatedAt: timestamp,
          }
        : cloneValue(current.constraints);

    const nextSessionState: MetadataMap = {
      ...cloneValue(current.sessionState),
      ...(delta.sessionPatch ? cloneValue(delta.sessionPatch) : {}),
    };

    let nextRecentSignals = current.recentSignals.map((s) => cloneValue(s));
    if (calibrated.recentSignal) {
      nextRecentSignals.push(cloneValue(calibrated.recentSignal));
      if (this.recentWindowSize === 0) {
        nextRecentSignals = [];
      } else if (nextRecentSignals.length > this.recentWindowSize) {
        nextRecentSignals = nextRecentSignals.slice(-this.recentWindowSize);
      }
    }

    let nextRecentFeedback = current.recentFeedback.map((f) => cloneValue(f));
    if (calibrated.recentFeedback) {
      nextRecentFeedback.push(cloneValue(calibrated.recentFeedback));
      if (this.recentWindowSize === 0) {
        nextRecentFeedback = [];
      } else if (nextRecentFeedback.length > this.recentWindowSize) {
        nextRecentFeedback = nextRecentFeedback.slice(-this.recentWindowSize);
      }
    }

    const blendedConfidence = clampUnit(
      current.confidence * 0.65 + clampUnit(delta.confidence, current.confidence) * 0.35
    );

    const nextSnapshot: StudentContextSnapshot = {
      snapshotId: randomUUID(),
      learnerId,
      version: current.version + 1,
      profile: nextProfile,
      constraints: nextConstraints,
      recentSignals: nextRecentSignals,
      recentFeedback: nextRecentFeedback,
      sessionState: nextSessionState,
      confidence: calibrated.preferenceConfidence !== undefined
        ? clampUnit((blendedConfidence + calibrated.preferenceConfidence) / 2)
        : blendedConfidence,
      capturedAt: timestamp,
    };

    this.pushSnapshot(storage, nextSnapshot);
    return cloneValue(nextSnapshot);
  }

  async listSignals(
    learnerId: string,
    options?: ContextQueryOptions
  ): Promise<readonly LearningSignal[]> {
    const id = assertNonEmptyString(learnerId, 'learnerId');
    const storage = this.learners.get(id);
    if (!storage) {
      validateQueryOptions(options);
      return [];
    }
    return filterTimestampedEntries(storage.signals, options);
  }

  async listFeedback(
    learnerId: string,
    options?: ContextQueryOptions
  ): Promise<readonly FeedbackEvent[]> {
    const id = assertNonEmptyString(learnerId, 'learnerId');
    const storage = this.learners.get(id);
    if (!storage) {
      validateQueryOptions(options);
      return [];
    }
    return filterTimestampedEntries(storage.feedback, options);
  }

  /**
   * Returns bounded chronological snapshot history for a learner (used for drift analysis).
   */
  async listSnapshotHistory(
    learnerId: string,
    options?: ContextQueryOptions
  ): Promise<readonly StudentContextSnapshot[]> {
    const id = assertNonEmptyString(learnerId, 'learnerId');
    const storage = this.learners.get(id);
    if (!storage) {
      validateQueryOptions(options);
      return [];
    }
    const { sinceMs, limit } = validateQueryOptions(options);
    let filtered = storage.snapshots;
    if (sinceMs !== undefined) {
      filtered = filtered.filter((snap) => Date.parse(snap.capturedAt) >= sinceMs);
    }
    if (limit !== undefined) {
      filtered = limit === 0 ? [] : filtered.slice(-limit);
    }
    return filtered.map((snap) => cloneValue(snap));
  }

  private getOrCreateStorage(learnerId: string): LearnerStorage {
    let storage = this.learners.get(learnerId);
    if (!storage) {
      storage = {
        snapshots: [],
        signals: [],
        feedback: [],
      };
      this.learners.set(learnerId, storage);
    }
    return storage;
  }

  private pushSnapshot(storage: LearnerStorage, snapshot: StudentContextSnapshot): void {
    storage.snapshots.push(snapshot);
    if (storage.snapshots.length > this.maxSnapshotsPerLearner) {
      storage.snapshots.splice(0, storage.snapshots.length - this.maxSnapshotsPerLearner);
    }
  }
}
