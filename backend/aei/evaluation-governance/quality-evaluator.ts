/**
 * Nexora AEI — Quality Evaluator & Longitudinal Calibration Tracker
 *
 * Computes QualityMetrics (relevance, tag/kind entropy diversity, epistemic &
 * empirical calibration, explainability, adaptation gain, latency, acceptance rate)
 * plus pluggable custom metrics, while tracking rolling longitudinal trends
 * per learner and per engine.
 */

import { clampUnit } from '../intelligence-interface/index.ts';
import type {
  AdaptationReport,
  AdaptiveRecommendation,
  AEIRequest,
  FeedbackEvent,
  QualityMetrics,
  ReasoningStep,
  StudentContextSnapshot,
  UnitInterval,
  WeightMap,
} from '../intelligence-interface/index.ts';
import { computeNormalizedEntropy } from './shared.ts';

export interface QualityEvaluationInput {
  readonly request: AEIRequest;
  readonly snapshot: StudentContextSnapshot;
  readonly recommendations: readonly AdaptiveRecommendation[];
  readonly reasoningTrace: readonly ReasoningStep[];
  readonly latencyMs: number;
  readonly adaptation?: AdaptationReport;
  readonly previousSnapshot?: StudentContextSnapshot;
  readonly engineIds?: readonly string[];
  readonly feedbackHistory?: readonly FeedbackEvent[];
  readonly recordTrend?: boolean;
}

export type CustomMetricCalculator = (
  input: QualityEvaluationInput,
  baseMetrics: Omit<QualityMetrics, 'customMetrics' | 'computedAt'>
) => number;

export interface QualityEvaluatorOptions {
  /** Maximum rolling observations retained per learner or engine (default: 50). */
  readonly rollingWindowSize?: number;
  /** Exponential moving average smoothing factor in (0, 1] (default: 0.25). */
  readonly emaAlpha?: UnitInterval;
  /** Feedback kinds treated as positive acceptance when score is omitted or neutral. */
  readonly positiveFeedbackKinds?: readonly string[];
  /** Feedback kinds treated as negative/rejected. */
  readonly negativeFeedbackKinds?: readonly string[];
}

export interface CalibrationObservation {
  readonly feedbackId: string;
  readonly timestamp: string;
  readonly accepted: boolean;
  readonly normalizedScore: UnitInterval;
  readonly predictedConfidence?: UnitInterval;
  readonly calibrationError?: UnitInterval;
}

export interface LongitudinalQualityTrend {
  readonly subjectId: string;
  readonly sampleCount: number;
  readonly feedbackCount: number;
  readonly emaRelevanceScore: UnitInterval;
  readonly emaDiversityScore: UnitInterval;
  readonly emaCalibrationScore: UnitInterval;
  readonly emaExplainabilityScore: UnitInterval;
  readonly emaAdaptationGain: number;
  readonly emaAcceptanceRate?: UnitInterval;
  readonly meanBrierError?: UnitInterval;
  readonly recentMetrics: readonly QualityMetrics[];
  readonly recentCalibrationObservations: readonly CalibrationObservation[];
  readonly updatedAt: string;
}

interface MutableTrendState {
  sampleCount: number;
  feedbackCount: number;
  emaRelevanceScore: number;
  emaDiversityScore: number;
  emaCalibrationScore: number;
  emaExplainabilityScore: number;
  emaAdaptationGain: number;
  emaAcceptanceRate?: number;
  brierSum: number;
  brierCount: number;
  recentMetrics: QualityMetrics[];
  recentCalibrationObservations: CalibrationObservation[];
  updatedAt: string;
}

const DEFAULT_POSITIVE_KINDS = ['accepted', 'helpful', 'completed', 'liked', 'approved'];
const DEFAULT_NEGATIVE_KINDS = ['dismissed', 'rejected', 'too_hard', 'too_easy', 'irrelevant'];

