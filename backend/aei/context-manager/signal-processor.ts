/**
 * Nexora AEI — Adaptive Signal Processor & Constraint Evaluator
 *
 * Pure, domain-agnostic adaptive learning mechanics:
 * - Exponential half-life time decay for stale interests, mastery, and preferences
 * - EMA / Bayesian confidence weighting and epistemic uncertainty adjustment for signals
 * - Dynamic preference, interest, and mastery weight adaptation from feedback
 * - General-purpose ConstraintRule evaluation across all CONSTRAINT_OPERATORS
 */

import { randomUUID } from 'node:crypto';
import {
  CONSTRAINT_OPERATORS,
  clampUnit,
  normalizeWeights,
} from '../intelligence-interface/index.ts';
import type {
  ConstraintRule,
  ConstraintSet,
  FeedbackEvent,
  LearnerProfile,
  LearningSignal,
  MetadataMap,
  StudentContextSnapshot,
  UnitInterval,
  WeightMap,
} from '../intelligence-interface/index.ts';
import type { CalibratedContextDelta } from './in-memory-adapter.ts';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Time Decay
// ---------------------------------------------------------------------------

export interface TimeDecayOptions {
  /** Reference ISO timestamp or epoch ms (default: Date.now()). */
  readonly now?: string | number;
  /** Convenience base half-life in ms for interests (default: 7 days). */
  readonly halfLifeMs?: number;
  /** Half-life in ms for interestScores (overrides halfLifeMs). */
  readonly interestHalfLifeMs?: number;
  /** Half-life in ms for masteryScores (default: 90 days, or 12x halfLifeMs). */
  readonly masteryHalfLifeMs?: number;
  /** Half-life in ms for preference weights decaying toward uniform (default: 30 days, or 4x halfLifeMs). */
  readonly preferenceHalfLifeMs?: number;
  /** Half-life in ms for confidence decay during inactivity (default: 30 days). */
  readonly confidenceHalfLifeMs?: number;
  /** Confidence-based retention factor [0, 1] protecting high-confidence mastery (default: 0.75). */
  readonly masteryConfidenceRetention?: UnitInterval;
  /** Optional per-key last-observed ISO timestamps for interest keys. */
  readonly interestTimestamps?: Readonly<Record<string, string>>;
  /** Optional per-key last-observed ISO timestamps for mastery keys. */
  readonly masteryTimestamps?: Readonly<Record<string, string>>;
  /** Recent signals used to infer per-target recency so fresh targets are preserved. */
  readonly recentSignals?: readonly LearningSignal[];
}

function toEpochMs(value: string | number | undefined, fallbackMs: number): number {
  if (value === undefined) {
    return fallbackMs;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new RangeError(`Expected finite epoch timestamp, received: ${value}.`);
    }
    return value;
  }
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    throw new TypeError(`Invalid ISO timestamp: ${value}.`);
  }
  return parsed;
}

function buildTargetTimestampMap(
  recentSignals: readonly LearningSignal[] | undefined,
  explicit?: Readonly<Record<string, string>>
): Record<string, number> {
  const result: Record<string, number> = {};
  if (explicit) {
    for (const [key, iso] of Object.entries(explicit)) {
      const ms = Date.parse(iso);
      if (!Number.isNaN(ms)) {
        result[key] = ms;
      }
    }
  }
  if (recentSignals) {
    for (const signal of recentSignals) {
      const ms = Date.parse(signal.timestamp);
      if (Number.isNaN(ms)) {
        continue;
      }
      for (const targetId of signal.targetIds) {
        if (result[targetId] === undefined || ms > result[targetId]) {
          result[targetId] = ms;
        }
      }
      for (const obsKey of Object.keys(signal.observations)) {
        if (result[obsKey] === undefined || ms > result[obsKey]) {
          result[obsKey] = ms;
        }
      }
    }
  }
  return result;
}

function decayFactor(elapsedMs: number, halfLifeMs: number): number {
  if (elapsedMs <= 0 || halfLifeMs <= 0) {
    return elapsedMs <= 0 ? 1 : 0;
  }
  return Math.pow(0.5, elapsedMs / halfLifeMs);
}

function decayWeightMapTowardUniform(weights: WeightMap, factor: number): WeightMap {
  const keys = Object.keys(weights);
  if (keys.length === 0) {
    return {};
  }
  const uniform = 1 / keys.length;
  const decayed: Record<string, number> = {};
  for (const key of keys) {
    const val = weights[key] ?? uniform;
    decayed[key] = Math.max(0, uniform + (val - uniform) * factor);
  }
  return normalizeWeights(decayed, { allowEmpty: true });
}

/**
 * Applies exponential half-life time decay to stale interestScores, masteryScores,
 * and preference weights without mutating the input profile.
 */
export function applyTimeDecay(
  profile: LearnerProfile,
  options: TimeDecayOptions = {}
): LearnerProfile {
  const nowMs = toEpochMs(options.now, Date.now());
  const baseHalfLife = options.halfLifeMs ?? 7 * MS_PER_DAY;
  const interestHalfLifeMs = options.interestHalfLifeMs ?? baseHalfLife;
  const masteryHalfLifeMs = options.masteryHalfLifeMs ?? (options.halfLifeMs !== undefined ? baseHalfLife * 12 : 90 * MS_PER_DAY);
  const preferenceHalfLifeMs = options.preferenceHalfLifeMs ?? (options.halfLifeMs !== undefined ? baseHalfLife * 4 : 30 * MS_PER_DAY);
  const confidenceHalfLifeMs = options.confidenceHalfLifeMs ?? (options.halfLifeMs !== undefined ? baseHalfLife * 4 : 30 * MS_PER_DAY);
  const retentionStrength = clampUnit(options.masteryConfidenceRetention ?? 0.75);

  const profileUpdatedMs = toEpochMs(profile.updatedAt, nowMs);
  const prefUpdatedMs = toEpochMs(profile.preferences.updatedAt, profileUpdatedMs);
  const prefElapsedMs = Math.max(0, nowMs - prefUpdatedMs);

  const interestTsMap = buildTargetTimestampMap(options.recentSignals, options.interestTimestamps);
  const masteryTsMap = buildTargetTimestampMap(options.recentSignals, options.masteryTimestamps);

  const nextInterestScores: Record<string, UnitInterval> = {};
  for (const [key, score] of Object.entries(profile.interestScores)) {
    const keyMs = interestTsMap[key] ?? profileUpdatedMs;
    const elapsedMs = Math.max(0, nowMs - keyMs);
    nextInterestScores[key] = clampUnit(score * decayFactor(elapsedMs, interestHalfLifeMs));
  }

  // High-confidence mastery decays much slower and retains a confidence-weighted floor.
  const confidence = clampUnit(profile.preferences.confidence);
  const effectiveMasteryHalfLife = masteryHalfLifeMs * (1 + confidence * 3);
  const nextMasteryScores: Record<string, UnitInterval> = {};
  for (const [key, score] of Object.entries(profile.masteryScores)) {
    const keyMs = masteryTsMap[key] ?? profileUpdatedMs;
    const elapsedMs = Math.max(0, nowMs - keyMs);
    const factor = decayFactor(elapsedMs, effectiveMasteryHalfLife);
    const floor = score * confidence * retentionStrength;
    const decayed = score * factor;
    nextMasteryScores[key] = clampUnit(Math.max(decayed, floor));
  }

  const prefFactor = decayFactor(prefElapsedMs, preferenceHalfLifeMs);
  const nextWeights = decayWeightMapTowardUniform(profile.preferences.weights, prefFactor);
  let nextDimensions: Record<string, WeightMap> | undefined;
  if (profile.preferences.dimensions) {
    nextDimensions = {};
    for (const [dim, map] of Object.entries(profile.preferences.dimensions)) {
      nextDimensions[dim] = decayWeightMapTowardUniform(map, prefFactor);
    }
  }

  const confFactor = decayFactor(prefElapsedMs, confidenceHalfLifeMs);
  const nextConfidence = clampUnit(profile.preferences.confidence * confFactor);
  const nextUncertainty = clampUnit(
    profile.preferences.uncertainty + (1 - profile.preferences.uncertainty) * (1 - confFactor) * 0.5
  );

  return {
    ...profile,
    tags: [...profile.tags],
    masteryScores: nextMasteryScores,
    interestScores: nextInterestScores,
    preferences: {
      weights: nextWeights,
      ...(nextDimensions ? { dimensions: nextDimensions } : {}),
      confidence: nextConfidence,
      uncertainty: nextUncertainty,
      updatedAt: profile.preferences.updatedAt,
    },
    objectives: profile.objectives.map((obj) => ({ ...obj, ...(obj.tags ? { tags: [...obj.tags] } : {}) })),
    attributes: structuredClone(profile.attributes),
  };
}

/**
 * Projects live time decay onto a full StudentContextSnapshot without mutating storage.
 */
export function applyTimeDecayToSnapshot(
  snapshot: StudentContextSnapshot,
  options: TimeDecayOptions = {}
): StudentContextSnapshot {
  const interestTs = (snapshot.sessionState.__interestTimestamps as Record<string, string> | undefined) ?? options.interestTimestamps;
  const masteryTs = (snapshot.sessionState.__masteryTimestamps as Record<string, string> | undefined) ?? options.masteryTimestamps;

  const decayedProfile = applyTimeDecay(snapshot.profile, {
    ...options,
    recentSignals: options.recentSignals ?? snapshot.recentSignals,
    interestTimestamps: interestTs,
    masteryTimestamps: masteryTs,
  });

  return {
    ...snapshot,
    profile: decayedProfile,
    confidence: clampUnit((snapshot.confidence + decayedProfile.preferences.confidence) / 2),
  };
}

// ---------------------------------------------------------------------------
// Signal Processing
// ---------------------------------------------------------------------------

export interface SignalKindProfile {
  readonly interestWeight: number;
  readonly masteryWeight: number;
  readonly defaultValence: number;
  readonly isNegative?: boolean;
  readonly isPivot?: boolean;
}