function normalizeFeedbackOutcome(
  feedback: FeedbackEvent,
  positiveKinds: ReadonlySet<string>,
  negativeKinds: ReadonlySet<string>
): { readonly accepted: boolean; readonly normalizedScore: UnitInterval } {
  const kind = feedback.kind.trim().toLowerCase();
  let normalizedScore: UnitInterval;
  if (Number.isFinite(feedback.score)) {
    if (feedback.score < 0) {
      normalizedScore = clampUnit((feedback.score + 1) / 2);
    } else if (feedback.score > 1) {
      normalizedScore = clampUnit(feedback.score / 5);
    } else {
      normalizedScore = clampUnit(feedback.score);
    }
  } else if (positiveKinds.has(kind)) {
    normalizedScore = 1;
  } else if (negativeKinds.has(kind)) {
    normalizedScore = 0;
  } else {
    normalizedScore = 0.5;
  }

  const accepted = positiveKinds.has(kind)
    ? true
    : negativeKinds.has(kind)
      ? false
      : normalizedScore >= 0.5;

  return { accepted, normalizedScore };
}

function updateEma(
  current: number | undefined,
  sample: number,
  alpha: number,
  isFirst: boolean
): number {
  if (current === undefined || isFirst) {
    return sample;
  }
  return alpha * sample + (1 - alpha) * current;
}

export class QualityEvaluator {
  private readonly rollingWindowSize: number;
  private readonly emaAlpha: UnitInterval;
  private readonly positiveKinds: ReadonlySet<string>;
  private readonly negativeKinds: ReadonlySet<string>;
  private readonly learnerTrends: Map<string, MutableTrendState> = new Map();
  private readonly engineTrends: Map<string, MutableTrendState> = new Map();
  private readonly customMetrics: Map<string, CustomMetricCalculator> = new Map();

  constructor(options: QualityEvaluatorOptions = {}) {
    const windowSize = options.rollingWindowSize ?? 50;
    if (!Number.isInteger(windowSize) || windowSize <= 0) {
      throw new RangeError(
        `rollingWindowSize must be a positive integer, received: ${windowSize}.`
      );
    }
    this.rollingWindowSize = windowSize;
    this.emaAlpha = clampUnit(options.emaAlpha ?? 0.25);
    if (this.emaAlpha === 0) {
      throw new RangeError('emaAlpha must be greater than 0.');
    }
    this.positiveKinds = new Set(
      (options.positiveFeedbackKinds ?? DEFAULT_POSITIVE_KINDS).map((k) => k.toLowerCase())
    );
    this.negativeKinds = new Set(
      (options.negativeFeedbackKinds ?? DEFAULT_NEGATIVE_KINDS).map((k) => k.toLowerCase())
    );
  }

  /**
   * Registers or replaces a dynamic custom metric calculator.
   */
  registerMetric(name: string, calculator: CustomMetricCalculator): void {
    const key = name.trim();
    if (key.length === 0) {
      throw new TypeError('QualityEvaluator.registerMetric requires a non-empty metric name.');
    }
    if (typeof calculator !== 'function') {
      throw new TypeError('QualityEvaluator.registerMetric requires a function.');
    }
    this.customMetrics.set(key, calculator);
  }

  unregisterMetric(name: string): boolean {
    return this.customMetrics.delete(name.trim());
  }

  /**
   * Records a learner FeedbackEvent (and optional predicted confidence) to update
   * rolling longitudinal acceptance & calibration trends for both learner and engine.
   */
  recordFeedback(
    feedback: FeedbackEvent,
    predictedConfidence?: UnitInterval
  ): CalibrationObservation {
    const { accepted, normalizedScore } = normalizeFeedbackOutcome(
      feedback,
      this.positiveKinds,
      this.negativeKinds
    );
    const clampedConf =
      predictedConfidence !== undefined ? clampUnit(predictedConfidence) : undefined;
    const calibrationError =
      clampedConf !== undefined
        ? clampUnit(Math.abs(clampedConf - normalizedScore))
        : undefined;

    const observation: CalibrationObservation = {
      feedbackId: feedback.feedbackId,
      timestamp: feedback.timestamp,
      accepted,
      normalizedScore,
      ...(clampedConf !== undefined ? { predictedConfidence: clampedConf } : {}),
      ...(calibrationError !== undefined ? { calibrationError } : {}),
    };

    this.applyFeedbackObservation(this.learnerTrends, feedback.learnerId, observation);
    if (feedback.engineId) {
      this.applyFeedbackObservation(this.engineTrends, feedback.engineId, observation);
    }
    return observation;
  }