export interface SignalProcessorOptions {
  /** Base EMA learning rate in (0, 1] (default: 0.35). */
  readonly baseLearningRate?: number;
  /** Sensitivity to contradictory signals when updating epistemic uncertainty (default: 0.45). */
  readonly contradictionSensitivity?: number;
  /** Uncertainty reduction rate for consistent signals (default: 0.25). */
  readonly consistencyUncertaintyDecay?: number;
  /** Confidence gain rate for consistent signals (default: 0.2). */
  readonly confidenceGainRate?: number;
  /** Extensible per-kind signal kinematic profiles (no fixed domain lock-in). */
  readonly kindProfiles?: Readonly<Record<string, SignalKindProfile>>;
}

export interface ProcessedSignalResult {
  readonly delta: CalibratedContextDelta;
  readonly nextConfidence: UnitInterval;
  readonly nextUncertainty: UnitInterval;
  readonly contradictionScore: UnitInterval;
  readonly isPivotSignal: boolean;
  readonly notes: readonly string[];
}

const DEFAULT_SIGNAL_KIND_PROFILES: Readonly<Record<string, SignalKindProfile>> = {
  dwell: { interestWeight: 0.85, masteryWeight: 0.15, defaultValence: 1 },
  assessment: { interestWeight: 0.25, masteryWeight: 1.0, defaultValence: 1 },
  skip: { interestWeight: 0.9, masteryWeight: 0.05, defaultValence: -1, isNegative: true },
  goal_update: { interestWeight: 1.0, masteryWeight: 0.1, defaultValence: 1 },
  pivot: { interestWeight: 1.0, masteryWeight: 0.1, defaultValence: 1, isPivot: true },
};

const GENERIC_SIGNAL_PROFILE: SignalKindProfile = {
  interestWeight: 0.6,
  masteryWeight: 0.4,
  defaultValence: 1,
};

function resolveObservationTarget(
  observations: WeightMap,
  targetId: string,
  channel: 'interest' | 'mastery',
  defaultVal: number
): number | undefined {
  const prefixed = observations[`${channel}:${targetId}`];
  if (typeof prefixed === 'number' && Number.isFinite(prefixed)) {
    return prefixed;
  }
  const direct = observations[targetId];
  if (typeof direct === 'number' && Number.isFinite(direct)) {
    return direct;
  }
  const generic = observations[channel] ?? observations.score ?? observations.engagement;
  if (typeof generic === 'number' && Number.isFinite(generic)) {
    return generic;
  }
  return defaultVal;
}

/**
 * Converts any LearningSignal into a calibrated ContextDelta using EMA / Bayesian
 * confidence weighting and epistemic uncertainty adjustment.
 */