  /**
   * Evaluates QualityMetrics for a completed AEI execution and optionally updates
   * longitudinal trends for the learner and participating engines.
   */
  evaluate(input: QualityEvaluationInput): QualityMetrics {
    const relevanceScore = this.computeRelevanceScore(input);
    const diversityScore = this.computeDiversityScore(input.recommendations);
    const calibrationScore = this.computeCalibrationScore(input);
    const explainabilityScore = this.computeExplainabilityScore(
      input.recommendations,
      input.reasoningTrace
    );
    const adaptationGain = this.computeAdaptationGain(input);
    const latencyMs = Math.max(0, Number.isFinite(input.latencyMs) ? input.latencyMs : 0);
    const acceptanceRate = this.computeAcceptanceRate(input);

    const baseMetrics: Omit<QualityMetrics, 'customMetrics' | 'computedAt'> = {
      requestId: input.request.requestId,
      learnerId: input.request.learnerId,
      relevanceScore,
      diversityScore,
      calibrationScore,
      explainabilityScore,
      adaptationGain,
      latencyMs,
      ...(acceptanceRate !== undefined ? { acceptanceRate } : {}),
    };

    let customMetricValues: WeightMap | undefined;
    if (this.customMetrics.size > 0) {
      const computed: Record<string, number> = {};
      for (const [name, calc] of this.customMetrics.entries()) {
        const value = calc(input, baseMetrics);
        if (typeof value === 'number' && Number.isFinite(value)) {
          computed[name] = value;
        }
      }
      if (Object.keys(computed).length > 0) {
        customMetricValues = computed;
      }
    }

    const metrics: QualityMetrics = {
      ...baseMetrics,
      ...(customMetricValues ? { customMetrics: customMetricValues } : {}),
      computedAt: new Date().toISOString(),
    };

    if (input.recordTrend !== false) {
      const engineIds =
        input.engineIds ??
        Array.from(
          new Set([
            ...input.recommendations.map((r) => r.engineId),
            ...input.reasoningTrace.map((s) => s.engineId),
          ])
        );
      this.recordEvaluation(metrics, engineIds);
    }

    return metrics;
  }

  /**
   * Persists a computed QualityMetrics record into learner & engine longitudinal trends.
   */
  recordEvaluation(metrics: QualityMetrics, engineIds: readonly string[] = []): void {
    this.applyMetricsToTrend(this.learnerTrends, metrics.learnerId, metrics);
    for (const engineId of new Set(engineIds)) {
      if (engineId.trim().length > 0) {
        this.applyMetricsToTrend(this.engineTrends, engineId, metrics);
      }
    }
  }

  getLearnerTrend(learnerId: string): LongitudinalQualityTrend | undefined {
    return this.toReadonlyTrend(learnerId, this.learnerTrends.get(learnerId));
  }

  getEngineTrend(engineId: string): LongitudinalQualityTrend | undefined {
    return this.toReadonlyTrend(engineId, this.engineTrends.get(engineId));
  }

  private computeRelevanceScore(input: QualityEvaluationInput): UnitInterval {
    const recs = input.recommendations;
    if (recs.length === 0) {
      return 0;
    }

    const requestedDomains = new Set(
      input.request.intent.domains.map((d) => d.toLowerCase())
    );
    const interestMap = input.snapshot.profile.interestScores;
    const prefWeights = input.snapshot.profile.preferences.weights;

    let total = 0;
    for (const rec of recs) {
      const baseScore = clampUnit(rec.score, 0);

      let domainMatch = requestedDomains.size === 0 ? 0.5 : 0;
      if (requestedDomains.size > 0) {
        const matched = rec.tags.filter((t) => requestedDomains.has(t.toLowerCase())).length;
        domainMatch = clampUnit(matched / requestedDomains.size);
      }

      const alignEntries = Object.entries(rec.preferenceAlignment);
      let alignmentScore = 0.5;
      if (alignEntries.length > 0) {
        let weightedSum = 0;
        let weightDenom = 0;
        for (const [dim, val] of alignEntries) {
          const prefW = prefWeights[dim] ?? interestMap[dim] ?? 0.5;
          weightedSum += clampUnit(val, 0) * Math.max(0.1, prefW);
          weightDenom += Math.max(0.1, prefW);
        }
        alignmentScore = weightDenom > 0 ? clampUnit(weightedSum / weightDenom) : 0.5;
      }

      total += baseScore * 0.6 + domainMatch * 0.25 + alignmentScore * 0.15;
    }

    return clampUnit(total / recs.length);
  }

  private computeDiversityScore(
    recommendations: readonly AdaptiveRecommendation[]
  ): UnitInterval {
    if (recommendations.length === 0) {
      return 0;
    }
    const allTags = recommendations.flatMap((r) => r.tags);
    const allKinds = recommendations.map((r) => r.kind);

    if (recommendations.length === 1) {
      if (allTags.length <= 1) {
        return 0;
      }
      const tagEntropy = computeNormalizedEntropy(allTags, {
        singleItemScore: 0,
        emptyScore: 0,
      });
      return clampUnit(tagEntropy * 0.5);
    }

    const tagEntropy = computeNormalizedEntropy(allTags, {
      singleItemScore: 0,
      emptyScore: 0,
    });
    const kindEntropy = computeNormalizedEntropy(allKinds, {
      singleItemScore: 0,
      emptyScore: 0,
    });

    const uniqueEngines = new Set(recommendations.map((r) => r.engineId));
    if (uniqueEngines.size > 1) {
      const engineEntropy = computeNormalizedEntropy(
        recommendations.map((r) => r.engineId),
        { singleItemScore: 0, emptyScore: 0 }
      );
      return allTags.length > 0
        ? clampUnit(tagEntropy * 0.55 + kindEntropy * 0.3 + engineEntropy * 0.15)
        : clampUnit(kindEntropy * 0.7 + engineEntropy * 0.3);
    }

    return allTags.length > 0
      ? clampUnit(tagEntropy * 0.65 + kindEntropy * 0.35)
      : kindEntropy;
  }

  private computeCalibrationScore(input: QualityEvaluationInput): UnitInterval {
    const recs = input.recommendations;
    if (recs.length === 0) {
      return 1;
    }

    const evidenceByEngine = new Map<string, number>();
    for (const step of input.reasoningTrace) {
      evidenceByEngine.set(
        step.engineId,
        (evidenceByEngine.get(step.engineId) ?? 0) + (step.evidenceIds?.length ?? 0)
      );
    }

    let internalSum = 0;
    for (const rec of recs) {
      const conf = clampUnit(rec.confidence, 0.5);
      const unc = clampUnit(rec.uncertainty, 0.5);
      // Epistemic coherence: confidence + uncertainty should not strongly contradict
      const coherencePenalty = Math.max(0, conf + unc - 1.15);
      const evidenceCount =
        (rec.knowledgeNodeIds?.length ?? 0) + (evidenceByEngine.get(rec.engineId) ?? 0);
      const overconfidencePenalty =
        evidenceCount === 0 && conf > 0.75 ? (conf - 0.75) * 0.8 : 0;
      internalSum += clampUnit(1 - coherencePenalty - overconfidencePenalty);
    }
    const internalCalibration = clampUnit(internalSum / recs.length);

    const learnerTrend = this.learnerTrends.get(input.request.learnerId);
    if (learnerTrend && learnerTrend.brierCount > 0) {
      const empiricalCalibration = clampUnit(
        1 - learnerTrend.brierSum / learnerTrend.brierCount
      );
      return clampUnit(internalCalibration * 0.5 + empiricalCalibration * 0.5);
    }

    return internalCalibration;
  }