export function processLearningSignal(
  snapshot: StudentContextSnapshot,
  signal: LearningSignal,
  options: SignalProcessorOptions = {}
): ProcessedSignalResult {
  const baseLr = clampUnit(options.baseLearningRate ?? 0.35);
  const contradictionSens = clampUnit(options.contradictionSensitivity ?? 0.45);
  const consistencyDecay = clampUnit(options.consistencyUncertaintyDecay ?? 0.25);
  const confGainRate = clampUnit(options.confidenceGainRate ?? 0.2);

  const customProfile = options.kindProfiles?.[signal.kind];
  const kindProfile = customProfile ?? DEFAULT_SIGNAL_KIND_PROFILES[signal.kind] ?? GENERIC_SIGNAL_PROFILE;

  const strength = clampUnit(signal.strength, 0.5);
  const signalConfidence = clampUnit(signal.confidence, 0.5);
  const signalWeight = strength * signalConfidence;

  const currentConfidence = clampUnit(snapshot.profile.preferences.confidence);
  const currentUncertainty = clampUnit(snapshot.profile.preferences.uncertainty);

  // Bayesian/Kalman-inspired adaptive gain: higher uncertainty increases responsiveness to strong evidence.
  const adaptiveGain = clampUnit(baseLr * signalWeight * (0.55 + 0.45 * currentUncertainty));

  const masteryDeltas: Record<string, number> = {};
  const interestDeltas: Record<string, number> = {};
  const preferenceDeltas: Record<string, Record<string, number>> = {};
  const addTags: string[] = [];
  const notes: string[] = [];

  let contradictionAccumulator = 0;
  let contradictionCount = 0;

  // Check contradictions with recent signals on overlapping targets
  const targetSet = new Set(signal.targetIds);
  for (const prev of snapshot.recentSignals) {
    if (!prev.targetIds.some((id) => targetSet.has(id))) {
      continue;
    }
    const prevProfile = options.kindProfiles?.[prev.kind] ?? DEFAULT_SIGNAL_KIND_PROFILES[prev.kind] ?? GENERIC_SIGNAL_PROFILE;
    const prevSign = prevProfile.isNegative ? -1 : 1;
    const currSign = kindProfile.isNegative ? -1 : 1;
    if (prevSign !== currSign) {
      contradictionAccumulator += 0.65 * clampUnit(prev.strength * prev.confidence);
      contradictionCount += 1;
    }
  }

  for (const targetId of signal.targetIds) {
    if (targetId.trim().length === 0) {
      continue;
    }

    // Interest adaptation
    const currInterest = snapshot.profile.interestScores[targetId];
    const defaultInterestTarget = kindProfile.isNegative
      ? Math.max(0, (currInterest ?? 0.3) * (1 - 0.7 * strength))
      : clampUnit(0.5 + 0.5 * strength);

    const observedInterest = resolveObservationTarget(
      signal.observations,
      targetId,
      'interest',
      defaultInterestTarget
    );

    if (observedInterest !== undefined && kindProfile.interestWeight > 0) {
      const targetVal = clampUnit(observedInterest);
      if (currInterest !== undefined) {
        const discrepancy = Math.abs(targetVal - currInterest);
        const directionConflict =
          (kindProfile.isNegative && currInterest >= 0.6) ||
          (!kindProfile.isNegative && targetVal <= 0.25 && currInterest >= 0.7);
        if (directionConflict || (kindProfile.isNegative && discrepancy > 0.4)) {
          contradictionAccumulator += clampUnit(discrepancy * (directionConflict ? 1.2 : 0.8));
          contradictionCount += 1;
        }
      }
      const pivotPull = kindProfile.isPivot ? Math.max(adaptiveGain, 0.55 * signalWeight) : adaptiveGain;
      const interestStep = pivotPull * kindProfile.interestWeight * (targetVal - (currInterest ?? 0));
      if (Math.abs(interestStep) > 1e-6) {
        interestDeltas[targetId] = interestStep;
      }
    }

    // Mastery adaptation
    const currMastery = snapshot.profile.masteryScores[targetId];
    const hasExplicitMasteryObs =
      signal.observations[`mastery:${targetId}`] !== undefined ||
      signal.observations.mastery !== undefined ||
      signal.observations.score !== undefined ||
      (kindProfile.masteryWeight >= 0.5 && signal.observations[targetId] !== undefined);

    if (hasExplicitMasteryObs || kindProfile.masteryWeight >= 0.5) {
      const defaultMasteryTarget = kindProfile.isNegative
        ? (currMastery ?? 0.5)
        : clampUnit(strength);
      const observedMastery = resolveObservationTarget(
        signal.observations,
        targetId,
        'mastery',
        defaultMasteryTarget
      );
      if (observedMastery !== undefined) {
        const targetVal = clampUnit(observedMastery);
        if (currMastery !== undefined) {
          const discrepancy = Math.abs(targetVal - currMastery);
          if (targetVal <= 0.35 && currMastery >= 0.7 && discrepancy > 0.45) {
            contradictionAccumulator += discrepancy * 0.75;
            contradictionCount += 1;
          }
        }
        const masteryStep = adaptiveGain * kindProfile.masteryWeight * (targetVal - (currMastery ?? 0));
        if (Math.abs(masteryStep) > 1e-6) {
          masteryDeltas[targetId] = masteryStep;
        }
      }
    }
  }

  // Handle open-ended observation keys (pref:<dim>:<key>, mastery:<id>, interest:<id>, or direct keys)
  for (const [obsKey, rawVal] of Object.entries(signal.observations)) {
    if (typeof rawVal !== 'number' || !Number.isFinite(rawVal)) {
      continue;
    }
    if (obsKey.startsWith('pref:') || obsKey.startsWith('preference:')) {
      const parts = obsKey.split(':');
      if (parts.length >= 3) {
        const dim = parts[1];
        const key = parts.slice(2).join(':');
        preferenceDeltas[dim] = preferenceDeltas[dim] ?? {};
        preferenceDeltas[dim][key] = rawVal * adaptiveGain;
      } else if (parts.length === 2) {
        preferenceDeltas.weights = preferenceDeltas.weights ?? {};
        preferenceDeltas.weights[parts[1]] = rawVal * adaptiveGain;
      }
    } else if (obsKey.startsWith('mastery:')) {
      const concept = obsKey.slice('mastery:'.length);
      if (!(concept in masteryDeltas)) {
        const curr = snapshot.profile.masteryScores[concept] ?? 0;
        masteryDeltas[concept] = adaptiveGain * (clampUnit(rawVal) - curr);
      }
    } else if (obsKey.startsWith('interest:')) {
      const topic = obsKey.slice('interest:'.length);
      if (!(topic in interestDeltas)) {
        const curr = snapshot.profile.interestScores[topic] ?? 0;
        const pivotPull = kindProfile.isPivot ? Math.max(adaptiveGain, 0.55 * signalWeight) : adaptiveGain;
        interestDeltas[topic] = pivotPull * (clampUnit(rawVal) - curr);
      }
    }
  }

  // Pivot signal gently attenuates competing high-interest topics not in targetIds
  const isPivotSignal = Boolean(kindProfile.isPivot) || signal.metadata?.pivot === true;
  if (isPivotSignal) {
    contradictionAccumulator += 0.75;
    contradictionCount += 1;
    notes.push(`Pivot signal detected toward [${signal.targetIds.join(', ')}].`);
    for (const [existingTopic, existingScore] of Object.entries(snapshot.profile.interestScores)) {
      if (!targetSet.has(existingTopic) && existingScore > 0.1) {
        const decayAmount = -existingScore * clampUnit(0.55 * strength);
        interestDeltas[existingTopic] = (interestDeltas[existingTopic] ?? 0) + decayAmount;
      }
    }
    for (const targetId of signal.targetIds) {
      if (targetId.trim().length > 0) {
        addTags.push(targetId);
      }
    }
  }

  const contradictionScore =
    contradictionCount > 0 ? clampUnit(contradictionAccumulator / contradictionCount) : 0;

  let nextUncertainty: UnitInterval;
  let nextConfidence: UnitInterval;

  if (contradictionScore > 0.25 || isPivotSignal) {
    const uncertaintyRise = contradictionScore * contradictionSens * Math.max(0.35, signalWeight);
    nextUncertainty = clampUnit(currentUncertainty + (1 - currentUncertainty) * uncertaintyRise);
    nextConfidence = clampUnit(
      currentConfidence * (1 - contradictionScore * 0.25 * Math.max(0.35, signalWeight))
    );
    notes.push(`Contradiction (${contradictionScore.toFixed(2)}) raised epistemic uncertainty.`);
  } else {
    nextUncertainty = clampUnit(currentUncertainty * (1 - consistencyDecay * signalWeight));
    nextConfidence = clampUnit(
      currentConfidence + (1 - currentConfidence) * confGainRate * signalWeight
    );
    notes.push(`Consistent signal (${signal.kind}) reinforced confidence and reduced uncertainty.`);
  }

  // Track per-target timestamps in sessionState so live time decay preserves recent targets
  const prevInterestTs = (snapshot.sessionState.__interestTimestamps as Record<string, string> | undefined) ?? {};
  const prevMasteryTs = (snapshot.sessionState.__masteryTimestamps as Record<string, string> | undefined) ?? {};
  const nextInterestTs: Record<string, string> = { ...prevInterestTs };
  const nextMasteryTs: Record<string, string> = { ...prevMasteryTs };

  for (const existingKey of Object.keys(snapshot.profile.interestScores)) {
    nextInterestTs[existingKey] ??= snapshot.profile.updatedAt;
  }
  for (const existingKey of Object.keys(snapshot.profile.masteryScores)) {
    nextMasteryTs[existingKey] ??= snapshot.profile.updatedAt;
  }

  for (const key of Object.keys(interestDeltas)) {
    if ((interestDeltas[key] ?? 0) >= 0) {
      nextInterestTs[key] = signal.timestamp;
    }
  }
  for (const key of Object.keys(masteryDeltas)) {
    nextMasteryTs[key] = signal.timestamp;
  }

  const delta: CalibratedContextDelta = {
    deltaId: randomUUID(),
    learnerId: signal.learnerId,
    baseVersion: snapshot.version,
    source: signal.source,
    reason: `Processed ${signal.kind} signal (${signal.signalId})`,
    ...(Object.keys(masteryDeltas).length > 0 ? { masteryDeltas } : {}),
    ...(Object.keys(interestDeltas).length > 0 ? { interestDeltas } : {}),
    ...(Object.keys(preferenceDeltas).length > 0 ? { preferenceDeltas } : {}),
    ...(addTags.length > 0 ? { addTags } : {}),
    sessionPatch: {
      __interestTimestamps: nextInterestTs,
      __masteryTimestamps: nextMasteryTs,
      lastSignalAt: signal.timestamp,
      lastSignalKind: signal.kind,
    },
    confidence: nextConfidence,
    preferenceConfidence: nextConfidence,
    preferenceUncertainty: nextUncertainty,
    recentSignal: signal,
    timestamp: signal.timestamp,
  };

  return {
    delta,
    nextConfidence,
    nextUncertainty,
    contradictionScore,
    isPivotSignal,
    notes,
  };
}