  private computeExplainabilityScore(
    recommendations: readonly AdaptiveRecommendation[],
    reasoningTrace: readonly ReasoningStep[]
  ): UnitInterval {
    if (recommendations.length === 0) {
      return reasoningTrace.length > 0 ? 0.5 : 0;
    }

    const traceByEngine = new Map<string, ReasoningStep[]>();
    for (const step of reasoningTrace) {
      const list = traceByEngine.get(step.engineId) ?? [];
      list.push(step);
      traceByEngine.set(step.engineId, list);
    }

    let total = 0;
    for (const rec of recommendations) {
      let score = 0;
      if (rec.rationale.trim().length >= 10) {
        score += 0.35;
      } else if (rec.rationale.trim().length > 0) {
        score += 0.15;
      }

      if ((rec.knowledgeNodeIds?.length ?? 0) > 0) {
        score += 0.25;
      }

      const engineSteps = traceByEngine.get(rec.engineId) ?? [];
      if (engineSteps.length > 0) {
        const hasStructuredDetails = engineSteps.some(
          (s) =>
            s.inputsUsed.length > 0 ||
            (s.evidenceIds?.length ?? 0) > 0 ||
            (s.weightContributions && Object.keys(s.weightContributions).length > 0)
        );
        score += hasStructuredDetails ? 0.25 : 0.12;
      }

      if ((rec.actionItems?.length ?? 0) > 0) {
        score += 0.15;
      }

      total += clampUnit(score);
    }

    return clampUnit(total / recommendations.length);
  }

  private computeAdaptationGain(input: QualityEvaluationInput): number {
    if (input.adaptation) {
      let shiftMagnitude = 0;
      let shiftCount = 0;
      for (const dimMap of Object.values(input.adaptation.weightShifts)) {
        for (const delta of Object.values(dimMap)) {
          shiftMagnitude += Math.abs(delta);
          shiftCount += 1;
        }
      }
      const avgShift = shiftCount > 0 ? Math.min(0.5, shiftMagnitude / shiftCount) : 0;
      const uncertaintyReduction = -input.adaptation.uncertaintyDelta;
      const deltaBonus = Math.min(0.3, input.adaptation.appliedDeltas.length * 0.1);
      return Number(
        Math.max(-1, Math.min(1, uncertaintyReduction * 0.6 + avgShift * 0.6 + deltaBonus)).toFixed(4)
      );
    }

    if (input.previousSnapshot) {
      const confDelta = input.snapshot.confidence - input.previousSnapshot.confidence;
      const uncDelta =
        input.previousSnapshot.profile.preferences.uncertainty -
        input.snapshot.profile.preferences.uncertainty;
      return Number(Math.max(-1, Math.min(1, confDelta * 0.5 + uncDelta * 0.5)).toFixed(4));
    }

    return 0;
  }

  private computeAcceptanceRate(input: QualityEvaluationInput): UnitInterval | undefined {
    const combinedFeedback = [
      ...(input.feedbackHistory ?? []),
      ...input.snapshot.recentFeedback,
    ];
    if (combinedFeedback.length > 0) {
      const seen = new Set<string>();
      let acceptedCount = 0;
      let total = 0;
      for (const fb of combinedFeedback) {
        if (seen.has(fb.feedbackId)) continue;
        seen.add(fb.feedbackId);
        total += 1;
        if (normalizeFeedbackOutcome(fb, this.positiveKinds, this.negativeKinds).accepted) {
          acceptedCount += 1;
        }
      }
      if (total > 0) {
        return clampUnit(acceptedCount / total);
      }
    }

    const trend = this.learnerTrends.get(input.request.learnerId);
    return trend?.emaAcceptanceRate;
  }

  private getOrCreateTrend(
    store: Map<string, MutableTrendState>,
    subjectId: string
  ): MutableTrendState {
    let state = store.get(subjectId);
    if (!state) {
      state = {
        sampleCount: 0,
        feedbackCount: 0,
        emaRelevanceScore: 0,
        emaDiversityScore: 0,
        emaCalibrationScore: 0,
        emaExplainabilityScore: 0,
        emaAdaptationGain: 0,
        brierSum: 0,
        brierCount: 0,
        recentMetrics: [],
        recentCalibrationObservations: [],
        updatedAt: new Date().toISOString(),
      };
      store.set(subjectId, state);
    }
    return state;
  }