// ---------------------------------------------------------------------------
// Feedback Processing
// ---------------------------------------------------------------------------

export interface FeedbackProcessorOptions {
  /** Explicitly specify feedback score range ('signed' = [-1, 1], 'unit' = [0, 1], 'auto' = infer). */
  readonly scoreRange?: 'signed' | 'unit' | 'auto';
  /** Base preference adaptation rate (default: 0.3). */
  readonly preferenceLearningRate?: number;
  /** Base interest/mastery adaptation rate (default: 0.25). */
  readonly scoreLearningRate?: number;
}

export interface ProcessedFeedbackResult {
  readonly delta: CalibratedContextDelta;
  readonly normalizedValence: number;
  readonly nextConfidence: UnitInterval;
  readonly nextUncertainty: UnitInterval;
  readonly notes: readonly string[];
}

const NEGATIVE_FEEDBACK_CUES = ['dismiss', 'reject', 'dislike', 'unhelpful', 'negative', 'downvote', 'too_hard', 'too_easy', 'irrelevant'];

function normalizeFeedbackValence(
  feedback: FeedbackEvent,
  snapshot: StudentContextSnapshot,
  mode: 'signed' | 'unit' | 'auto'
): number {
  const score = feedback.score;
  if (!Number.isFinite(score)) {
    throw new TypeError(`FeedbackEvent.score must be finite, received: ${String(score)}.`);
  }

  if (mode === 'signed') {
    return Math.max(-1, Math.min(1, score));
  }
  if (mode === 'unit') {
    return Math.max(-1, Math.min(1, clampUnit(score) * 2 - 1));
  }

  // 'auto' mode
  if (score < 0) {
    return Math.max(-1, score);
  }
  const explicitUnit =
    feedback.metadata?.scoreRange === 'unit' || feedback.metadata?.scale === '0..1';
  if (explicitUnit) {
    return Math.max(-1, Math.min(1, clampUnit(score) * 2 - 1));
  }

  const lowerKind = feedback.kind.toLowerCase();
  const hasNegativeCue = NEGATIVE_FEEDBACK_CUES.some((cue) => lowerKind.includes(cue));
  if (hasNegativeCue) {
    if (score <= 0.5) {
      return Math.max(-1, Math.min(1, clampUnit(score) * 2 - 1));
    }
    return -clampUnit(score);
  }

  const historyUsesSigned = snapshot.recentFeedback.some((f) => f.score < 0);
  if (historyUsesSigned) {
    return Math.min(1, score);
  }
  return Math.min(1, score);
}

/**
 * Adapts preferences.weights / dimensions, interestScores, and masteryScores
 * continuously from a FeedbackEvent without fixed threshold cutoffs.
 */
export function processFeedbackEvent(
  snapshot: StudentContextSnapshot,
  feedback: FeedbackEvent,
  options: FeedbackProcessorOptions = {}
): ProcessedFeedbackResult {
  const valence = normalizeFeedbackValence(feedback, snapshot, options.scoreRange ?? 'auto');
  const prefLr = clampUnit(options.preferenceLearningRate ?? 0.3);
  const scoreLr = clampUnit(options.scoreLearningRate ?? 0.25);

  const currentConfidence = clampUnit(snapshot.profile.preferences.confidence);
  const currentUncertainty = clampUnit(snapshot.profile.preferences.uncertainty);
  const uncertaintyBoost = 0.6 + 0.4 * currentUncertainty;
  const effectivePrefGain = prefLr * uncertaintyBoost * Math.max(0.2, Math.abs(valence));

  const preferenceDeltas: Record<string, Record<string, number>> = {};
  const interestDeltas: Record<string, number> = {};
  const masteryDeltas: Record<string, number> = {};
  const notes: string[] = [];

  // 1. Apply explicit dimensionDeltas scaled dynamically by valence magnitude
  if (feedback.dimensionDeltas) {
    const signFactor = valence >= 0 ? Math.max(0.25, valence) : Math.min(-0.25, valence);
    for (const [dim, map] of Object.entries(feedback.dimensionDeltas)) {
      preferenceDeltas[dim] = preferenceDeltas[dim] ?? {};
      for (const [key, rawWeight] of Object.entries(map)) {
        if (typeof rawWeight === 'number' && Number.isFinite(rawWeight)) {
          // If caller passed positive weight with negative valence (e.g. "dismissed this modality"),
          // signFactor flips it downward unless rawWeight itself was already negative.
          const effectiveDelta = rawWeight < 0 ? rawWeight * Math.abs(signFactor) : rawWeight * signFactor;
          preferenceDeltas[dim][key] = effectiveDelta * prefLr * uncertaintyBoost;
        }
      }
    }
  }

  // 2. Also shift any preferenceAlignment or targetPreferences supplied via metadata
  const metaPrefAlignment = feedback.metadata?.preferenceAlignment as WeightMap | undefined;
  if (metaPrefAlignment && typeof metaPrefAlignment === 'object') {
    preferenceDeltas.weights = preferenceDeltas.weights ?? {};
    for (const [key, weight] of Object.entries(metaPrefAlignment)) {
      if (typeof weight === 'number' && Number.isFinite(weight)) {
        preferenceDeltas.weights[key] =
          (preferenceDeltas.weights[key] ?? 0) + weight * valence * effectivePrefGain;
      }
    }
  }

  // 3. Adapt interestScores / masteryScores from feedback metadata targets or tags
  const targetIds = Array.isArray(feedback.metadata?.targetIds)
    ? (feedback.metadata.targetIds as readonly unknown[]).filter((v): v is string => typeof v === 'string')
    : Array.isArray(feedback.metadata?.tags)
      ? (feedback.metadata.tags as readonly unknown[]).filter((v): v is string => typeof v === 'string')
      : [];

  for (const targetId of targetIds) {
    const currInterest = snapshot.profile.interestScores[targetId] ?? 0.5;
    const targetInterest = valence >= 0 ? 1 : 0;
    const delta = scoreLr * uncertaintyBoost * Math.abs(valence) * (targetInterest - currInterest);
    if (Math.abs(delta) > 1e-6) {
      interestDeltas[targetId] = delta;
    }
  }

  const masteryTargets = Array.isArray(feedback.metadata?.conceptIds)
    ? (feedback.metadata.conceptIds as readonly unknown[]).filter((v): v is string => typeof v === 'string')
    : [];
  const difficultyHint = typeof feedback.metadata?.difficultyDelta === 'number'
    ? feedback.metadata.difficultyDelta
    : undefined;

  for (const conceptId of masteryTargets) {
    const currMastery = snapshot.profile.masteryScores[conceptId] ?? 0.5;
    const step = difficultyHint !== undefined
      ? difficultyHint * scoreLr
      : scoreLr * Math.abs(valence) * ((valence >= 0 ? 0.85 : 0.25) - currMastery);
    if (Math.abs(step) > 1e-6) {
      masteryDeltas[conceptId] = step;
    }
  }

  // 4. Calibrate epistemic uncertainty & preference confidence continuously
  let nextConfidence: UnitInterval;
  let nextUncertainty: UnitInterval;
  if (valence >= 0) {
    nextConfidence = clampUnit(currentConfidence + (1 - currentConfidence) * 0.15 * valence);
    nextUncertainty = clampUnit(currentUncertainty * (1 - 0.18 * valence));
    notes.push(`Positive feedback (${valence.toFixed(2)}) reinforced active preference weights.`);
  } else {
    const negMag = Math.abs(valence);
    nextConfidence = clampUnit(currentConfidence * (1 - 0.15 * negMag));
    nextUncertainty = clampUnit(currentUncertainty + (1 - currentUncertainty) * 0.25 * negMag);
    notes.push(`Negative feedback (${valence.toFixed(2)}) attenuated weights and increased exploration uncertainty.`);
  }

  const delta: CalibratedContextDelta = {
    deltaId: randomUUID(),
    learnerId: feedback.learnerId,
    baseVersion: snapshot.version,
    source: feedback.engineId ?? 'feedback',
    reason: `Feedback ${feedback.kind} (${feedback.feedbackId}, valence=${valence.toFixed(2)})`,
    ...(Object.keys(masteryDeltas).length > 0 ? { masteryDeltas } : {}),
    ...(Object.keys(interestDeltas).length > 0 ? { interestDeltas } : {}),
    ...(Object.keys(preferenceDeltas).length > 0 ? { preferenceDeltas } : {}),
    sessionPatch: {
      lastFeedbackAt: feedback.timestamp,
      lastFeedbackValence: valence,
    },
    confidence: nextConfidence,
    preferenceConfidence: nextConfidence,
    preferenceUncertainty: nextUncertainty,
    recentFeedback: feedback,
    timestamp: feedback.timestamp,
  };

  return {
    delta,
    normalizedValence: valence,
    nextConfidence,
    nextUncertainty,
    notes,
  };
}