  private applyFeedbackObservation(
    store: Map<string, MutableTrendState>,
    subjectId: string,
    observation: CalibrationObservation
  ): void {
    const state = this.getOrCreateTrend(store, subjectId);
    const isFirstFeedback = state.feedbackCount === 0;
    state.feedbackCount += 1;
    state.emaAcceptanceRate = updateEma(
      state.emaAcceptanceRate,
      observation.accepted ? 1 : 0,
      this.emaAlpha,
      isFirstFeedback
    );
    if (observation.calibrationError !== undefined) {
      state.brierSum += observation.calibrationError;
      state.brierCount += 1;
    }
    state.recentCalibrationObservations.push(observation);
    if (state.recentCalibrationObservations.length > this.rollingWindowSize) {
      state.recentCalibrationObservations.splice(
        0,
        state.recentCalibrationObservations.length - this.rollingWindowSize
      );
    }
    state.updatedAt = observation.timestamp;
  }

  private applyMetricsToTrend(
    store: Map<string, MutableTrendState>,
    subjectId: string,
    metrics: QualityMetrics
  ): void {
    const state = this.getOrCreateTrend(store, subjectId);
    const isFirst = state.sampleCount === 0;
    state.sampleCount += 1;
    state.emaRelevanceScore = updateEma(
      state.emaRelevanceScore,
      metrics.relevanceScore,
      this.emaAlpha,
      isFirst
    );
    state.emaDiversityScore = updateEma(
      state.emaDiversityScore,
      metrics.diversityScore,
      this.emaAlpha,
      isFirst
    );
    state.emaCalibrationScore = updateEma(
      state.emaCalibrationScore,
      metrics.calibrationScore,
      this.emaAlpha,
      isFirst
    );
    state.emaExplainabilityScore = updateEma(
      state.emaExplainabilityScore,
      metrics.explainabilityScore,
      this.emaAlpha,
      isFirst
    );
    state.emaAdaptationGain = updateEma(
      state.emaAdaptationGain,
      metrics.adaptationGain,
      this.emaAlpha,
      isFirst
    );
    if (metrics.acceptanceRate !== undefined) {
      state.emaAcceptanceRate = updateEma(
        state.emaAcceptanceRate,
        metrics.acceptanceRate,
        this.emaAlpha,
        state.emaAcceptanceRate === undefined
      );
    }

    state.recentMetrics.push(metrics);
    if (state.recentMetrics.length > this.rollingWindowSize) {
      state.recentMetrics.splice(0, state.recentMetrics.length - this.rollingWindowSize);
    }
    state.updatedAt = metrics.computedAt;
  }

  private toReadonlyTrend(
    subjectId: string,
    state: MutableTrendState | undefined
  ): LongitudinalQualityTrend | undefined {
    if (!state) {
      return undefined;
    }
    return {
      subjectId,
      sampleCount: state.sampleCount,
      feedbackCount: state.feedbackCount,
      emaRelevanceScore: clampUnit(state.emaRelevanceScore),
      emaDiversityScore: clampUnit(state.emaDiversityScore),
      emaCalibrationScore: clampUnit(state.emaCalibrationScore),
      emaExplainabilityScore: clampUnit(state.emaExplainabilityScore),
      emaAdaptationGain: state.emaAdaptationGain,
      ...(state.emaAcceptanceRate !== undefined
        ? { emaAcceptanceRate: clampUnit(state.emaAcceptanceRate) }
        : {}),
      ...(state.brierCount > 0
        ? { meanBrierError: clampUnit(state.brierSum / state.brierCount) }
        : {}),
      recentMetrics: [...state.recentMetrics],
      recentCalibrationObservations: [...state.recentCalibrationObservations],
      updatedAt: state.updatedAt,
    };
  }
}