// ---------------------------------------------------------------------------
// Constraint Evaluation
// ---------------------------------------------------------------------------

export type CustomConstraintPredicate = (
  actual: unknown,
  rule: ConstraintRule,
  candidate: MetadataMap,
  constraintSet: ConstraintSet
) => boolean;

export interface ConstraintEvaluationOptions {
  readonly customPredicates?: Readonly<Record<string, CustomConstraintPredicate>>;
}

export interface ConstraintRuleResult {
  readonly ruleId: string;
  readonly category: string;
  readonly key: string;
  readonly severity: 'hard' | 'soft';
  readonly satisfied: boolean;
  readonly weight: UnitInterval;
  readonly penalty: UnitInterval;
  readonly reason: string;
}

export interface ConstraintEvaluationResult {
  readonly passed: boolean;
  readonly hardPassed: boolean;
  readonly softPenalty: UnitInterval;
  readonly complianceScore: UnitInterval;
  readonly totalScoreMultiplier: UnitInterval;
  readonly satisfiedRules: readonly ConstraintRuleResult[];
  readonly violatedHardRules: readonly ConstraintRuleResult[];
  readonly violatedSoftRules: readonly ConstraintRuleResult[];
  readonly ruleResults: readonly ConstraintRuleResult[];
}

function resolveCandidateValue(candidate: MetadataMap, key: string): unknown {
  if (key in candidate) {
    return candidate[key];
  }
  if (key.includes('.')) {
    const parts = key.split('.');
    let current: unknown = candidate;
    for (const part of parts) {
      if (current === null || typeof current !== 'object' || !(part in (current as Record<string, unknown>))) {
        current = undefined;
        break;
      }
      current = (current as Record<string, unknown>)[part];
    }
    if (current !== undefined) {
      return current;
    }
  }
  const attrs = candidate.attributes;
  if (attrs && typeof attrs === 'object' && !Array.isArray(attrs)) {
    return resolveCandidateValue(attrs as MetadataMap, key);
  }
  return undefined;
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, idx) => valuesEqual(item, b[idx]));
  }
  return false;
}

function toComparableNumber(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val;
  }
  if (typeof val === 'string' && val.trim().length > 0) {
    const parsedDate = Date.parse(val);
    if (!Number.isNaN(parsedDate) && /\d{4}-\d{2}-\d{2}/.test(val)) {
      return parsedDate;
    }
    const num = Number(val);
    if (Number.isFinite(num)) {
      return num;
    }
  }
  return undefined;
}

function resolveCustomPredicate(
  rule: ConstraintRule,
  predicates: Readonly<Record<string, CustomConstraintPredicate>> | undefined
): CustomConstraintPredicate | undefined {
  if (!predicates) {
    return undefined;
  }
  if (
    typeof rule.value === 'object' &&
    rule.value !== null &&
    !Array.isArray(rule.value) &&
    'predicate' in rule.value &&
    typeof (rule.value as Record<string, unknown>).predicate === 'string'
  ) {
    const name = (rule.value as Record<string, unknown>).predicate as string;
    if (predicates[name]) {
      return predicates[name];
    }
  }
  return (
    predicates[rule.id] ??
    predicates[`${rule.category}.${rule.key}`] ??
    predicates[rule.key] ??
    predicates['*']
  );
}

function evaluateSingleRule(
  candidate: MetadataMap,
  rule: ConstraintRule,
  constraintSet: ConstraintSet,
  options: ConstraintEvaluationOptions
): boolean {
  const actual = resolveCandidateValue(candidate, rule.key);

  switch (rule.operator) {
    case CONSTRAINT_OPERATORS.EQ:
      return valuesEqual(actual, rule.value);

    case CONSTRAINT_OPERATORS.NEQ:
      return !valuesEqual(actual, rule.value);

    case CONSTRAINT_OPERATORS.LT:
    case CONSTRAINT_OPERATORS.LTE:
    case CONSTRAINT_OPERATORS.GT:
    case CONSTRAINT_OPERATORS.GTE: {
      const aNum = toComparableNumber(actual);
      const bNum = toComparableNumber(rule.value);
      if (aNum === undefined || bNum === undefined) {
        return false;
      }
      if (rule.operator === CONSTRAINT_OPERATORS.LT) return aNum < bNum;
      if (rule.operator === CONSTRAINT_OPERATORS.LTE) return aNum <= bNum;
      if (rule.operator === CONSTRAINT_OPERATORS.GT) return aNum > bNum;
      return aNum >= bNum;
    }

    case CONSTRAINT_OPERATORS.IN: {
      if (Array.isArray(rule.value)) {
        return rule.value.some((entry) => valuesEqual(actual, entry));
      }
      if (rule.value instanceof Set) {
        return rule.value.has(actual);
      }
      if (typeof rule.value === 'string' && typeof actual === 'string') {
        return rule.value.includes(actual);
      }
      return false;
    }

    case CONSTRAINT_OPERATORS.NOT_IN: {
      if (actual === undefined) {
        return true;
      }
      if (Array.isArray(rule.value)) {
        return !rule.value.some((entry) => valuesEqual(actual, entry));
      }
      if (rule.value instanceof Set) {
        return !rule.value.has(actual);
      }
      if (typeof rule.value === 'string' && typeof actual === 'string') {
        return !rule.value.includes(actual);
      }
      return true;
    }

    case CONSTRAINT_OPERATORS.CONTAINS: {
      if (Array.isArray(actual)) {
        if (Array.isArray(rule.value)) {
          return rule.value.every((needed) => actual.some((item) => valuesEqual(item, needed)));
        }
        return actual.some((item) => valuesEqual(item, rule.value));
      }
      if (typeof actual === 'string' && typeof rule.value === 'string') {
        return actual.toLowerCase().includes(rule.value.toLowerCase());
      }
      if (actual instanceof Set) {
        return actual.has(rule.value);
      }
      return false;
    }

    case CONSTRAINT_OPERATORS.CUSTOM: {
      const predicate = resolveCustomPredicate(rule, options.customPredicates);
      if (!predicate) {
        throw new Error(
          `No custom predicate registered for constraint rule "${rule.id}" (key="${rule.key}").`
        );
      }
      return Boolean(predicate(actual, rule, candidate, constraintSet));
    }

    default:
      return false;
  }
}

/**
 * Evaluates a candidate record against all ConstraintRules in a ConstraintSet,
 * supporting both hard filtering and soft weighted penalty scoring.
 */
export function evaluateConstraints(
  candidate: MetadataMap,
  constraintSet: ConstraintSet,
  options: ConstraintEvaluationOptions = {}
): ConstraintEvaluationResult {
  const ruleResults: ConstraintRuleResult[] = [];
  const satisfiedRules: ConstraintRuleResult[] = [];
  const violatedHardRules: ConstraintRuleResult[] = [];
  const violatedSoftRules: ConstraintRuleResult[] = [];

  let totalSoftWeight = 0;
  let violatedSoftWeight = 0;

  for (const rule of constraintSet.rules) {
    const satisfied = evaluateSingleRule(candidate, rule, constraintSet, options);
    const weight = rule.severity === 'soft' ? clampUnit(rule.weight ?? 0.5) : 1;

    if (rule.severity === 'soft') {
      totalSoftWeight += weight;
      if (!satisfied) {
        violatedSoftWeight += weight;
      }
    }

    const result: ConstraintRuleResult = {
      ruleId: rule.id,
      category: rule.category,
      key: rule.key,
      severity: rule.severity,
      satisfied,
      weight,
      penalty: satisfied ? 0 : weight,
      reason: satisfied
        ? `Satisfied ${rule.severity} rule "${rule.id}" (${rule.key} ${rule.operator}).`
        : `Violated ${rule.severity} rule "${rule.id}" (${rule.key} ${rule.operator} ${JSON.stringify(rule.value)}).`,
    };

    ruleResults.push(result);
    if (satisfied) {
      satisfiedRules.push(result);
    } else if (rule.severity === 'hard') {
      violatedHardRules.push(result);
    } else {
      violatedSoftRules.push(result);
    }
  }

  const hardPassed = violatedHardRules.length === 0;
  const softPenalty = totalSoftWeight > 0 ? clampUnit(violatedSoftWeight / totalSoftWeight) : 0;
  const complianceScore = hardPassed ? clampUnit(1 - softPenalty) : 0;

  return {
    passed: hardPassed,
    hardPassed,
    softPenalty,
    complianceScore,
    totalScoreMultiplier: hardPassed ? clampUnit(1 - softPenalty) : 0,
    satisfiedRules,
    violatedHardRules,
    violatedSoftRules,
    ruleResults,
  };
}
